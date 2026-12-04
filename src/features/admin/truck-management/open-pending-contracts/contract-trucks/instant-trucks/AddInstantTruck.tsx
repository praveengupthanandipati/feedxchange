import { useEffect, useMemo, useState } from "react";
import TimePickerInput from "../../../../../../shared/components/dropdown/TimePickerInput";
import { currentTimeValue, isPastDateTime, todayDateValue } from "../contractDispatch.options";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeftIcon, CircleCheckBigIcon, FileTextIcon, SaveIcon, XIcon } from "../../../../../../shared/components/icon";
import SearchableSelect from "../../../../../../shared/components/dropdown/SearchableSelect";
import DatePickerInput from "../../../../../../shared/components/dropdown/DatePickerInput";
import InfoPanel from "../InfoPanel";
import ContractSummaryPanel from "../../../contract-trucks/ContractSummaryPanel";
import PendingContractSelector from "../../../contract-trucks/PendingContractSelector";
import DriverSelectFields from "../../../contract-trucks/DriverSelectFields";
import AddressSelectField from "../../../contract-trucks/AddressSelectField";
import DeliveryLocationsEditor, {
  emptyDeliveryStops,
  toDeliveryPoints,
  validateDeliveryStops,
  type DeliveryStopsState,
} from "../../../contract-trucks/DeliveryLocationsEditor";
import { useSelectedContract } from "../../../../../../core/context/SelectedContractContext";
import {
  useGetContractByContractNumberQuery,
  useGetTruckAssignmentTypesQuery,
} from "../../../../../../core/store/contractsApi";
import { useGetTransporterProfileSummaryQuery } from "../../../../../../core/store/transportersApi";
import { useRouteTransporters } from "../../../../usermanagement/transporters/useRouteTransporters";
import TransporterRouteHint from "../../../../usermanagement/transporters/TransporterRouteHint";
import { useAddTruckDetailsMutation, useGetAllActiveTruckDetailsQuery } from "../../../../../../core/store/trucksApi";
import { useAddDriverMutation, useGetAllActiveDriversQuery, useLazyGetDriverByMobileQuery } from "../../../../../../core/store/driversApi";
import { describeBusyTruck, findBusyTruck, getApiErrorMessage, useAddContractTrucksMutation, useGetBusyTrucksQuery } from "../../../../../../core/store/contractTrucksApi";
import "../../../assign-transports/Assigntransports.scss";
import "../../../assign-transports/instant-truck-assignment/InstantTruckAssignment.scss";
import "../contractDispatch.shared.scss";
import { useNotifyPrompt } from "../../../../../../shared/notifications/useNotifyPrompt";
import LookupLoadError from "../../../../../../shared/components/feedback/LookupLoadError";
import { addDriverSafely, DriverProblem, lookUpDriverWith, sameMobileNumber } from "../../../../transporters/drivers/addDriverSafely";

type BillChangeOption = "direct" | "changeToBeDone";

interface FormState {
  billChangeOption: BillChangeOption;
  billChangeMessage: string;
  transporter: string;
  truck: string;
  driverName: string;
  driverPhone: string;
  loadingAddress: string;
  deliveryAddress: string;
  date: string;
  time: string;
  qty: string;
  freight: string;
  lrNumber: string;
  trackingUrl: string;
  /** Optional extra delivery locations (stop 2 onwards) and stop 1's quantity. */
  deliveryStops: DeliveryStopsState;
}

const initialFormState: FormState = {
  billChangeOption: "direct",
  billChangeMessage: "",
  transporter: "",
  truck: "",
  driverName: "",
  driverPhone: "",
  loadingAddress: "",
  deliveryAddress: "",
  date: "",
  time: "",
  qty: "",
  freight: "",
  lrNumber: "",
  trackingUrl: "",
  deliveryStops: emptyDeliveryStops(),
};

type FormErrors = Partial<Record<keyof FormState, string>>;

/** The schedule starts 15 minutes from now by default (both fields can still be changed). */
const DEFAULT_LEAD_MINUTES = 15;
const defaultScheduleMoment = () => new Date(Date.now() + DEFAULT_LEAD_MINUTES * 60 * 1000);

