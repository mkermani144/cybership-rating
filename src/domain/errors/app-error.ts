import { ZodError, z } from "zod";

/** Structured error payload exposed by the module. */
export const appErrorPayloadSchema = z.object({
  code: z.string().trim().min(1),
  message: z.string().trim().min(1),
  details: z.record(z.string(), z.unknown()).optional()
});

/** Base domain error. */
export class AppError extends Error {
  public readonly code: string;
  public readonly details: Record<string, unknown> | undefined;

  public constructor(
    code: string,
    message: string,
    details?: Record<string, unknown>,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = this.constructor.name;
    this.code = code;
    this.details = details;
  }

  /** Stable payload for logs and callers. */
  public toJSON(): z.infer<typeof appErrorPayloadSchema> {
    return {
      code: this.code,
      message: this.message,
      ...(this.details ? { details: this.details } : {})
    };
  }
}

/** Invalid caller input. */
export class InputValidationError extends AppError {
  public constructor(error: ZodError) {
    super("INPUT_VALIDATION", "Input validation failed.", {
      issues: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
        code: issue.code
      }))
    });
  }
}

/** Invalid environment/config input. */
export class ConfigurationError extends AppError {
  public constructor(error: ZodError) {
    super("CONFIGURATION_ERROR", "Configuration validation failed.", {
      issues: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
        code: issue.code
      }))
    });
  }
}

/** Carrier auth failure. */
export class AuthenticationFailedError extends AppError {
  public constructor(message: string, details?: Record<string, unknown>, options?: ErrorOptions) {
    super("AUTHENTICATION_FAILED", message, details, options);
  }
}

/** Carrier rate limiting. */
export class RateLimitError extends AppError {
  public constructor(message: string, details?: Record<string, unknown>, options?: ErrorOptions) {
    super("RATE_LIMITED", message, details, options);
  }
}

/** Upstream timeout. */
export class UpstreamTimeoutError extends AppError {
  public constructor(message: string, details?: Record<string, unknown>, options?: ErrorOptions) {
    super("UPSTREAM_TIMEOUT", message, details, options);
  }
}

/** Upstream rejected request. */
export class UpstreamRejectedError extends AppError {
  public constructor(message: string, details?: Record<string, unknown>, options?: ErrorOptions) {
    super("UPSTREAM_REJECTED", message, details, options);
  }
}

/** Upstream unavailable. */
export class UpstreamUnavailableError extends AppError {
  public constructor(message: string, details?: Record<string, unknown>, options?: ErrorOptions) {
    super("UPSTREAM_UNAVAILABLE", message, details, options);
  }
}

/** Upstream returned invalid data. */
export class MalformedUpstreamResponseError extends AppError {
  public constructor(message: string, details?: Record<string, unknown>, options?: ErrorOptions) {
    super("MALFORMED_UPSTREAM_RESPONSE", message, details, options);
  }
}

/** Convert unknown failures into stable app errors. */
export const toAppError = (error: unknown): AppError => {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof ZodError) {
    return new MalformedUpstreamResponseError("Invalid response shape returned from carrier.", {
      issues: error.issues
    });
  }

  return new UpstreamUnavailableError("Unexpected failure.", {
    cause: error instanceof Error ? error.message : String(error)
  });
};
