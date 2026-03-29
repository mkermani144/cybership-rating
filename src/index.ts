import { GetRateQuotesService } from "./service/get-rate-quotes-service.js";
import { SystemClock } from "./adapters/clock/system-clock.js";
import { loadAppConfig, type AppConfig } from "./adapters/config/load-app-config.js";
import type { UpsConfig } from "./adapters/config/load-ups-config.js";
import { FetchHttpClient } from "./adapters/http/fetch-http-client.js";
import { InMemoryTokenRepository } from "./adapters/repositories/in-memory-token-repository.js";
import { UpsAuthClient } from "./adapters/carriers/ups/ups-auth-client.js";
import { UpsRatingCarrier } from "./adapters/carriers/ups/ups-rating-carrier.js";

export * from "./service/get-rate-quotes-service.js";
export * from "./domain/errors/app-error.js";
export * from "./domain/models/rate.js";
export * from "./domain/ports/carrier.js";
export * from "./domain/ports/clock.js";
export * from "./domain/ports/http.js";
export * from "./domain/ports/token-repository.js";
export * from "./adapters/config/load-app-config.js";
export * from "./adapters/config/load-ups-config.js";

/** Composition root. Wires adapters into the service via ports. */
export const createRatingService = (config: AppConfig = loadAppConfig()) => {
  switch (config.carrier) {
    case "ups":
      return createUpsRatingService(config.ups);
  }
};

/** Carrier-specific UPS composition. */
export const createUpsRatingService = (config: UpsConfig) => {
  const httpClient = new FetchHttpClient();
  const tokenRepository = new InMemoryTokenRepository();
  const authClient = new UpsAuthClient(config, httpClient, tokenRepository, new SystemClock());
  const carrier = new UpsRatingCarrier(config, httpClient, authClient);

  return new GetRateQuotesService(carrier);
};
