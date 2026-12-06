export type BookingErrorCode =
  | "NOT_FOUND"
  | "INVALID_SLOT"
  | "SLOT_TAKEN"
  | "PATIENT_CONFLICT"
  | "FORBIDDEN"
  | "INVALID_STATE";

/** A predictable, user-presentable failure (as opposed to a bug or outage). */
export class BookingError extends Error {
  constructor(
    public code: BookingErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "BookingError";
  }
}
