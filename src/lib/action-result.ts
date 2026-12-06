import { z } from "zod";

/** Uniform return type for server actions, so forms can show errors without try/catch. */
export type ActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export function validationFailure(error: z.ZodError): ActionResult<never> {
  return {
    ok: false,
    error: "Please check the highlighted fields.",
    fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[]>,
  };
}
