import type { RateQuote, RateQuoteRequest } from "../models/rate.js";

/** Carrier-side rating contract. */
export interface RatingCarrierPort {
  readonly carrierCode: string;
  getRates(request: RateQuoteRequest): Promise<RateQuote[]>;
}
