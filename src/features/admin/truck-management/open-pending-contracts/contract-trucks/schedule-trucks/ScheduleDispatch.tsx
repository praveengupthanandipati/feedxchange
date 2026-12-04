import { useEffect, useState } from "react";
import TimePickerInput from "../../../../../../shared/components/dropdown/TimePickerInput";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeftIcon, CircleCheckBigIcon, FileTextIcon, SaveIcon, XIcon } from "../../../../../../shared/components/icon";
import DatePickerInput from "../../../../../../shared/components/dropdown/DatePickerInput";
import MultiSelect from "../../../../../../shared/components/dropdown/MultiSelect";
import InfoPanel from "../InfoPanel";
import ContractSummaryPanel from "../../../contract-trucks/ContractSummaryPanel";
import PendingContractSelector from "../../../contract-trucks/PendingContractSelector";
import AddressSelectField from "../../../contract-trucks/AddressSelectField";
import { useContractQuantitySummary } from "../../../contract-trucks/useContractQuantitySummary";
import { currentTimeValue, defaultDispatchDateTime, isPastDateTime, todayDateValue } from "../contractDispatch.options";
import { useSelectedContract } from "../../../../../../core/context/SelectedContractContext";
import {
  useGetContractByContractNumberQuery,
  useGetScheduleStatusesQuery,
} from "../../../../../../core/store/contractsApi";
import { useRouteTransporters } from "../../../../usermanagement/transporters/useRouteTransporters";
import { isSuperAdmin } from "../../../../../../core/auth/session";
import TransporterRouteHint from "../../../../usermanagement/transporters/TransporterRouteHint";
import { useGetTransporterProfileSummaryQuery } from "../../../../../../core/store/transportersApi";
import { useScheduleContractTrucksMutation } from "../../../../../../core/store/contractTrucksApi";
import { getErrorMessage } from "../../../../../../core/api/getErrorMessage";
import "../../../assign-transports/Assigntransports.scss";
import "../../../assign-transports/schedule-truck-assignment/ScheduleTruckAssignment.scss";
import "../contractDispatch.shared.scss";
import { useNotifyPrompt } from "../../../../../../shared/notifications/useNotifyPrompt";
import LookupLoadError from "../../../../../../shared/components/feedback/LookupLoadError";

type BillChangeOption = "direct" | "changeToBeDone";

const DEFAULT_BILL_MESSAGE =
  "Kindly contact feedXchange team or Buyer for Bill Change and release the vehicle with correct bill";

interface FormState {
  billChangeOption: BillChangeOption;
  billChangeMessage: string;
  transporters: string[];
  loadingAddress: string;
  deliveryAddress: string;
  date: string;
  time: string;
  qty: string;
  freight: string;
  remarks: string;
  autoApprove: boolean;
  billChangeRequired: boolean;
}

const initialFormState: FormState = {
  billChangeOption: "direct",
  billChangeMessage: DEFAULT_BILL_MESSAGE,
  transporters: [],
  loadingAddress: "",
  deliveryAddress: "",
  date: "",
  time: "",
  qty: "",
  freight: "",
  remarks: "",
  autoApprove: false,
  billChangeRequired: false,
};

type FormErrors = Partial<Record<keyof FormState, string>>;

const REDIRECT_DELAY_MS = 1500;

