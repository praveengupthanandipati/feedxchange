import type { AddDriverPayload } from "../../../../../core/store/driversApi";

export const bloodGroupOptions = [
  { value: "A+", label: "A+" },
  { value: "A-", label: "A-" },
  { value: "B+", label: "B+" },
  { value: "B-", label: "B-" },
  { value: "AB+", label: "AB+" },
  { value: "AB-", label: "AB-" },
  { value: "O+", label: "O+" },
  { value: "O-", label: "O-" },
];

export const licenseTypeOptions = [
  { value: "Light Motor Vehicle", label: "Light Motor Vehicle" },
  { value: "Heavy Vehicle", label: "Heavy Vehicle" },
  { value: "Heavy Passenger Vehicle", label: "Heavy Passenger Vehicle" },
  { value: "Heavy Goods Vehicle", label: "Heavy Goods Vehicle" },
];

export const MOBILE_NUMBER_REGEX = /^[6-9]\d{9}$/;
export const AADHAR_NUMBER_REGEX = /^\d{12}$/;
export const PAN_NUMBER_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const MIN_DRIVER_AGE = 18;

export function calculateAge(dateOfBirthIso: string): number {
  const dob = new Date(dateOfBirthIso);
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) age -= 1;
  return age;
}

export interface DriverFormValues {
  driverName: string;
  mobileNumber: string;
  dateOfBirth: string;
  bloodGroup: string;
  experienceYears: string;
  address: string;
  licenseType: string;
  licenseNumber: string;
  licenseIssuedDate: string;
  licenseExpiryDate: string;
  emergencyContactName: string;
  emergencyContactNumber: string;
  aadharNumber: string;
  panNumber: string;
}

export type DriverFormErrors = Partial<Record<keyof DriverFormValues, string>>;

export const emptyDriverForm: DriverFormValues = {
  driverName: "",
  mobileNumber: "",
  dateOfBirth: "",
  bloodGroup: "",
  experienceYears: "",
  address: "",
  licenseType: "",
  licenseNumber: "",
  licenseIssuedDate: "",
  licenseExpiryDate: "",
  emergencyContactName: "",
  emergencyContactNumber: "",
  aadharNumber: "",
  panNumber: "",
};

/** Shared by the Driver Master screen and the "Add New Driver" popup so both enforce the same rules. */
export function validateDriverForm(values: DriverFormValues): DriverFormErrors {
  const errors: DriverFormErrors = {};

  const trimmedName = values.driverName.trim();
  if (!trimmedName) errors.driverName = "Driver Name is required.";
  else if (trimmedName.length < 3) errors.driverName = "Driver Name must be at least 3 characters.";

  if (!values.mobileNumber) errors.mobileNumber = "Mobile Number is required.";
  else if (!MOBILE_NUMBER_REGEX.test(values.mobileNumber))
    errors.mobileNumber = "Enter a valid 10-digit mobile number.";

  // Only the name and mobile number are required (as in the API); every other detail is optional and is only checked when filled in.
  if (values.dateOfBirth && calculateAge(values.dateOfBirth) < MIN_DRIVER_AGE)
    errors.dateOfBirth = `Driver must be at least ${MIN_DRIVER_AGE} years old.`;

  if (values.experienceYears && (Number(values.experienceYears) < 0 || Number(values.experienceYears) > 50))
    errors.experienceYears = "Enter a valid number of years (0-50).";

  if (values.licenseIssuedDate && new Date(values.licenseIssuedDate) > new Date())
    errors.licenseIssuedDate = "License Issued Date cannot be in the future.";

  if (values.licenseExpiryDate && values.licenseIssuedDate && new Date(values.licenseExpiryDate) <= new Date(values.licenseIssuedDate))
    errors.licenseExpiryDate = "License Expiry Date must be after the Issued Date.";

  if (values.emergencyContactNumber && !MOBILE_NUMBER_REGEX.test(values.emergencyContactNumber))
    errors.emergencyContactNumber = "Enter a valid 10-digit mobile number.";

  if (values.aadharNumber && !AADHAR_NUMBER_REGEX.test(values.aadharNumber))
    errors.aadharNumber = "Enter a valid 12-digit Aadhar number.";

  if (values.panNumber && !PAN_NUMBER_REGEX.test(values.panNumber))
    errors.panNumber = "Enter a valid PAN number (e.g. ABCDE1234F).";

  return errors;
}

/** Maps the form values onto the AddDriver/UpdateDriver request body. */
export function buildDriverDetailsPayload(values: DriverFormValues): AddDriverPayload {
  // An empty detail is sent empty, so clearing it on Edit Driver removes the saved value: text as "", dates and numbers as null.
  const text = (value: string) => value.trim();
  const date = (value: string) => (value ? new Date(value).toISOString() : null);
  return {
    driverName: values.driverName.trim(),
    mobileNumber: values.mobileNumber,
    licenseNumber: text(values.licenseNumber),
    licenseExpiryDate: date(values.licenseExpiryDate),
    dateOfBirth: date(values.dateOfBirth),
    address: text(values.address),
    licenseType: text(values.licenseType),
    licenseIssuedDate: date(values.licenseIssuedDate),
    emergencyContactName: text(values.emergencyContactName),
    emergencyContactNumber: text(values.emergencyContactNumber),
    bloodGroup: text(values.bloodGroup),
    experienceYears: values.experienceYears ? Number(values.experienceYears) : null,
    aadharNumber: text(values.aadharNumber),
    panNumber: text(values.panNumber),
    actionPerformedBy: Number(localStorage.getItem("userId")) || 0,
  };
}
