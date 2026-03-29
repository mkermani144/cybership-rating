import { describe, expect, it } from "vitest";

import { GetRateQuotesService } from "../../src/service/get-rate-quotes-service.js";
import {
  AuthenticationFailedError,
  RateLimitError,
  UpstreamRejectedError,
  UpstreamTimeoutError,
  UpstreamUnavailableError
} from "../../src/domain/errors/app-error.js";
import type { Clock } from "../../src/domain/ports/clock.js";
import type { HttpClient, HttpRequest, HttpResponse } from "../../src/domain/ports/http.js";
import { TransportTimeoutError } from "../../src/domain/ports/http.js";
import { InMemoryTokenRepository } from "../../src/adapters/repositories/in-memory-token-repository.js";
import { UpsAuthClient } from "../../src/adapters/carriers/ups/ups-auth-client.js";
import { UpsRatingCarrier } from "../../src/adapters/carriers/ups/ups-rating-carrier.js";
import {
  upsErrorFixture,
  upsOAuthSuccessFixture,
  upsShopResponseFixture
} from "../../src/examples/ups-doc-fixtures.js";

/** Mutable fake clock for token lifecycle tests. */
class FakeClock implements Clock {
  public constructor(private currentTime: number) {}

  public now(): number {
    return this.currentTime;
  }

  public advanceBy(ms: number): void {
    this.currentTime += ms;
  }
}

/** Scripted transport for end-to-end integration tests. */
class ScriptedHttpClient implements HttpClient {
  public readonly requests: HttpRequest[] = [];

  public constructor(
    private readonly steps: Array<HttpResponse | Error | ((request: HttpRequest) => HttpResponse | Error)>
  ) {}

  public async send(request: HttpRequest): Promise<HttpResponse> {
    this.requests.push(request);
    const next = this.steps.shift();

    if (!next) {
      throw new Error("No scripted response left.");
    }

    const value = typeof next === "function" ? next(request) : next;
    if (value instanceof Error) {
      throw value;
    }

    return value;
  }
}

const config = {
  clientId: "demo-client-id",
  clientSecret: "demo-client-secret",
  accountNumber: "ABC123",
  baseUrl: "https://wwwcie.ups.com/api",
  oauthUrl: "https://wwwcie.ups.com/security/v1/oauth/token",
  rateVersion: "v2409",
  timeoutMs: 10_000,
  transactionSrc: "cybership-rating-test"
};

const buildService = (httpClient: HttpClient, clock = new FakeClock(1_000_000)) => {
  const tokenRepository = new InMemoryTokenRepository();
  const authClient = new UpsAuthClient(config, httpClient, tokenRepository, clock);
  const carrier = new UpsRatingCarrier(config, httpClient, authClient);

  return {
    service: new GetRateQuotesService(carrier),
    clock
  };
};

const validInput = {
  origin: {
    addressLines: ["ShipperAddressLine"],
    city: "TIMONIUM",
    stateProvinceCode: "MD",
    postalCode: "21093",
    countryCode: "US"
  },
  destination: {
    addressLines: ["ShipToAddressLine"],
    city: "Alpharetta",
    stateProvinceCode: "GA",
    postalCode: "30005",
    countryCode: "US"
  },
  packages: [
    {
      dimensions: {
        unit: "IN" as const,
        length: 5,
        width: 5,
        height: 5
      },
      weight: {
        unit: "LBS" as const,
        value: 1
      }
    }
  ]
};

