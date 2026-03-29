/** Raw HTTP request at the outbound port. */
export interface HttpRequest {
  method: "GET" | "POST";
  url: string;
  headers: Record<string, string>;
  body?: string;
  timeoutMs: number;
}

/** Raw HTTP response at the outbound port. */
export interface HttpResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

/** Transport abstraction. */
export interface HttpClient {
  send(request: HttpRequest): Promise<HttpResponse>;
}

/** Transport timeout marker. */
export class TransportTimeoutError extends Error {
  public constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "TransportTimeoutError";
  }
}

/** Transport network marker. */
export class TransportNetworkError extends Error {
  public constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "TransportNetworkError";
  }
}
