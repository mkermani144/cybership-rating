import {
  type HttpClient,
  type HttpRequest,
  type HttpResponse,
  TransportNetworkError,
  TransportTimeoutError
} from "../../domain/ports/http.js";

/** HTTP adapter backed by native fetch. */
export class FetchHttpClient implements HttpClient {
  public async send(request: HttpRequest): Promise<HttpResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), request.timeoutMs);

    try {
      const response = await fetch(request.url, {
        method: request.method,
        headers: request.headers,
        ...(request.body ? { body: request.body } : {}),
        signal: controller.signal
      });

      const body = await response.text();
      const headers = Object.fromEntries(response.headers.entries());

      return {
        status: response.status,
        headers,
        body
      };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new TransportTimeoutError(`Request timed out: ${request.url}`, { cause: error });
      }

      throw new TransportNetworkError(`Request failed: ${request.url}`, {
        cause: error instanceof Error ? error : undefined
      });
    } finally {
      clearTimeout(timeout);
    }
  }
}