const ScheduleDispatchForm = ({ contractNumber }: { contractNumber: string }) => {
  const navigate = useNavigate();
  const { data: contract } = useGetContractByContractNumberQuery(contractNumber);
  const { data: scheduleStatuses } = useGetScheduleStatusesQuery();

  const sellerId = contract?.sellerId ?? 0;
  const buyerId = contract?.buyerId ?? 0;
  const contractId = contract?.id ?? 0;

  // The date and time start 15 minutes from now and can be changed.
  const [form, setForm] = useState<FormState>(() => ({ ...initialFormState, ...defaultDispatchDateTime() }));
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [saved, setSaved] = useState(false);

  const { data: transporters, isError: transportersFailed } = useGetTransporterProfileSummaryQuery();
  const [scheduleContractTrucks, { isLoading: saving }] = useScheduleContractTrucksMutation();
  const notify = useNotifyPrompt();

  // The route comes first: only the transporters serving the loading state -> delivery state are offered
  const route = useRouteTransporters({
    transporters,
    sellerId,
    buyerId,
    loadingAddressId: form.loadingAddress,
    deliveryAddressId: form.deliveryAddress,
  });
  const { eligibleIds, statesReady } = route;
  // a change of address can leave a picked transporter off the route: drop it
  useEffect(() => {
    if (!statesReady) return;
    setForm((prev) => {
      const kept = prev.transporters.filter((id) => eligibleIds.has(id));
      return kept.length === prev.transporters.length ? prev : { ...prev, transporters: kept, autoApprove: kept.length > 1 ? false : prev.autoApprove };
    });
  }, [statesReady, eligibleIds]);

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const autoApproveDisabled = form.transporters.length > 1;

  // What is left to schedule, counting accepted schedules and instant trucks.
  const quantity = useContractQuantitySummary(contractNumber);
  const { availableQty } = quantity;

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

    if (form.transporters.length === 0) nextErrors.transporters = "Select at least one transporter.";
    if (!form.loadingAddress) nextErrors.loadingAddress = "Select a loading address.";
    if (!form.deliveryAddress) nextErrors.deliveryAddress = "Select a delivery address.";
    if (form.loadingAddress && form.deliveryAddress && form.loadingAddress === form.deliveryAddress) {
      nextErrors.deliveryAddress = "Delivery address must be different from loading address.";
    }

    if (!form.date) nextErrors.date = "Schedule date is required.";
    if (!form.time) nextErrors.time = "Schedule time is required.";
    else if (isPastDateTime(form.date, form.time)) nextErrors.time = "Date and time can't be in the past.";

    if (!form.qty.trim()) {
      nextErrors.qty = "Truck quantity is required.";
    } else if (!/^\d+(\.\d+)?$/.test(form.qty.trim()) || Number(form.qty) <= 0) {
      nextErrors.qty = "Enter a valid quantity greater than 0.";
    } else if (!quantity.isLoading && Number(form.qty) > availableQty) {
      nextErrors.qty = availableQty
        ? `Only ${availableQty} MT of this contract is still to be scheduled.`
        : "This contract's full quantity is already scheduled or assigned.";
    }

    // Freight is optional: left empty it goes as 0 and the transporter states its own freight when answering.
    if (form.freight.trim() && (!/^\d+(\.\d+)?$/.test(form.freight.trim()) || Number(form.freight) < 0)) {
      nextErrors.freight = "Enter a valid freight amount (0 or more), or leave it empty.";
    }

    return nextErrors;
  };

  const handleReset = () => {
    setForm({ ...initialFormState, ...defaultDispatchDateTime() });
    setErrors({});
    setSubmitError("");
  };

  const handleSave = async () => {
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitError("");

    try {
      const currentUserId = Number(localStorage.getItem("userId")) || 0;
      const defaultStatus =
        scheduleStatuses?.find((s) => s.statusName.toLowerCase() === "planned") ?? scheduleStatuses?.[0];

      const created = await scheduleContractTrucks({
        transporters: form.transporters.map(Number),
        contractId,
        scheduleDateTime: new Date(`${form.date}T${form.time}`).toISOString(),
        quantityMT: Number(form.qty),
        remainingQuantityMT: Number(form.qty),
        fromAddressId: Number(form.loadingAddress),
        toAddressId: Number(form.deliveryAddress),
        scheduleStatusId: defaultStatus?.scheduleStatusId ?? 1,
        remarks: form.remarks.trim(),
        freightPerMT: form.freight.trim() ? Number(form.freight) : 0,
        createdBy: currentUserId,
        createdOn: new Date().toISOString(),
        autoApprove: form.autoApprove,
        billChangeRequired: form.billChangeRequired,
      }).unwrap();

      if (!created.succeeded) {
        setSubmitError("The server rejected this scheduled request. Please try again.");
        return;
      }

      setSaved(true);
      handleReset();
      // Tell the transporters it was sent to: the user picks recipients, channels and templates.
      notify.ask({ eventCode: "DISPATCH_SCHEDULED", title: "Notify the transporters about this truck request", contractId, sourceEntityType: "DispatchSchedule", sourceEntityId: created.dispatchScheduleId });
    } catch (error) {
      setSubmitError(getErrorMessage(error, "Failed to save the scheduled request. Please try again."));
    }
  };

  return (
    <div className="schedule-request-drawer__body schedule-dispatch-form">
      {notify.element}
      {saved && (
        <div className="dispatch-form-success">
          <CircleCheckBigIcon aria-hidden />
          Schedule request created and sent to the selected transporters.
          <button type="button" onClick={() => setSaved(false)} aria-label="Dismiss">
            <XIcon aria-hidden />
          </button>
        </div>
      )}

      <div className="schedule-request-drawer__bill-box">
        <span className="schedule-request-drawer__label">Bill Change Option</span>
        <div className="schedule-request-drawer__radio-group">
          <label className="schedule-request-drawer__radio">
            <input
              type="radio"
              name="scheduleBillChangeOption"
              checked={form.billChangeOption === "direct"}
              onChange={() => setField("billChangeOption", "direct")}
            />
            Direct Bill
          </label>
          <label className="schedule-request-drawer__radio">
            <input
              type="radio"
              name="scheduleBillChangeOption"
              checked={form.billChangeOption === "changeToBeDone"}
              onChange={() => setField("billChangeOption", "changeToBeDone")}
            />
            Change to Be Done Bill
          </label>
        </div>

        {form.billChangeOption === "changeToBeDone" && (
          <div className="schedule-request-drawer__field">
            <label className="schedule-request-drawer__label" htmlFor="schedule-bill-change-message">
              Bill Change Message
            </label>
            <textarea
              id="schedule-bill-change-message"
              className="schedule-request-drawer__textarea"
              value={form.billChangeMessage}
              onChange={(event) => setField("billChangeMessage", event.target.value)}
            />
            <span className="schedule-request-drawer__hint">
              This message will be displayed to the driver/transporter
            </span>
          </div>
        )}
      </div>

      <div className="schedule-request-drawer__grid">

        <div className="schedule-request-drawer__field">
          <label className="schedule-request-drawer__label">
            Select Loading Address <span className="schedule-request-drawer__required">*</span>
          </label>
          <AddressSelectField
            profileId={sellerId}
            value={form.loadingAddress}
            onChange={(addressId) => setField("loadingAddress", addressId)}
            placeholder="Select Loading Address"
            ariaLabel="Select Loading Address"
            modalTitle="New Loading Address"
          />
          {errors.loadingAddress && <p className="schedule-request-drawer__error">{errors.loadingAddress}</p>}
        </div>

        <div className="schedule-request-drawer__field">
          <label className="schedule-request-drawer__label">
            Select Delivery Address <span className="schedule-request-drawer__required">*</span>
          </label>
          <AddressSelectField
            profileId={buyerId}
            value={form.deliveryAddress}
            onChange={(addressId) => setField("deliveryAddress", addressId)}
            placeholder="Select Delivery Address"
            ariaLabel="Select Delivery Address"
            modalTitle="New Delivery Address"
            defaultUnloading
          />
          {errors.deliveryAddress && (
            <p className="schedule-request-drawer__error">{errors.deliveryAddress}</p>
          )}
        </div>

        <div className="schedule-request-drawer__field">
          <label className="schedule-request-drawer__label" htmlFor="schedule-date">
            Date <span className="schedule-request-drawer__required">*</span>
          </label>
          <DatePickerInput
            id="schedule-date"
            value={form.date}
            min={todayDateValue()}
            onChange={(value) => setField("date", value)}
            ariaLabel="Date"
          />
          {errors.date && <p className="schedule-request-drawer__error">{errors.date}</p>}
        </div>

        <div className="schedule-request-drawer__field schedule-request-drawer__field--full">
          <label className="schedule-request-drawer__label">
            Select Transporter <span className="schedule-request-drawer__required">*</span>
          </label>
          <MultiSelect
            options={route.options}
            disabled={!route.enabled}
            value={form.transporters}
            onChange={(value) =>
              setForm((prev) => ({
                ...prev,
                transporters: value,
                // Auto approve covers a single transporter only, so a second one
                // clears it rather than leaving a ticked box that cannot be unticked.
                autoApprove: value.length > 1 ? false : prev.autoApprove,
              }))
            }
            placeholder={route.placeholder}
            ariaLabel="Select Transporter"
          />
          {errors.transporters && <p className="schedule-request-drawer__error">{errors.transporters}</p>}
          {route.emptyMessage && <p className="schedule-request-drawer__hint">{route.emptyMessage}</p>}
          <TransporterRouteHint
            selectedIds={form.transporters}
            transporters={transporters}
            sellerId={sellerId}
            buyerId={buyerId}
            loadingAddressId={form.loadingAddress}
            deliveryAddressId={form.deliveryAddress}
          />
        </div>

        <div className="schedule-request-drawer__field">
          <label className="schedule-request-drawer__label">
            Time <span className="schedule-request-drawer__required">*</span>
          </label>
          {/* Type HH:MM, or pick from the small Hours / Minutes panel; starts at the current time. */}
          <TimePickerInput
            className="schedule-request-drawer__control"
            value={form.time}
            min={form.date === todayDateValue() ? currentTimeValue() : undefined}
            onChange={(value) => setField("time", value)}
            ariaLabel="Time"
          />
          {errors.time && <p className="schedule-request-drawer__error">{errors.time}</p>}
        </div>

        <div className="schedule-request-drawer__field">
          <label className="schedule-request-drawer__label" htmlFor="schedule-truck-qty">
            Truck Qty <span className="schedule-request-drawer__required">*</span>
          </label>
          <input
            id="schedule-truck-qty"
            type="text"
            inputMode="decimal"
            className="schedule-request-drawer__control"
            placeholder="Truck Qty (e.g. 20 MT)"
            value={form.qty}
            onChange={(event) => setField("qty", event.target.value)}
          />
          <p className="schedule-request-drawer__hint">
            {quantity.isLoading
              ? "Checking available quantity…"
              : `${availableQty} MT of ${quantity.totalQty} MT still to be scheduled.`}
          </p>
          {errors.qty && <p className="schedule-request-drawer__error">{errors.qty}</p>}
        </div>

        <div className="schedule-request-drawer__field">
          <label className="schedule-request-drawer__label" htmlFor="schedule-freight">
            Freight Charges
          </label>
          <input
            id="schedule-freight"
            type="text"
            inputMode="decimal"
            className="schedule-request-drawer__control"
            placeholder="Optional (e.g. ₹1800/MT) - empty means 0"
            value={form.freight}
            onChange={(event) => setField("freight", event.target.value)}
          />
          {errors.freight && <p className="schedule-request-drawer__error">{errors.freight}</p>}
          <p className="schedule-request-drawer__hint">Optional. If you leave it empty, the freight is sent as ₹0/MT.</p>
        </div>

        <div className="schedule-request-drawer__field schedule-request-drawer__field--full">
          <label className="schedule-request-drawer__label" htmlFor="schedule-remarks">
            Remarks
          </label>
          <textarea
            id="schedule-remarks"
            className="schedule-request-drawer__textarea"
            placeholder="Optional remarks"
            value={form.remarks}
            onChange={(event) => setField("remarks", event.target.value)}
          />
        </div>

        {/* Auto Approve is a Super Admin tool: nobody else is told a freight can be approved automatically */}
        {isSuperAdmin() && (
        <div className="schedule-request-drawer__field schedule-request-drawer__field--checkbox">
          <label className="schedule-request-drawer__checkbox">
            <input
              type="checkbox"
              checked={form.autoApprove}
              disabled={autoApproveDisabled}
              onChange={(event) => setField("autoApprove", event.target.checked)}
            />
            Auto Approve
          </label>
          {autoApproveDisabled && (
            <p className="schedule-request-drawer__hint">
              Auto approve is available only when a single transporter is selected.
            </p>
          )}
          {form.autoApprove && !autoApproveDisabled && (
            <p className="schedule-request-drawer__hint">
              The transporter must state its freight. If neither you nor feedXchange approves or revises it within 10 minutes, it is approved
              automatically, and everyone involved is notified.
            </p>
          )}
        </div>
        )}

        <div className="schedule-request-drawer__field schedule-request-drawer__field--checkbox">
          <label className="schedule-request-drawer__checkbox">
            <input
              type="checkbox"
              checked={form.billChangeRequired}
              onChange={(event) => setField("billChangeRequired", event.target.checked)}
            />
            Bill Change Required
          </label>
          <p className="schedule-request-drawer__hint">
            Tick this when the goods must be re-billed (for example a re-assigned truck). Transporters see it on their request.
          </p>
        </div>
      </div>
      <LookupLoadError failed={transportersFailed} className="schedule-request-drawer__error" />
      {submitError && <p className="schedule-request-drawer__error">{submitError}</p>}

      <div className="schedule-request-drawer__footer">
        <button type="button" className="schedule-request-drawer__save" onClick={handleSave} disabled={saving}>
          <SaveIcon aria-hidden /> {saving ? "Saving…" : "Save & Send"}
        </button>
        <button type="button" className="schedule-request-drawer__cancel" onClick={handleReset} disabled={saving}>
          <XIcon aria-hidden /> Reset
        </button>
      </div>
    </div>
  );
};

const ScheduleDispatch = () => {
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
            Schedule Dispatch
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
          onChange={(value) => setSearchParams({ contract: value })}
        />

        {contractNumber ? (
          <>
            <ContractSummaryPanel contractNumber={contractNumber} />
            <ScheduleDispatchForm contractNumber={contractNumber} />
          </>
        ) : (
          <InfoPanel
            icon={FileTextIcon}
            title="No Contract Selected"
            description="Open a contract from the Open & Pending Contracts list and use Schedule Dispatch there."
            action={{ label: "Go to Open & Pending Contracts", to: "/admin/truck-management/open-pending-contracts" }}
          />
        )}
      </div>
    </div>
  );
};

export default ScheduleDispatch;
