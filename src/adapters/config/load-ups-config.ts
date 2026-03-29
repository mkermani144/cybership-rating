import { z } from "zod";

import { ConfigurationError } from "../../domain/errors/app-error.js";

const envSchema = z.object({
  UPS_CLIENT_ID: z.string().trim().min(1),
  UPS_CLIENT_SECRET: z.string().trim().min(1),
  UPS_ACCOUNT_NUMBER: z.string().trim().length(6).optional(),
  UPS_BASE_URL: z.string().trim().url().default("https://wwwcie.ups.com/api"),
  UPS_OAUTH_URL: z
    .string()
    .trim()
    .url()
    .default("https://wwwcie.ups.com/security/v1/oauth/token"),
  UPS_RATE_VERSION: z.string().trim().regex(/^v\d{4}$/).default("v2409"),
  UPS_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
  UPS_TRANSACTION_SRC: z.string().trim().min(1).default("cybership-rating"),
  UPS_MERCHANT_ID: z.string().trim().optional()
});

/** UPS runtime config. */
export type UpsConfig = {
  clientId: string;
  clientSecret: string;
  accountNumber?: string;
  baseUrl: string;
  oauthUrl: string;
  rateVersion: string;
  timeoutMs: number;
  transactionSrc: string;
  merchantId?: string;
};

/** Load and validate UPS config from env. */
export const loadUpsConfig = (env: NodeJS.ProcessEnv = process.env): UpsConfig => {
  try {
    const parsed = envSchema.parse(env);

    return {
      clientId: parsed.UPS_CLIENT_ID,
      clientSecret: parsed.UPS_CLIENT_SECRET,
      baseUrl: parsed.UPS_BASE_URL.replace(/\/+$/, ""),
      oauthUrl: parsed.UPS_OAUTH_URL,
      rateVersion: parsed.UPS_RATE_VERSION,
      timeoutMs: parsed.UPS_TIMEOUT_MS,
      transactionSrc: parsed.UPS_TRANSACTION_SRC,
      ...(parsed.UPS_ACCOUNT_NUMBER ? { accountNumber: parsed.UPS_ACCOUNT_NUMBER } : {}),
      ...(parsed.UPS_MERCHANT_ID ? { merchantId: parsed.UPS_MERCHANT_ID } : {})
    };
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ConfigurationError(error);
    }

    throw error;
  }
};
