export const timeOptions = Array.from({ length: 24 }, (_, hour) => {
  const value = `${String(hour).padStart(2, "0")}:00`;
  return { value, label: value };
});

/** The current time as HH:MM (hours and minutes), for time fields that start at "now" and can be changed. */
export const currentTimeValue = (): string => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
};

/** Today's date as YYYY-MM-DD (the earliest date a new instant / schedule truck can be given). */
export const todayDateValue = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

/** A new truck or schedule starts 15 minutes from now: that moment's date (YYYY-MM-DD) and time (HH:MM). */
const DEFAULT_LEAD_MS = 15 * 60 * 1000;
export const defaultDispatchDateTime = (): { date: string; time: string } => {
  const at = new Date(Date.now() + DEFAULT_LEAD_MS);
  const pad = (n: number) => String(n).padStart(2, "0");
  return { date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`, time: `${pad(at.getHours())}:${pad(at.getMinutes())}` };
};

/**
 * How far behind "now" a date and time may be and still count as now. The forms start on the current date and time; filling
 * them in takes a few minutes, and that default must not turn into "can't be in the past" by the time Save is clicked.
 */
const PAST_GRACE_MS = 30 * 60 * 1000;

/** True when the date (YYYY-MM-DD) and time (HH:MM) are more than 30 minutes in the past; false when either is empty. */
export const isPastDateTime = (date: string, time: string): boolean => {
  if (!date || !time) return false;
  const chosen = new Date(`${date}T${time}`);
  return !Number.isNaN(chosen.getTime()) && chosen.getTime() < Date.now() - PAST_GRACE_MS;
};