describe("UPS rating integration", () => {
  it("builds request payloads from domain models and normalizes successful quotes", async () => {
    const httpClient = new ScriptedHttpClient([
      {
        status: 200,
        headers: {},
        body: JSON.stringify(upsOAuthSuccessFixture)
      },
      {
        status: 200,
        headers: {},
        body: JSON.stringify(upsShopResponseFixture)
      }
    ]);

    const { service } = buildService(httpClient);
    const quotes = await service.execute(validInput);

    expect(quotes).toHaveLength(2);
    expect(quotes[0]).toMatchObject({
      carrier: "ups",
      serviceLevel: "03",
      totalCharge: {
        currencyCode: "USD",
        amount: "12.34"
      }
    });
    expect(quotes[1]).toMatchObject({
      serviceLevel: "02",
      totalCharge: {
        amount: "24.10"
      }
    });

    expect(httpClient.requests[0]).toBeDefined();
    expect(httpClient.requests[1]).toBeDefined();
    const authRequest = httpClient.requests[0]!;
    const rateRequest = httpClient.requests[1]!;

    expect(authRequest.url).toBe(config.oauthUrl);
    expect(authRequest.headers.Authorization).toContain("Basic ");
    expect(authRequest.body).toBe("grant_type=client_credentials");

    expect(rateRequest.url).toBe(`${config.baseUrl}/rating/${config.rateVersion}/Shop`);
    expect(rateRequest.headers.Authorization).toBe("Bearer test-access-token");

    const rateBody = JSON.parse(rateRequest.body ?? "{}");
    expect(rateBody.RateRequest.Request.RequestOption).toBe("Shop");
    expect(rateBody.RateRequest.Shipment.Package).toEqual([
      {
        PackagingType: {
          Code: "02"
        },
        Dimensions: {
          UnitOfMeasurement: {
            Code: "IN"
          },
          Length: "5",
          Width: "5",
          Height: "5"
        },
        PackageWeight: {
          UnitOfMeasurement: {
            Code: "LBS"
          },
          Weight: "1"
        }
      }
    ]);
  });

  it("reuses valid tokens and refreshes after expiry", async () => {
    const httpClient = new ScriptedHttpClient([
      {
        status: 200,
        headers: {},
        body: JSON.stringify({ ...upsOAuthSuccessFixture, access_token: "token-1", expires_in: 120 })
      },
      {
        status: 200,
        headers: {},
        body: JSON.stringify(upsShopResponseFixture)
      },
      {
        status: 200,
        headers: {},
        body: JSON.stringify(upsShopResponseFixture)
      },
      {
        status: 200,
        headers: {},
        body: JSON.stringify({ ...upsOAuthSuccessFixture, access_token: "token-2", expires_in: 120 })
      },
      {
        status: 200,
        headers: {},
        body: JSON.stringify(upsShopResponseFixture)
      }
    ]);

    const { service, clock } = buildService(httpClient);

    await service.execute(validInput);
    await service.execute(validInput);
    clock.advanceBy(95_000);
    await service.execute(validInput);

    expect(httpClient.requests.filter((request) => request.url === config.oauthUrl)).toHaveLength(2);
    const rateRequests = httpClient.requests.filter((request) => request.url !== config.oauthUrl);
    expect(rateRequests[0]).toBeDefined();
    expect(rateRequests[1]).toBeDefined();
    expect(rateRequests[2]).toBeDefined();
    expect(rateRequests[0]?.headers.Authorization).toBe("Bearer token-1");
    expect(rateRequests[1]?.headers.Authorization).toBe("Bearer token-1");
    expect(rateRequests[2]?.headers.Authorization).toBe("Bearer token-2");
  });

  it("refreshes token on a 401 response and retries once", async () => {
    const httpClient = new ScriptedHttpClient([
      {
        status: 200,
        headers: {},
        body: JSON.stringify({ ...upsOAuthSuccessFixture, access_token: "stale-token" })
      },
      {
        status: 401,
        headers: {},
        body: JSON.stringify(upsErrorFixture)
      },
      {
        status: 200,
        headers: {},
        body: JSON.stringify({ ...upsOAuthSuccessFixture, access_token: "fresh-token" })
      },
      {
        status: 200,
        headers: {},
        body: JSON.stringify(upsShopResponseFixture)
      }
    ]);

    const { service } = buildService(httpClient);
    const quotes = await service.execute(validInput);

    expect(quotes).toHaveLength(2);
    const rateRequests = httpClient.requests.filter((request) => request.url !== config.oauthUrl);
    expect(rateRequests).toHaveLength(2);
    expect(rateRequests[0]).toBeDefined();
    expect(rateRequests[1]).toBeDefined();
    expect(rateRequests[0]?.headers.Authorization).toBe("Bearer stale-token");
    expect(rateRequests[1]?.headers.Authorization).toBe("Bearer fresh-token");
  });

  it("maps upstream rate limits into structured errors", async () => {
    const httpClient = new ScriptedHttpClient([
      {
        status: 200,
        headers: {},
        body: JSON.stringify(upsOAuthSuccessFixture)
      },
      {
        status: 429,
        headers: {},
        body: JSON.stringify(upsErrorFixture)
      }
    ]);

    const { service } = buildService(httpClient);
    const result = service.execute(validInput);

    await expect(result).rejects.toBeInstanceOf(RateLimitError);
    await expect(result).rejects.toMatchObject({
      code: "RATE_LIMITED"
    });
  });

  it("maps non-auth 4xx responses into structured rejected errors", async () => {
    const httpClient = new ScriptedHttpClient([
      {
        status: 200,
        headers: {},
        body: JSON.stringify(upsOAuthSuccessFixture)
      },
      {
        status: 400,
        headers: {},
        body: JSON.stringify(upsErrorFixture)
      }
    ]);

    const { service } = buildService(httpClient);
    const result = service.execute(validInput);

    await expect(result).rejects.toBeInstanceOf(UpstreamRejectedError);
    await expect(result).rejects.toMatchObject({
      code: "UPSTREAM_REJECTED"
    });
  });

  it("maps upstream 5xx responses into structured unavailable errors", async () => {
    const httpClient = new ScriptedHttpClient([
      {
        status: 200,
        headers: {},
        body: JSON.stringify(upsOAuthSuccessFixture)
      },
      {
        status: 503,
        headers: {},
        body: JSON.stringify(upsErrorFixture)
      }
    ]);

    const { service } = buildService(httpClient);
    const result = service.execute(validInput);

    await expect(result).rejects.toBeInstanceOf(UpstreamUnavailableError);
    await expect(result).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE"
    });
  });

  it("maps malformed JSON into structured errors", async () => {
    const httpClient = new ScriptedHttpClient([
      {
        status: 200,
        headers: {},
        body: JSON.stringify(upsOAuthSuccessFixture)
      },
      {
        status: 200,
        headers: {},
        body: "{bad json"
      }
    ]);

    const { service } = buildService(httpClient);
    const result = service.execute(validInput);

    await expect(result).rejects.toMatchObject({
      code: "MALFORMED_UPSTREAM_RESPONSE"
    });
  });

  it("maps timeouts into structured errors", async () => {
    const httpClient = new ScriptedHttpClient([
      {
        status: 200,
        headers: {},
        body: JSON.stringify(upsOAuthSuccessFixture)
      },
      new TransportTimeoutError("timed out")
    ]);

    const { service } = buildService(httpClient);
    const result = service.execute(validInput);

    await expect(result).rejects.toBeInstanceOf(UpstreamTimeoutError);
    await expect(result).rejects.toMatchObject({
      code: "UPSTREAM_TIMEOUT"
    });
  });

  it("surfaces repeated 401s as authentication failures", async () => {
    const httpClient = new ScriptedHttpClient([
      {
        status: 200,
        headers: {},
        body: JSON.stringify(upsOAuthSuccessFixture)
      },
      {
        status: 401,
        headers: {},
        body: JSON.stringify(upsErrorFixture)
      },
      {
        status: 200,
        headers: {},
        body: JSON.stringify(upsOAuthSuccessFixture)
      },
      {
        status: 401,
        headers: {},
        body: JSON.stringify(upsErrorFixture)
      }
    ]);

    const { service } = buildService(httpClient);
    const result = service.execute(validInput);

    await expect(result).rejects.toBeInstanceOf(AuthenticationFailedError);
    await expect(result).rejects.toMatchObject({
      code: "AUTHENTICATION_FAILED"
    });
  });
});
