import { useEffect, useState, type FormEvent } from "react";
import { addDriverSafely, DriverProblem, lookUpDriverWith } from "../addDriverSafely";
import DatePickerInput from "../../../../../shared/components/dropdown/DatePickerInput";
import { createPortal } from "react-dom";
import { UserPlusIcon, XIcon } from "../../../../../shared/components/icon";
import SearchableSelect from "../../../../../shared/components/dropdown/SearchableSelect";
import {
  useAddDriverMutation,
  useLazyGetDriverByMobileQuery,
  type Driver,
} from "../../../../../core/store/driversApi";
import {
  bloodGroupOptions,
  buildDriverDetailsPayload,
  emptyDriverForm,
  licenseTypeOptions,
  validateDriverForm,
  type DriverFormErrors,
  type DriverFormValues,
} from "./driverNew.data";
import "../../../../../shared/components/dialog/ConfirmDialog.scss";
import "./NewDriverModal.scss";
import { getErrorMessage } from "../../../../../core/api/getErrorMessage";

interface NewDriverModalProps {
  open: boolean;
  /** Pre-fills the driver name, e.g. the text typed into the driver dropdown. */
  initialName?: string;
  /** Pre-fills the mobile number, e.g. the digits typed into the contact-number dropdown. */
  initialMobile?: string;
  onClose: () => void;
  /** Called with the newly created driver so the calling screen can fill its fields. */
  onCreated: (driver: Driver) => void;
}

