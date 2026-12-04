import { getErrorMessage } from "./getErrorMessage";

/**
 * True when an API error means "there is no such record" (as opposed to a load failure).
 * Some endpoints answer 404; others answer 400 with a message such as "Driver with ID 9 not found" or
 * "Product Doesn't exist", so both are treated as "not found".
 */
export function isNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("status" in error)) return false;
  const status = (error as { status: unknown }).status;
  if (status === 404) return true;
  if (status !== 400) return false;
  return /not\s*found|doesn.?t\s*exist|does\s*not\s*exist|no\s+such/i.test(getErrorMessage(error, ""));
}