function getCurrentDateValue(): string {
  // Taken from the same moment as the time, so 23:50 + 15 min gives tomorrow's date.
  const at = defaultScheduleMoment();
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
}

function getCurrentTimeValue(): string {
  const at = defaultScheduleMoment();
  return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
}

const DEFAULT_DISPATCH_STATUS_ID = 1;
const REDIRECT_DELAY_MS = 1500;
const AddInstantTruckForm = ({ contractNumber }: { contractNumber: string }) => {
  const navigate = useNavigate();
  const { data: contract } = useGetContractByContractNumberQuery(contractNumber);
  const { data: assignmentTypes } = useGetTruckAssignmentTypesQuery();

  const truckAssignmentTypeId = useMemo(() => {
    const instantType = (assignmentTypes ?? []).find(
      (type) => !type.truckAssignmentTypeName.toLowerCase().includes("sched"),
    );
    return instantType?.truckAssignmentTypeId ?? assignmentTypes?.[0]?.truckAssignmentTypeId ?? 0;
  }, [assignmentTypes]);

  const sellerId = contract?.sellerId ?? 0;
  const buyerId = contract?.buyerId ?? 0;
  const contractId = contract?.id ?? 0;

  const [form, setForm] = useState<FormState>({
    ...initialFormState,
    date: getCurrentDateValue(),
    time: getCurrentTimeValue(),
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [saved, setSaved] = useState(false);
  // The delivery address's name, for stop 1 of the delivery locations.
  const [deliveryLabel, setDeliveryLabel] = useState("");

  const { data: transporters, isError: transportersFailed } = useGetTransporterProfileSummaryQuery();
  const { data: trucks, refetch: refetchTrucks, isError: trucksFailed } = useGetAllActiveTruckDetailsQuery();
  const [addTruckDetails, { isLoading: addingTruck }] = useAddTruckDetailsMutation();
  const { data: drivers, refetch: refetchDrivers, isError: driversFailed } = useGetAllActiveDriversQuery();
  const [addDriver, { isLoading: addingDriver }] = useAddDriverMutation();
  const [fetchDriverByMobile] = useLazyGetDriverByMobileQuery();

  const [addContractTrucks, { isLoading: saving }] = useAddContractTrucksMutation();
  const notify = useNotifyPrompt();

  // As on Schedule Dispatch: the route comes first, then only the transporters serving the loading state -> delivery state are offered.
  const route = useRouteTransporters({
    transporters,
    sellerId,
    buyerId,
    loadingAddressId: form.loadingAddress,
    deliveryAddressId: form.deliveryAddress,
  });
  const { eligibleIds, statesReady } = route;
  // a change of address can leave the picked transporter off the route: clear it
  useEffect(() => {
    if (!statesReady) return;
    setForm((prev) => (prev.transporter && !eligibleIds.has(prev.transporter) ? { ...prev, transporter: "" } : prev));
  }, [statesReady, eligibleIds]);
  // Every truck is listed; picking one that is still on an Assigned trip (until Loaded / Cancelled or its approx. travel time is over) shows a message and blocks saving.
  const { data: busyTrucks } = useGetBusyTrucksQuery(undefined, { refetchOnMountOrArgChange: true });
  const truckOptions = useMemo(
    () => (trucks ?? []).map((t) => ({ value: String(t.truckId), label: t.truckNumber })),
    [trucks],
  );
  const selectedBusyTruck = findBusyTruck(busyTrucks, form.truck);

  // Picking a truck brings its tracking URL from the truck master; it stays editable. A number typed in (not in the master) keeps what is entered.
  const handleTruckPick = (value: string) => {
    const picked = (trucks ?? []).find((t) => String(t.truckId) === value);
    setForm((prev) => ({ ...prev, truck: value, trackingUrl: picked ? (picked.trackingUrl ?? "") : prev.trackingUrl }));
  };

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };


  // Give the success note a moment, then go back to Manage Schedule.
  useEffect(() => {
    // Hold the redirect while the "notify" dialog is open; it would be torn down with this page.
    if (!saved || notify.busy) return;
    const timer = window.setTimeout(
      () =>
        navigate(
          `/admin/truck-management/open-pending-contracts/manage-schedule?contract=${encodeURIComponent(
            contractNumber,
          )}`,
        ),
      REDIRECT_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [saved, notify.busy, navigate, contractNumber]);


  const validate = (): FormErrors => {
    const nextErrors: FormErrors = {};

    if (!form.transporter) nextErrors.transporter = "Select a transporter.";
    if (!form.truck) nextErrors.truck = "Select a truck.";
    else if (selectedBusyTruck) nextErrors.truck = describeBusyTruck(selectedBusyTruck);
    // The driver is optional. A driver picked from the list fills both fields; a new one needs its name and number to be added.
    const driverName = form.driverName.trim();
    const driverPhone = form.driverPhone.trim();
    const knownDriver = (drivers ?? []).some(
      (driver) => String(driver.driverId) === driverName || (driverPhone && sameMobileNumber(driver.mobileNumber, driverPhone)),
    );
    if (driverPhone && !/^\d{7,15}$/.test(driverPhone)) {
      nextErrors.driverPhone = "Enter a valid phone number (digits only).";
    } else if (driverName && !driverPhone && !knownDriver) {
      nextErrors.driverPhone = "Enter the new driver's contact number, or clear the driver name.";
    } else if (driverPhone && !driverName && !knownDriver) {
      nextErrors.driverName = "Enter the new driver's name, or clear the contact number.";
    }

    if (!form.loadingAddress) nextErrors.loadingAddress = "Select a loading address.";
    if (!form.deliveryAddress) nextErrors.deliveryAddress = "Select a delivery address.";
    if (form.loadingAddress && form.deliveryAddress && form.loadingAddress === form.deliveryAddress) {
      nextErrors.deliveryAddress = "Delivery address must be different from loading address.";
    }

    if (!form.date) nextErrors.date = "Schedule date is required.";
    if (!form.time) nextErrors.time = "Schedule time is required.";
    else if (isPastDateTime(form.date, form.time)) nextErrors.time = "Date and time can't be in the past.";

    if (!form.lrNumber.trim()) nextErrors.lrNumber = "LR number is required.";

    if (!form.qty.trim()) {
      nextErrors.qty = "Truck quantity is required.";
    } else if (!/^\d+(\.\d+)?$/.test(form.qty.trim()) || Number(form.qty) <= 0) {
      nextErrors.qty = "Enter a valid quantity greater than 0.";
    }

    if (!form.freight.trim()) {
      nextErrors.freight = "Freight charges are required.";
    } else if (!/^\d+(\.\d+)?$/.test(form.freight.trim()) || Number(form.freight) <= 0) {
      nextErrors.freight = "Enter a valid freight amount greater than 0.";
    }

    if (form.trackingUrl.trim() && !/^https?:\/\/.+/i.test(form.trackingUrl.trim())) {
      nextErrors.trackingUrl = "Enter a valid URL starting with http:// or https://";
    }

    const stopsError = validateDeliveryStops(form.deliveryStops, form.deliveryAddress, form.loadingAddress, form.qty);
    if (stopsError) nextErrors.deliveryStops = stopsError;

    return nextErrors;
  };

  const handleReset = () => {
    setForm({ ...initialFormState, deliveryStops: emptyDeliveryStops(), date: getCurrentDateValue(), time: getCurrentTimeValue() });
    setDeliveryLabel("");
    setErrors({});
    setSubmitError("");
  };

  const normalizeTruckNumber = (value: string) => value.replace(/[^a-z0-9]/gi, "").toUpperCase();

  /**
   * The truck's id. A number typed in (not in the truck master) is first added to the master under the chosen transporter
   * with only its number; the transporter fills in the remaining truck details later from their login.
   */
  const resolveTruckId = async (currentUserId: number): Promise<number> => {
    if (truckOptions.some((option) => option.value === form.truck)) return Number(form.truck);
    const truckNumber = form.truck.trim().toUpperCase();
    const existing = (trucks ?? []).find((truck) => normalizeTruckNumber(truck.truckNumber) === normalizeTruckNumber(truckNumber));
    if (existing) return existing.truckId;

    // Only the number is sent: every other truck detail is optional and is filled in later from Edit Truck.
    await addTruckDetails({ truckNumber, actionPerformedBy: currentUserId }).unwrap();
    const refreshed = await refetchTrucks().unwrap();
    const created = refreshed.find((truck) => normalizeTruckNumber(truck.truckNumber) === normalizeTruckNumber(truckNumber));
    if (!created) throw new Error(`Truck ${truckNumber} was added but could not be found in the truck list.`);
    return created.truckId;
  };

  /**
   * The driver's id. A name typed in (not in the driver master) is added to the master with only the name and mobile number;
   * the rest can be filled in later from Edit Driver. A mobile number already in the master reuses that driver.
   */
  const resolveDriverId = async (currentUserId: number): Promise<number | null> => {
    const picked = (drivers ?? []).find((driver) => String(driver.driverId) === form.driverName);
    if (picked) return picked.driverId;

    const mobileNumber = form.driverPhone.trim();
    // no driver given: the truck is saved without one
    if (!form.driverName.trim() && !mobileNumber) return null;
    const sameMobile = (drivers ?? []).find((driver) => sameMobileNumber(driver.mobileNumber, mobileNumber));
    if (sameMobile) return sameMobile.driverId;

    // Not in the active list: added (or an existing driver with this number reused / reported) - see addDriverSafely.
    const driver = await addDriverSafely({
      payload: { driverName: form.driverName.trim(), mobileNumber, actionPerformedBy: currentUserId },
      add: (payload) => addDriver(payload).unwrap(),
      lookUp: lookUpDriverWith(fetchDriverByMobile),
    });
    refetchDrivers();
    return driver.driverId;
  };

  const handleSave = async () => {
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitError("");
    const currentUserId = Number(localStorage.getItem("userId")) || 0;
    const assignedOn = new Date(`${form.date}T${form.time}`).toISOString();

    let truckId: number;
    try {
      truckId = await resolveTruckId(currentUserId);
    } catch (error) {
      const data = error && typeof error === "object" ? (error as { data?: unknown }).data : undefined;
      setSubmitError(getApiErrorMessage(data) || "The new truck number could not be added. Please try again.");
      return;
    }

    let driverId: number | null;
    try {
      driverId = await resolveDriverId(currentUserId);
    } catch (error) {
      if (error instanceof DriverProblem) {
        setSubmitError(error.message);
        return;
      }
      const data = error && typeof error === "object" ? (error as { data?: unknown }).data : undefined;
      setSubmitError(getApiErrorMessage(data) || "The new driver could not be added. Please try again.");
      return;
    }

    try {
      const succeeded = await addContractTrucks({
        contractId,
        truckAssignmentTypeId,
        transporterProfileId: Number(form.transporter),
        truckId,
        driverId,
        assignedOn,
        lrNumber: form.lrNumber.trim(),
        trackingUrl: form.trackingUrl.trim() || undefined,
        quantityMT: Number(form.qty),
        freightPerMT: Number(form.freight),
        fromAddressId: Number(form.loadingAddress),
        toAddressId: Number(form.deliveryAddress),
        dispatchStatusId: DEFAULT_DISPATCH_STATUS_ID,
        createdBy: currentUserId,
        // Only when the truck goes to more than one location; otherwise the request is exactly as before.
        ...(toDeliveryPoints(form.deliveryStops, form.deliveryAddress) ? { deliveryPoints: toDeliveryPoints(form.deliveryStops, form.deliveryAddress) } : {}),
      }).unwrap();

      if (!succeeded) {
        setSubmitError("The server rejected this truck assignment. Please try again.");
        return;
      }

      setSaved(true);
      handleReset();
      // One dialog per truck added: the seller, the admins and the driver are told.
      notify.ask(succeeded.contractDispatchIds.map((id) => ({ eventCode: "TRUCK_ADDED", title: "Notify about the truck added", contractId, sourceEntityType: "ContractTruckDispatch", sourceEntityId: id })));
    } catch (error) {
      // A refusal sent with an error status carries its reason in the body.
      const data = error && typeof error === "object" ? (error as { data?: unknown }).data : undefined;
      setSubmitError(getApiErrorMessage(data) || "Failed to save the truck assignment. Please try again.");
    }
  };

  return (
    <div className="assign-truck-drawer__body instant-truck-form">
      {notify.element}
      {saved && (
        <div className="dispatch-form-success">
          <CircleCheckBigIcon aria-hidden />
          Truck assigned and shared with the seller for loading.
          <button type="button" onClick={() => setSaved(false)} aria-label="Dismiss">
            <XIcon aria-hidden />
          </button>
        </div>
      )}

      <div className="assign-truck-drawer__bill-box">
        <span className="assign-truck-drawer__label">Bill Change Option</span>
        <div className="assign-truck-drawer__radio-group">
          <label className="assign-truck-drawer__radio">
            <input
              type="radio"
              name="billChangeOption"
              checked={form.billChangeOption === "direct"}
              onChange={() => setField("billChangeOption", "direct")}
            />
            Direct Bill
          </label>
          <label className="assign-truck-drawer__radio">
            <input
              type="radio"
              name="billChangeOption"
              checked={form.billChangeOption === "changeToBeDone"}
              onChange={() => setField("billChangeOption", "changeToBeDone")}
            />
            Change to Be Done Bill
          </label>
        </div>

        {form.billChangeOption === "changeToBeDone" && (
          <div className="assign-truck-drawer__field">
            <label className="assign-truck-drawer__label" htmlFor="bill-change-message">
              Bill Change Message
            </label>
            <textarea
              id="bill-change-message"
              className="assign-truck-drawer__textarea"
              placeholder="Kindly contact feedXchange team or Buyer for Bill Change..."
              value={form.billChangeMessage}
              onChange={(event) => setField("billChangeMessage", event.target.value)}
            />
          </div>
        )}
      </div>

      <div className="assign-truck-drawer__grid">
        {/* The route comes first (as on Schedule Dispatch): the transporters offered are the ones serving the loading -> delivery states. */}
        <div className="assign-truck-drawer__field">
          <label className="assign-truck-drawer__label">
            Select Loading Address <span className="assign-truck-drawer__required">*</span>
          </label>
          <AddressSelectField
            profileId={sellerId}
            value={form.loadingAddress}
            onChange={(addressId) => setField("loadingAddress", addressId)}
            placeholder="Select Loading Address"
            ariaLabel="Select Loading Address"
            modalTitle="New Loading Address"
          />
          {errors.loadingAddress && <p className="assign-truck-drawer__error">{errors.loadingAddress}</p>}
        </div>

        <div className="assign-truck-drawer__field">
          <label className="assign-truck-drawer__label">
            Select Delivery Address <span className="assign-truck-drawer__required">*</span>
          </label>
          <AddressSelectField
            profileId={buyerId}
            value={form.deliveryAddress}
            onChange={(addressId, addressLabel) => {
              setField("deliveryAddress", addressId);
              setDeliveryLabel(addressLabel);
            }}
            placeholder="Select Delivery Address"
            ariaLabel="Select Delivery Address"
            modalTitle="New Delivery Address"
            defaultUnloading
          />
          {errors.deliveryAddress && (
            <p className="assign-truck-drawer__error">{errors.deliveryAddress}</p>
          )}
        </div>

        <div className="assign-truck-drawer__field">
          <label className="assign-truck-drawer__label">
            Select Transporter <span className="assign-truck-drawer__required">*</span>
          </label>
          <SearchableSelect
            options={route.options}
            disabled={!route.enabled}
            value={form.transporter}
            onChange={(value) => setField("transporter", value)}
            // one transporter here, not several as on Schedule Dispatch
            placeholder={route.placeholder.replace("Transporter(s)", "Transporter")}
            ariaLabel="Select Transporter"
          />
          {errors.transporter && <p className="assign-truck-drawer__error">{errors.transporter}</p>}
          {route.emptyMessage && <p className="assign-truck-drawer__notice">{route.emptyMessage}</p>}
        </div>

        {/* The picked transporter's serving states, across the full width so the address fields beside it keep their height. */}
        {form.transporter && (
          <div className="instant-truck-form__route-hint">
            <TransporterRouteHint
              selectedIds={[form.transporter]}
              transporters={transporters}
              sellerId={sellerId}
              buyerId={buyerId}
              loadingAddressId={form.loadingAddress}
              deliveryAddressId={form.deliveryAddress}
            />
          </div>
        )}

        <DeliveryLocationsEditor
          idPrefix="instant"
          buyerId={buyerId}
          primaryAddressId={form.deliveryAddress}
          loadingAddressId={form.loadingAddress}
          primaryLabel={form.deliveryAddress ? deliveryLabel || "Delivery address above" : "Select the delivery address above"}
          value={form.deliveryStops}
          onChange={(deliveryStops) => setField("deliveryStops", deliveryStops)}
          error={errors.deliveryStops}
        />

        <div className="assign-truck-drawer__field">
          <label className="assign-truck-drawer__label">
            Select Truck <span className="assign-truck-drawer__required">*</span>
          </label>
          {/* A truck number that is not in the master can be typed in; it is added on save. */}
          <SearchableSelect
            options={truckOptions}
            value={form.truck}
            onChange={handleTruckPick}
            placeholder="Select or type a truck number"
            ariaLabel="Select Truck"
            allowCustom
          />
          {(errors.truck || selectedBusyTruck) && (
            <p className="assign-truck-drawer__error">{errors.truck || (selectedBusyTruck && describeBusyTruck(selectedBusyTruck))}</p>
          )}
        </div>

        <DriverSelectFields
          value={{ driverId: form.driverName, driverPhone: form.driverPhone }}
          onChange={({ driverId, driverPhone }) =>
            setForm((prev) => ({ ...prev, driverName: driverId, driverPhone }))
          }
          nameError={errors.driverName}
          phoneError={errors.driverPhone}
          directEntry
          optional
        />

        <div className="assign-truck-drawer__field">
          <label className="assign-truck-drawer__label" htmlFor="schedule-date">
            Date <span className="assign-truck-drawer__required">*</span>
          </label>
          <DatePickerInput
            id="schedule-date"
            value={form.date}
            min={todayDateValue()}
            onChange={(value) => setField("date", value)}
            ariaLabel="Date"
          />
          {errors.date && <p className="assign-truck-drawer__error">{errors.date}</p>}
        </div>

        <div className="assign-truck-drawer__field">
          <label className="assign-truck-drawer__label">
            Time <span className="assign-truck-drawer__required">*</span>
          </label>
          {/* Type HH:MM, or pick from the small Hours / Minutes panel; starts at the current time. */}
          <TimePickerInput
            className="assign-truck-drawer__control"
            value={form.time}
            min={form.date === todayDateValue() ? currentTimeValue() : undefined}
            onChange={(value) => setField("time", value)}
            ariaLabel="Time"
          />
          {errors.time && <p className="assign-truck-drawer__error">{errors.time}</p>}
        </div>

        <div className="assign-truck-drawer__field">
          <label className="assign-truck-drawer__label" htmlFor="truck-qty">
            Truck Qty <span className="assign-truck-drawer__required">*</span>
          </label>
          <input
            id="truck-qty"
            type="text"
            inputMode="decimal"
            className="assign-truck-drawer__control"
            placeholder="Truck Qty (e.g. 20 MT)"
            value={form.qty}
            onChange={(event) => setField("qty", event.target.value)}
          />
          {errors.qty && <p className="assign-truck-drawer__error">{errors.qty}</p>}
        </div>

        <div className="assign-truck-drawer__field">
          <label className="assign-truck-drawer__label" htmlFor="freight-charges">
            Freight Charges <span className="assign-truck-drawer__required">*</span>
          </label>
          <input
            id="freight-charges"
            type="text"
            inputMode="decimal"
            className="assign-truck-drawer__control"
            placeholder="Freight Charges (e.g. ₹1800/MT)"
            value={form.freight}
            onChange={(event) => setField("freight", event.target.value)}
          />
          {errors.freight && <p className="assign-truck-drawer__error">{errors.freight}</p>}
        </div>

        <div className="assign-truck-drawer__field">
          <label className="assign-truck-drawer__label" htmlFor="lr-number">
            LR Number
          </label>
          <input
            id="lr-number"
            type="text"
            className="assign-truck-drawer__control"
            placeholder="Lorry Receipt Number"
            value={form.lrNumber}
            onChange={(event) => setField("lrNumber", event.target.value)}
          />
          {errors.lrNumber && <p className="assign-truck-drawer__error">{errors.lrNumber}</p>}
        </div>

        <div className="assign-truck-drawer__field">
          <label className="assign-truck-drawer__label" htmlFor="tracking-url">
            Truck Tracking URL
          </label>
          <input
            id="tracking-url"
            type="text"
            className="assign-truck-drawer__control"
            placeholder="Truck Tracking URL (e.g. https://maps.google.com)"
            value={form.trackingUrl}
            onChange={(event) => setField("trackingUrl", event.target.value)}
          />
          {errors.trackingUrl && <p className="assign-truck-drawer__error">{errors.trackingUrl}</p>}
        </div>
      </div>

      <p className="assign-truck-drawer__notice">
        Click on &quot;Save &amp; Send.&quot; The truck details will then be shared with the seller for loading.
      </p>
      <LookupLoadError failed={transportersFailed || trucksFailed || driversFailed} className="assign-truck-drawer__error" />
      {submitError && <p className="assign-truck-drawer__error">{submitError}</p>}

      <div className="assign-truck-drawer__footer">
        <button type="button" className="assign-truck-drawer__save" onClick={handleSave} disabled={saving || addingTruck || addingDriver}>
          <SaveIcon aria-hidden /> {saving || addingTruck || addingDriver ? "Saving…" : "Save & Send"}
        </button>
        <button type="button" className="assign-truck-drawer__cancel" onClick={handleReset} disabled={saving || addingTruck || addingDriver}>
          <XIcon aria-hidden /> Reset
        </button>
      </div>
    </div>
  );
};

const AddInstantTruck = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { selectedContract, setSelectedContract } = useSelectedContract();
  // Falls back to the contract picked earlier, so opening this screen from the menu
  // without one in the URL still shows data rather than an empty state.
  const contractNumber = searchParams.get("contract") ?? selectedContract ?? "";

  useEffect(() => {
    if (contractNumber) setSelectedContract(contractNumber);
  }, [contractNumber, setSelectedContract]);

  return (
    <div className="assign-transports-page">
      <div className="assign-transports-card">
        <div className="assign-transports-card__header">
          <h1>
            Add Instant Truck
            {contractNumber && (
              <span className="assign-transports-card__contract-no"> — Contract: {contractNumber}</span>
            )}
          </h1>
          <Link to="/admin/truck-management/open-pending-contracts" className="assign-transports-card__back">
            <ArrowLeftIcon aria-hidden /> Back to Open &amp; Pending Contracts
          </Link>
        </div>

        <PendingContractSelector
          withParties
          value={contractNumber}
          onChange={(value) =>
            // Merged, so a truck carried in by Reassign survives picking the contract.
            setSearchParams((prev) => {
              const next = new URLSearchParams(prev);
              next.set("contract", value);
              return next;
            })
          }
        />

        {contractNumber ? (
          <>
            <ContractSummaryPanel contractNumber={contractNumber} />
            <AddInstantTruckForm contractNumber={contractNumber} />
          </>
        ) : (
          <InfoPanel
            icon={FileTextIcon}
            title="No Contract Selected"
            description="Open a contract from the Open & Pending Contracts list and use Add Instant Truck there."
            action={{ label: "Go to Open & Pending Contracts", to: "/admin/truck-management/open-pending-contracts" }}
          />
        )}
      </div>
    </div>
  );
};

export default AddInstantTruck;
