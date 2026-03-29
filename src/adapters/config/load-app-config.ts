import { z } from "zod";

import { ConfigurationError } from "../../domain/errors/app-error.js";
import { loadUpsConfig, type UpsConfig } from "./load-ups-config.js";

const appEnvSchema = z.object({
  CARRIER: z.literal("ups").default("ups")
});

/** Supported carrier ids at bootstrap time. */
export type Carrier = z.infer<typeof appEnvSchema>["CARRIER"];

/** App-level composition config. */
export type AppConfig = {
  carrier: Carrier;
  ups: UpsConfig;
};

/** Load app-level config, including selected carrier. */
export const loadAppConfig = (env: NodeJS.ProcessEnv = process.env): AppConfig => {
  try {
    const parsed = appEnvSchema.parse(env);

    return {
      carrier: parsed.CARRIER,
      ups: loadUpsConfig(env)
    };
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ConfigurationError(error);
    }

    throw error;
  }
};
