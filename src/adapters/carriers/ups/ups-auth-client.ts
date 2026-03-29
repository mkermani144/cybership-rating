import {
  AuthenticationFailedError,
  MalformedUpstreamResponseError,
  RateLimitError,
  UpstreamTimeoutError,
  UpstreamUnavailableError
} from "../../../domain/errors/app-error.js";
import type { Clock } from "../../../domain/ports/clock.js";
import type { HttpClient } from "../../../domain/ports/http.js";
import {
  TransportNetworkError,
  TransportTimeoutError
} from "../../../domain/ports/http.js";
import type { CachedToken, TokenRepository } from "../../../domain/ports/token-repository.js";
import type { UpsConfig } from "../../config/load-ups-config.js";
import { upsErrorResponseSchema, upsOAuthResponseSchema } from "./ups-schemas.js";

/** UPS auth adapter. Owns token acquisition + cache policy. */
export class UpsAuthClient {
  private static readonly refreshSkewMs = 30_000;

  public constructor(
    private readonly config: UpsConfig,
    private readonly httpClient: HttpClient,
    private readonly tokenRepository: TokenRepository,
    private readonly clock: Clock
  ) {}

  /** Return a valid bearer token. */
  public async getAccessToken(forceRefresh = false): Promise<string> {
    const cacheKey = this.buildCacheKey();

    if (!forceRefresh) {
      const cached = await this.tokenRepository.get(cacheKey);
      if (cached && this.isUsable(cached)) {
        return cached.accessToken;
      }
    }

    const token = await this.fetchFreshToken();
    await this.tokenRepository.save(cacheKey, token);
    return token.accessToken;
  }

  /** Drop cached token after 401s. */
  public async clearToken(): Promise<void> {
    await this.tokenRepository.clear(this.buildCacheKey());
  }

  private isUsable(token: CachedToken): boolean {
    return token.expiresAtEpochMs - UpsAuthClient.refreshSkewMs > this.clock.now();
  }

  private buildCacheKey(): string {
    return `ups:${this.config.clientId}`;
  }

  private async fetchFreshToken(): Promise<CachedToken> {
    try {
      const headers: Record<string, string> = {
        Authorization: `Basic ${Buffer.from(
          `${this.config.clientId}:${this.config.clientSecret}`
        ).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json"
      };

      if (this.config.merchantId) {
        headers["x-merchant-id"] = this.config.merchantId;
      }

      const response = await this.httpClient.send({
        method: "POST",
        url: this.config.oauthUrl,
        headers,
        body: "grant_type=client_credentials",
        timeoutMs: this.config.timeoutMs
      });

      if (response.status === 429) {
        throw new RateLimitError("UPS OAuth rate limit exceeded.");
      }

      if (response.status === 401 || response.status === 403) {
        throw new AuthenticationFailedError("UPS OAuth credentials rejected.", {
          upstream: this.tryParseUpsErrors(response.body)
        });
      }

      if (response.status >= 500) {
        throw new UpstreamUnavailableError("UPS OAuth service unavailable.", {
          status: response.status
        });
      }

      if (response.status < 200 || response.status >= 300) {
        throw new AuthenticationFailedError("UPS OAuth request failed.", {
          status: response.status,
          upstream: this.tryParseUpsErrors(response.body)
        });
      }

      const parsedBody = this.parseJson(response.body);
      const parsedToken = upsOAuthResponseSchema.parse(parsedBody);

      return {
        accessToken: parsedToken.access_token,
        tokenType: parsedToken.token_type,
        expiresAtEpochMs: this.clock.now() + parsedToken.expires_in * 1000
      };
    } catch (error) {
      if (error instanceof TransportTimeoutError) {
        throw new UpstreamTimeoutError("UPS OAuth request timed out.", undefined, { cause: error });
      }

      if (error instanceof TransportNetworkError) {
        throw new UpstreamUnavailableError("UPS OAuth network request failed.", undefined, {
          cause: error
        });
      }

      throw error;
    }
  }

  private parseJson(body: string): unknown {
    try {
      return JSON.parse(body);
    } catch (error) {
      throw new MalformedUpstreamResponseError("UPS OAuth returned malformed JSON.", undefined, {
        cause: error instanceof Error ? error : undefined
      });
    }
  }

  private tryParseUpsErrors(body: string): Array<{ code: string; message: string }> | undefined {
    try {
      return upsErrorResponseSchema.parse(JSON.parse(body)).response.errors;
    } catch {
      return undefined;
    }
  }
}
