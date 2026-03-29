import { z } from "zod";

const arrayify = <T extends z.ZodTypeAny>(schema: T) =>
  z.union([schema, z.array(schema)]).transform((value) => (Array.isArray(value) ? value : [value]));

/** UPS error payload from the OpenAPI spec. */
export const upsErrorResponseSchema = z.object({
  response: z.object({
    errors: z.array(
      z.object({
        code: z.string().trim().min(1),
        message: z.string().trim().min(1)
      })
    )
  })
});

/** OAuth client-credentials response. */
export const upsOAuthResponseSchema = z.object({
  access_token: z.string().trim().min(1),
  token_type: z.string().trim().min(1),
  expires_in: z.coerce.number().positive()
});

const upsMoneySchema = z.object({
  CurrencyCode: z.string().trim().min(1),
  MonetaryValue: z.string().trim().min(1)
});

const upsAlertSchema = z.object({
  Code: z.string().trim().min(1),
  Description: z.string().trim().min(1)
});

const upsBillingWeightSchema = z.object({
  UnitOfMeasurement: z
    .object({
      Code: z.string().trim().min(1).optional(),
      Description: z.string().trim().min(1).optional()
    })
    .optional(),
  Weight: z.string().trim().min(1)
});

const upsRatedPackageSchema = z.object({
  TransportationCharges: upsMoneySchema,
  ServiceOptionsCharges: upsMoneySchema,
  TotalCharges: upsMoneySchema,
  BillingWeight: upsBillingWeightSchema.optional()
});

const upsRatedShipmentSchema = z.object({
  Service: z.object({
    Code: z.string().trim().min(1),
    Description: z.string().trim().min(1).optional()
  }),
  BillingWeight: upsBillingWeightSchema,
  TransportationCharges: upsMoneySchema,
  ServiceOptionsCharges: upsMoneySchema,
  TotalCharges: upsMoneySchema,
  NegotiatedRateCharges: z
    .object({
      TotalCharge: upsMoneySchema
    })
    .optional(),
  RatedPackage: arrayify(upsRatedPackageSchema),
  RatedShipmentAlert: arrayify(upsAlertSchema).optional().default([]),
  TimeInTransit: z
    .object({
      ServiceSummary: z
        .object({
          EstimatedArrival: z
            .object({
              Arrival: z.string().trim().min(1).optional(),
              BusinessTransitDays: z.string().trim().min(1).optional()
            })
            .optional()
        })
        .optional()
    })
    .optional(),
  GuaranteedDelivery: z
    .object({
      BusinessDaysInTransit: z.string().trim().min(1).optional(),
      DeliveryByTime: z.string().trim().min(1).optional()
    })
    .optional()
});

/** UPS rate response subset used by the adapter. */
export const upsRateResponseSchema = z.object({
  RateResponse: z.object({
    Response: z.object({
      ResponseStatus: z.object({
        Code: z.string().trim().min(1),
        Description: z.string().trim().min(1)
      }),
      Alert: arrayify(upsAlertSchema).optional().default([])
    }),
    RatedShipment: arrayify(upsRatedShipmentSchema)
  })
});
