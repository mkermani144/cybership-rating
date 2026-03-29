import { z } from "zod";

/** Money normalized for callers. */
export const moneySchema = z.object({
  currencyCode: z.string().trim().length(3),
  amount: z.string().trim().min(1)
});

/** Address accepted by the service. */
export const addressSchema = z.object({
  addressLines: z.array(z.string().trim().min(1).max(35)).min(1).max(3),
  city: z.string().trim().min(1).max(30),
  stateProvinceCode: z.string().trim().min(1).max(10).optional(),
  postalCode: z.string().trim().min(1).max(16),
  countryCode: z.string().trim().length(2)
});

/** Parcel domain model. */
export const parcelSchema = z.object({
  dimensions: z.object({
    unit: z.enum(["IN", "CM"]),
    length: z.number().positive(),
    width: z.number().positive(),
    height: z.number().positive()
  }),
  weight: z.object({
    unit: z.enum(["LBS", "KGS"]),
    value: z.number().positive()
  })
});

/** Service-level request model. */
export const rateQuoteRequestSchema = z.object({
  origin: addressSchema,
  destination: addressSchema,
  packages: z.array(parcelSchema).min(1),
  serviceLevel: z.string().trim().min(1).max(3).optional()
});

/** Normalized quote returned to callers. */
export const rateQuoteSchema = z.object({
  carrier: z.literal("ups"),
  serviceLevel: z.string().trim().min(1),
  totalCharge: moneySchema
});

/** Collection schema used at the service boundary. */
export const rateQuoteCollectionSchema = z.array(rateQuoteSchema).min(1);

export type Address = z.infer<typeof addressSchema>;
export type Parcel = z.infer<typeof parcelSchema>;
export type Money = z.infer<typeof moneySchema>;
export type RateQuoteRequest = z.infer<typeof rateQuoteRequestSchema>;
export type RateQuote = z.infer<typeof rateQuoteSchema>;
