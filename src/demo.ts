import type { HttpClient, HttpRequest, HttpResponse } from "./domain/ports/http.js";
import { GetRateQuotesService } from "./service/get-rate-quotes-service.js";
import { SystemClock } from "./adapters/clock/system-clock.js";
import { InMemoryTokenRepository } from "./adapters/repositories/in-memory-token-repository.js";
import { UpsAuthClient } from "./adapters/carriers/ups/ups-auth-client.js";
import { UpsRatingCarrier } from "./adapters/carriers/ups/ups-rating-carrier.js";
import {
  upsOAuthSuccessFixture,
  upsShopResponseFixture
} from "./examples/ups-doc-fixtures.js";

/** Small scripted transport for offline demo usage. */
class DemoHttpClient implements HttpClient {
  private readonly responses: HttpResponse[] = [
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
  ];

  public async send(_request: HttpRequest): Promise<HttpResponse> {
    const next = this.responses.shift();
    if (!next) {
      throw new Error("No scripted response left.");
    }

    return next;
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
  transactionSrc: "cybership-rating-demo"
};

const httpClient = new DemoHttpClient();
const tokenRepository = new InMemoryTokenRepository();
const authClient = new UpsAuthClient(config, httpClient, tokenRepository, new SystemClock());
const carrier = new UpsRatingCarrier(config, httpClient, authClient);
const service = new GetRateQuotesService(carrier);

const quotes = await service.execute({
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
        unit: "IN",
        length: 5,
        width: 5,
        height: 5
      },
      weight: {
        unit: "LBS",
        value: 1
      }
    }
  ]
});

console.log(JSON.stringify(quotes, null, 2));
