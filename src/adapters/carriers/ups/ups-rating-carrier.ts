import {
  AuthenticationFailedError,
  MalformedUpstreamResponseError,
  RateLimitError,
  UpstreamRejectedError,
  UpstreamTimeoutError,
  UpstreamUnavailableError
} from "../../../domain/errors/app-error.js";
import type {
  Address,
  Money,
  Parcel,
  RateQuote,
  RateQuoteRequest
} from "../../../domain/models/rate.js";
import type { RatingCarrierPort } from "../../../domain/ports/carrier.js";
import type { HttpClient } from "../../../domain/ports/http.js";
import {
  TransportNetworkError,
  TransportTimeoutError
} from "../../../domain/ports/http.js";
import type { UpsConfig } from "../../config/load-ups-config.js";
import { UpsAuthClient } from "./ups-auth-client.js";
import { upsErrorResponseSchema, upsRateResponseSchema } from "./ups-schemas.js";

type UpsMoney = {
  CurrencyCode: string;
  MonetaryValue: string;
};

/** UPS carrier adapter. Translates domain requests to/from UPS payloads. */
export class UpsRatingCarrier implements RatingCarrierPort {
  public readonly carrierCode = "ups";

  public constructor(
    private readonly config: UpsConfig,
    private readonly httpClient: HttpClient,
    private readonly authClient: UpsAuthClient
  ) {}

  /** Build UPS payload, call carrier, normalize quotes. */
  public async getRates(request: RateQuoteRequest): Promise<RateQuote[]> {
    return this.sendRateRequest(request, false);
  }

  private async sendRateRequest(
    request: RateQuoteRequest,
    allowAuthRetry: boolean
  ): Promise<RateQuote[]> {
    try {
      const accessToken = await this.authClient.getAccessToken();
      const requestOption = request.serviceLevel ? "Rate" : "Shop";
      const response = await this.httpClient.send({
        method: "POST",
        url: `${this.config.baseUrl}/rating/${this.config.rateVersion}/${requestOption}`,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          Accept: "application/json",
          transId: crypto.randomUUID(),
          transactionSrc: this.config.transactionSrc
        },
        body: JSON.stringify(this.buildRequestPayload(request, requestOption)),
        timeoutMs: this.config.timeoutMs
      });

      if (response.status === 401 && !allowAuthRetry) {
        await this.authClient.clearToken();
        await this.authClient.getAccessToken(true);
        return this.sendRateRequest(request, true);
      }

      if (response.status === 401 || response.status === 403) {
        throw new AuthenticationFailedError("UPS rate request unauthorized.", {
          status: response.status,
          upstream: this.tryParseUpsErrors(response.body)
        });
      }

      if (response.status === 429) {
        throw new RateLimitError("UPS rate request was rate limited.", {
          upstream: this.tryParseUpsErrors(response.body)
        });
      }

      if (response.status >= 500) {
        throw new UpstreamUnavailableError("UPS rate service unavailable.", {
          status: response.status,
          upstream: this.tryParseUpsErrors(response.body)
        });
      }

      if (response.status < 200 || response.status >= 300) {
        throw new UpstreamRejectedError("UPS rate request rejected.", {
          status: response.status,
          upstream: this.tryParseUpsErrors(response.body)
        });
      }

      const parsed = upsRateResponseSchema.parse(this.parseJson(response.body));
      const status = parsed.RateResponse.Response.ResponseStatus;

      if (status.Code !== "1") {
        throw new UpstreamRejectedError("UPS returned a non-success rating response.", {
          statusCode: status.Code,
          statusDescription: status.Description
        });
      }

      return parsed.RateResponse.RatedShipment.map((shipment) =>
        this.mapRatedShipment(shipment, parsed.RateResponse.Response.Alert)
      ).sort((left, right) => Number.parseFloat(left.totalCharge.amount) - Number.parseFloat(right.totalCharge.amount));
    } catch (error) {
      if (error instanceof TransportTimeoutError) {
        throw new UpstreamTimeoutError("UPS rate request timed out.", undefined, { cause: error });
      }

      if (error instanceof TransportNetworkError) {
        throw new UpstreamUnavailableError("UPS rate network request failed.", undefined, {
          cause: error
        });
      }

      throw error;
    }
  }

  private buildRequestPayload(request: RateQuoteRequest, requestOption: "Rate" | "Shop") {
    return {
      RateRequest: {
        Request: {
          RequestOption: requestOption,
          SubVersion: this.config.rateVersion.replace(/^v/, ""),
          TransactionReference: {
            CustomerContext: "cybership-rating"
          }
        },
        Shipment: {
          Shipper: {
            Name: "Origin Shipper",
            ...(this.config.accountNumber ? { ShipperNumber: this.config.accountNumber } : {}),
            Address: this.mapAddress(request.origin)
          },
          ShipTo: {
            Name: "Destination Receiver",
            Address: this.mapAddress(request.destination)
          },
          ShipFrom: {
            Name: "Origin Shipper",
            Address: this.mapAddress(request.origin)
          },
          PaymentDetails: {
            ShipmentCharge: [
              {
                Type: "01",
                BillShipper: {
                  AccountNumber: this.config.accountNumber ?? ""
                }
              }
            ]
          },
          ...(this.config.accountNumber
            ? {
                ShipmentRatingOptions: {
                  NegotiatedRatesIndicator: "Y"
                }
              }
            : {}),
          ...(request.serviceLevel
            ? {
                Service: {
                  Code: request.serviceLevel
                }
              }
            : {}),
          NumOfPieces: String(request.packages.length),
          Package: request.packages.map((parcel) => this.mapPackage(parcel))
        }
      }
    };
  }

  private mapAddress(address: Address) {
    return {
      AddressLine: address.addressLines,
      City: address.city,
      ...(address.stateProvinceCode ? { StateProvinceCode: address.stateProvinceCode } : {}),
      PostalCode: address.postalCode,
      CountryCode: address.countryCode
    };
  }

  private mapPackage(parcel: Parcel) {
    return {
      PackagingType: {
        Code: "02"
      },
      Dimensions: {
        UnitOfMeasurement: {
          Code: parcel.dimensions.unit
        },
        Length: this.formatNumber(parcel.dimensions.length),
        Width: this.formatNumber(parcel.dimensions.width),
        Height: this.formatNumber(parcel.dimensions.height)
      },
      PackageWeight: {
        UnitOfMeasurement: {
          Code: parcel.weight.unit
        },
        Weight: this.formatNumber(parcel.weight.value)
      }
    };
  }

  private mapRatedShipment(
    shipment: Awaited<ReturnType<typeof upsRateResponseSchema.parse>>["RateResponse"]["RatedShipment"][number],
    _responseAlerts: Array<{ Code: string; Description: string }>
  ): RateQuote {
    const publishedTotalCharge = this.mapMoney(shipment.TotalCharges);
    const negotiatedTotalCharge = shipment.NegotiatedRateCharges
      ? this.mapMoney(shipment.NegotiatedRateCharges.TotalCharge)
      : undefined;
    const totalCharge = negotiatedTotalCharge ?? publishedTotalCharge;

    return {
      carrier: "ups",
      serviceLevel: shipment.Service.Code,
      totalCharge
    };
  }

  private mapMoney(value: UpsMoney): Money {
    return {
      currencyCode: value.CurrencyCode,
      amount: value.MonetaryValue
    };
  }

  private parseJson(body: string): unknown {
    try {
      return JSON.parse(body);
    } catch (error) {
      throw new MalformedUpstreamResponseError("UPS rate endpoint returned malformed JSON.", undefined, {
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

  private formatNumber(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toString();
  }
}
