import "server-only";
import { z } from "zod";

const emptyToUndefined = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? undefined : val;

const envSchema = z.object({
  HINDSIGHT_API_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default("https://api.hindsight.vectorize.io"),
  ),
  HINDSIGHT_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  DATABASE_URL: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  DEALPULSE_DB_PATH: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  LLM_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  LLM_BASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  LLM_MODEL: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  DEALPULSE_ACCESS_TOKEN: z.preprocess(
    emptyToUndefined,
    z.string().min(1).optional(),
  ),
  DEALPULSE_SESSION_TTL_SECONDS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(60).max(604800).default(28800),
  ),
});

export type ServerEnv = z.infer<typeof envSchema>;

export function getServerEnv(): ServerEnv {
  return envSchema.parse(process.env);
}

export function isHindsightConfigured(): boolean {
  return Boolean(getServerEnv().HINDSIGHT_API_KEY);
}

export function isExternalLlmConfigured(): boolean {
  return Boolean(getServerEnv().LLM_API_KEY);
}
