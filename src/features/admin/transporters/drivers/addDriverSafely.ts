import { getErrorMessage } from "../../../../core/api/getErrorMessage";
import type { AddDriverPayload, Driver } from "../../../../core/store/driversApi";

/** A problem with the driver that the user can act on; its message is shown as it is. */
export class DriverProblem extends Error {}

/** Mobile numbers compared on their digits, ignoring a +91 / 0 prefix, spaces and dashes. */
export const sameMobileNumber = (a: string | null | undefined, b: string | null | undefined) => {
  const digits = (value: string | null | undefined) => (value ?? "").replace(/\D/g, "").slice(-10);
  const x = digits(a);
  return x.length > 0 && x === digits(b);
};

const isInactive = (driver: Driver) => driver.isActive === false || /inactive|deleted/i.test(driver.status ?? "");

interface AddDriverSafelyOptions {
  payload: AddDriverPayload;
  /** POST AddDriver (answers with a status message only). */
  add: (payload: AddDriverPayload) => Promise<unknown>;
  /** GET GetDriverByMobile: the driver, or null when there is none (the API answers 400 "Driver not found."). */
  lookUp: (mobileNumber: string) => Promise<Driver | null>;
}

/**
 * Adds a driver and returns the saved record (AddDriver returns no id, so it is read back by mobile number).
 *
 * When the number already belongs to a driver, AddDriver answers "OK" without creating anyone, and the read-back used
 * to fail with the API's bare "Driver not found.". Now the number is looked up first: an active driver with it is
 * reused, an inactive one gets a clear message; and a driver that still cannot be read back after adding gets a
 * message that says what to do. Throws DriverProblem for anything the user should be told.
 */
export async function addDriverSafely({ payload, add, lookUp }: AddDriverSafelyOptions): Promise<Driver> {
  const mobileNumber = payload.mobileNumber.trim();
  const name = payload.driverName.trim();

  const existing = await lookUp(mobileNumber);
  if (existing) {
    if (isInactive(existing)) {
      throw new DriverProblem(
        `The mobile number ${mobileNumber} belongs to ${existing.driverName || "a driver"}, who is not active. Activate the driver in Driver Master, or enter a different number.`,
      );
    }
    return existing;
  }

  const reply = await add({ ...payload, driverName: name, mobileNumber });
  const created = await lookUp(mobileNumber);
  if (created) return created;

  // Nothing was created: pass on the API's reason when it gave one (e.g. "already exists"), never "Driver not found.".
  const said = typeof reply === "string" ? getErrorMessage({ data: reply }, "") : "";
  throw new DriverProblem(
    said && !/success|added|saved|created/i.test(said)
      ? `The driver could not be added: ${said}`
      : `The driver ${name} could not be added with the mobile number ${mobileNumber}. The number may belong to a driver who is not active - check Driver Master, or enter a different number.`,
  );
}

/** A GetDriverByMobile lookup that answers null instead of failing when there is no such driver. */
export const lookUpDriverWith =
  (fetchDriverByMobile: (mobile: string, preferCache?: boolean) => { unwrap: () => Promise<Driver | null> }) =>
  async (mobileNumber: string): Promise<Driver | null> => {
    try {
      return (await fetchDriverByMobile(mobileNumber, false).unwrap()) ?? null;
    } catch {
      return null;
    }
  };