const NewDriverModal = ({
  open,
  initialName = "",
  initialMobile = "",
  onClose,
  onCreated,
}: NewDriverModalProps) => {
  const [addDriver] = useAddDriverMutation();
  const [fetchDriverByMobile] = useLazyGetDriverByMobileQuery();

  const [form, setForm] = useState<DriverFormValues>(emptyDriverForm);
  const [errors, setErrors] = useState<DriverFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setForm({
      ...emptyDriverForm,
      driverName: initialName,
      mobileNumber: initialMobile.replace(/\D/g, "").slice(0, 10),
    });
    setErrors({});
    setSubmitError(null);
  }, [open, initialName, initialMobile]);

  useEffect(() => {
    if (!open) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [open, onClose]);

  if (!open) return null;

  const setField = <K extends keyof DriverFormValues>(key: K, value: DriverFormValues[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    const nextErrors = validateDriverForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      // Adds the driver and reads it back (AddDriver returns no id); a number that already belongs to a driver is reused,
      // or reported when that driver is not active, instead of failing with "Driver not found.".
      const created = await addDriverSafely({
        payload: buildDriverDetailsPayload(form),
        add: (payload) => addDriver(payload).unwrap(),
        lookUp: lookUpDriverWith(fetchDriverByMobile),
      });
      onCreated(created);
    } catch (err) {
      setSubmitError(err instanceof DriverProblem ? err.message : getErrorMessage(err, "Failed to save driver."));
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div className="confirm-dialog__backdrop" onClick={onClose}>
      <div
        className="confirm-dialog new-driver-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-driver-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="confirm-dialog__icon new-driver-modal__icon">
          <UserPlusIcon aria-hidden />
        </div>
        <h2 id="new-driver-modal-title" className="confirm-dialog__title">
          New Driver
        </h2>

        <form onSubmit={handleSubmit}>
          <div className="new-driver-modal__scroll">
            <h3 className="new-driver-modal__section-title">1. Personal Details</h3>
            <div className="new-driver-modal__grid">
              <div className="new-driver-modal__field">
                <label htmlFor="new-driver-name">
                  Driver Name <span className="new-driver-modal__required">*</span>
                </label>
                <input
                  id="new-driver-name"
                  type="text"
                  className="form-field__control"
                  placeholder="Enter Driver Name"
                  value={form.driverName}
                  onChange={(event) => setField("driverName", event.target.value)}
                />
                {errors.driverName && <p className="new-driver-modal__error">{errors.driverName}</p>}
              </div>

              <div className="new-driver-modal__field">
                <label htmlFor="new-driver-mobile">
                  Mobile Number <span className="new-driver-modal__required">*</span>
                </label>
                <input
                  id="new-driver-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  className="form-field__control"
                  placeholder="10-digit mobile number"
                  value={form.mobileNumber}
                  onChange={(event) =>
                    setField("mobileNumber", event.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                />
                {errors.mobileNumber && <p className="new-driver-modal__error">{errors.mobileNumber}</p>}
              </div>

              <div className="new-driver-modal__field">
                <label htmlFor="new-driver-dob">
                  Date of Birth
                </label>
                <DatePickerInput
                  id="new-driver-dob"
                  value={form.dateOfBirth}
                  onChange={(value) => setField("dateOfBirth", value)}
                  clearable
                />
                {errors.dateOfBirth && <p className="new-driver-modal__error">{errors.dateOfBirth}</p>}
              </div>

              <div className="new-driver-modal__field">
                <span className="new-driver-modal__label">
                  Blood Group
                </span>
                <SearchableSelect
                  options={bloodGroupOptions}
                  value={form.bloodGroup}
                  onChange={(value) => setField("bloodGroup", value)}
                  placeholder="Select Blood Group"
                  ariaLabel="Blood Group"
                />
                {errors.bloodGroup && <p className="new-driver-modal__error">{errors.bloodGroup}</p>}
              </div>

              <div className="new-driver-modal__field">
                <label htmlFor="new-driver-experience">
                  Experience (Years)
                </label>
                <input
                  id="new-driver-experience"
                  type="number"
                  min="0"
                  max="50"
                  className="form-field__control"
                  placeholder="Enter years of experience"
                  value={form.experienceYears}
                  onChange={(event) => setField("experienceYears", event.target.value)}
                />
                {errors.experienceYears && (
                  <p className="new-driver-modal__error">{errors.experienceYears}</p>
                )}
              </div>

              <div className="new-driver-modal__field new-driver-modal__field--full">
                <label htmlFor="new-driver-address">
                  Address
                </label>
                <textarea
                  id="new-driver-address"
                  className="form-field__control new-driver-modal__textarea"
                  placeholder="Enter full address"
                  value={form.address}
                  onChange={(event) => setField("address", event.target.value)}
                />
                {errors.address && <p className="new-driver-modal__error">{errors.address}</p>}
              </div>
            </div>

            <h3 className="new-driver-modal__section-title">2. License Details</h3>
            <div className="new-driver-modal__grid">
              <div className="new-driver-modal__field">
                <span className="new-driver-modal__label">
                  License Type
                </span>
                <SearchableSelect
                  options={licenseTypeOptions}
                  value={form.licenseType}
                  onChange={(value) => setField("licenseType", value)}
                  placeholder="Select License Type"
                  ariaLabel="License Type"
                />
                {errors.licenseType && <p className="new-driver-modal__error">{errors.licenseType}</p>}
              </div>

              <div className="new-driver-modal__field">
                <label htmlFor="new-driver-license-number">
                  License Number
                </label>
                <input
                  id="new-driver-license-number"
                  type="text"
                  className="form-field__control"
                  placeholder="Enter License Number"
                  value={form.licenseNumber}
                  onChange={(event) => setField("licenseNumber", event.target.value)}
                />
                {errors.licenseNumber && <p className="new-driver-modal__error">{errors.licenseNumber}</p>}
              </div>

              <div className="new-driver-modal__field">
                <label htmlFor="new-driver-license-issued">
                  License Issued Date
                </label>
                <DatePickerInput
                  id="new-driver-license-issued"
                  value={form.licenseIssuedDate}
                  onChange={(value) => setField("licenseIssuedDate", value)}
                  clearable
                />
                {errors.licenseIssuedDate && (
                  <p className="new-driver-modal__error">{errors.licenseIssuedDate}</p>
                )}
              </div>

              <div className="new-driver-modal__field">
                <label htmlFor="new-driver-license-expiry">
                  License Expiry Date
                </label>
                <DatePickerInput
                  id="new-driver-license-expiry"
                  value={form.licenseExpiryDate}
                  onChange={(value) => setField("licenseExpiryDate", value)}
                  clearable
                />
                {errors.licenseExpiryDate && (
                  <p className="new-driver-modal__error">{errors.licenseExpiryDate}</p>
                )}
              </div>
            </div>

            <h3 className="new-driver-modal__section-title">3. Emergency Contact</h3>
            <div className="new-driver-modal__grid">
              <div className="new-driver-modal__field">
                <label htmlFor="new-driver-emergency-name">
                  Emergency Contact Name
                </label>
                <input
                  id="new-driver-emergency-name"
                  type="text"
                  className="form-field__control"
                  placeholder="Enter Emergency Contact Name"
                  value={form.emergencyContactName}
                  onChange={(event) => setField("emergencyContactName", event.target.value)}
                />
                {errors.emergencyContactName && (
                  <p className="new-driver-modal__error">{errors.emergencyContactName}</p>
                )}
              </div>

              <div className="new-driver-modal__field">
                <label htmlFor="new-driver-emergency-number">
                  Emergency Contact Number
                </label>
                <input
                  id="new-driver-emergency-number"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  className="form-field__control"
                  placeholder="10-digit mobile number"
                  value={form.emergencyContactNumber}
                  onChange={(event) =>
                    setField("emergencyContactNumber", event.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                />
                {errors.emergencyContactNumber && (
                  <p className="new-driver-modal__error">{errors.emergencyContactNumber}</p>
                )}
              </div>
            </div>

            <h3 className="new-driver-modal__section-title">4. Identity Documents</h3>
            <div className="new-driver-modal__grid">
              <div className="new-driver-modal__field">
                <label htmlFor="new-driver-aadhar">
                  Aadhar Number
                </label>
                <input
                  id="new-driver-aadhar"
                  type="text"
                  inputMode="numeric"
                  maxLength={12}
                  className="form-field__control"
                  placeholder="12-digit Aadhar number"
                  value={form.aadharNumber}
                  onChange={(event) =>
                    setField("aadharNumber", event.target.value.replace(/\D/g, "").slice(0, 12))
                  }
                />
                {errors.aadharNumber && <p className="new-driver-modal__error">{errors.aadharNumber}</p>}
              </div>

              <div className="new-driver-modal__field">
                <label htmlFor="new-driver-pan">
                  PAN Number
                </label>
                <input
                  id="new-driver-pan"
                  type="text"
                  maxLength={10}
                  className="form-field__control"
                  placeholder="ABCDE1234F"
                  value={form.panNumber}
                  onChange={(event) => setField("panNumber", event.target.value.toUpperCase().slice(0, 10))}
                />
                {errors.panNumber && <p className="new-driver-modal__error">{errors.panNumber}</p>}
              </div>
            </div>
          </div>

          {submitError && (
            <p className="new-driver-modal__error" role="alert">
              {submitError}
            </p>
          )}

          <div className="confirm-dialog__actions">
            <button type="button" className="confirm-dialog__cancel" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button
              type="submit"
              className="confirm-dialog__confirm new-driver-modal__confirm"
              disabled={submitting}
            >
              {submitting ? "Saving…" : "Save Driver"}
            </button>
          </div>
        </form>

        <button type="button" className="new-driver-modal__close" onClick={onClose} aria-label="Close">
          <XIcon aria-hidden />
        </button>
      </div>
    </div>,
    document.body,
  );
};

export default NewDriverModal;
