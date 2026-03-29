import { ZodError } from "zod";

import {
  InputValidationError,
  MalformedUpstreamResponseError
} from "../domain/errors/app-error.js";
import type { RatingCarrierPort } from "../domain/ports/carrier.js";
import {
  rateQuoteCollectionSchema,
  rateQuoteRequestSchema,
  type RateQuote,
  type RateQuoteRequest
} from "../domain/models/rate.js";

/** Application service entrypoint. */
export class GetRateQuotesService {
  public constructor(private readonly carrier: RatingCarrierPort) {}

  /** Validate input, call carrier, validate normalized output. */
  public async execute(input: unknown): Promise<RateQuote[]> {
    const request = this.parseRequest(input);
    const quotes = await this.carrier.getRates(request);

    try {
      return rateQuoteCollectionSchema.parse(quotes);
    } catch (error) {
      if (error instanceof ZodError) {
        throw new MalformedUpstreamResponseError(
          "Carrier adapter returned invalid normalized quotes.",
          { issues: error.issues },
          { cause: error }
        );
      }

      throw error;
    }
  }

  private parseRequest(input: unknown): RateQuoteRequest {
    try {
      return rateQuoteRequestSchema.parse(input);
    } catch (error) {
      if (error instanceof ZodError) {
        throw new InputValidationError(error);
      }

      throw error;
    }
  }
}
