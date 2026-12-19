import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import {
  HindsightServiceError,
  sanitizeErrorMessage,
} from "@/lib/server/hindsight/errors";

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(params: { status: number; code: string; message: string }) {
    super(sanitizeErrorMessage(params.message));
    this.name = "ApiRequestError";
    this.status = params.status;
    this.code = params.code;
  }
}

export function handleApiError(err: unknown) {
  if (err instanceof ApiRequestError) {
    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
      },
      { status: err.status },
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Validation failed",
        code: "VALIDATION_ERROR",
        issues: err.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 },
    );
  }

  if (err instanceof HindsightServiceError) {
    const status =
      err.code === "MISSING_CREDENTIALS"
        ? 503
        : err.code === "AUTH_FAILED"
          ? 401
          : err.code === "RATE_LIMITED"
            ? 429
            : err.statusCode && err.statusCode >= 400 && err.statusCode < 600
              ? err.statusCode
              : 502;

    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
        operation: err.operation,
        retryable: err.retryable,
      },
      { status },
    );
  }

  return NextResponse.json(
    {
      error: sanitizeErrorMessage(err),
      code: "INTERNAL_ERROR",
    },
    { status: 500 },
  );
}
