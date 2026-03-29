/** Docs-based OAuth success fixture. */
export const upsOAuthSuccessFixture = {
  access_token: "test-access-token",
  token_type: "Bearer",
  expires_in: 3600
};

/** Docs-based simple shop response fixture. */
export const upsShopResponseFixture = {
  RateResponse: {
    Response: {
      ResponseStatus: {
        Code: "1",
        Description: "Success"
      },
      Alert: [
        {
          Code: "110971",
          Description: "Your invoice may vary from the displayed reference rates."
        }
      ]
    },
    RatedShipment: [
      {
        Service: {
          Code: "03",
          Description: "Ground"
        },
        BillingWeight: {
          UnitOfMeasurement: {
            Code: "LBS",
            Description: "Pounds"
          },
          Weight: "1.0"
        },
        TransportationCharges: {
          CurrencyCode: "USD",
          MonetaryValue: "12.34"
        },
        ServiceOptionsCharges: {
          CurrencyCode: "USD",
          MonetaryValue: "0.00"
        },
        TotalCharges: {
          CurrencyCode: "USD",
          MonetaryValue: "12.34"
        },
        RatedPackage: [
          {
            TransportationCharges: {
              CurrencyCode: "USD",
              MonetaryValue: "12.34"
            },
            ServiceOptionsCharges: {
              CurrencyCode: "USD",
              MonetaryValue: "0.00"
            },
            TotalCharges: {
              CurrencyCode: "USD",
              MonetaryValue: "12.34"
            },
            BillingWeight: {
              UnitOfMeasurement: {
                Code: "LBS"
              },
              Weight: "1.0"
            }
          }
        ],
        RatedShipmentAlert: [
          {
            Code: "10002",
            Description: "Additional handling charges may apply."
          }
        ]
      },
      {
        Service: {
          Code: "02",
          Description: "2nd Day Air"
        },
        BillingWeight: {
          UnitOfMeasurement: {
            Code: "LBS",
            Description: "Pounds"
          },
          Weight: "1.0"
        },
        TransportationCharges: {
          CurrencyCode: "USD",
          MonetaryValue: "28.75"
        },
        ServiceOptionsCharges: {
          CurrencyCode: "USD",
          MonetaryValue: "0.00"
        },
        TotalCharges: {
          CurrencyCode: "USD",
          MonetaryValue: "28.75"
        },
        NegotiatedRateCharges: {
          TotalCharge: {
            CurrencyCode: "USD",
            MonetaryValue: "24.10"
          }
        },
        RatedPackage: [
          {
            TransportationCharges: {
              CurrencyCode: "USD",
              MonetaryValue: "28.75"
            },
            ServiceOptionsCharges: {
              CurrencyCode: "USD",
              MonetaryValue: "0.00"
            },
            TotalCharges: {
              CurrencyCode: "USD",
              MonetaryValue: "28.75"
            },
            BillingWeight: {
              UnitOfMeasurement: {
                Code: "LBS"
              },
              Weight: "1.0"
            }
          }
        ],
        GuaranteedDelivery: {
          BusinessDaysInTransit: "2",
          DeliveryByTime: "10:30 A.M."
        }
      }
    ]
  }
};

/** Docs-based UPS error fixture. */
export const upsErrorFixture = {
  response: {
    errors: [
      {
        code: "111285",
        message: "The requested service is unavailable between the selected locations."
      }
    ]
  }
};
