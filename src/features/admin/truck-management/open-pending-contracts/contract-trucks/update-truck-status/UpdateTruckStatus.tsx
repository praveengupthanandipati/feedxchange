import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeftIcon, DownloadIcon, FileTextIcon, PenIcon, SaveIcon, TruckIcon, UploadIcon } from "../../../../../../shared/components/icon";
import InfoPanel from "../InfoPanel";
import SearchableSelect from "../../../../../../shared/components/dropdown/SearchableSelect";
import ContractSummaryPanel from "../../../contract-trucks/ContractSummaryPanel";
import PendingContractSelector from "../../../contract-trucks/PendingContractSelector";
import EditContractTruckModal from "../../../contract-trucks/EditContractTruckModal";
import {
  useContractTruckDetails,
  type ContractTruckDetail,
} from "../../../contract-trucks/useContractTruckDetails";
import {
  downloadTruckInvoice,
  downloadUnloadingSlip,
  getApiErrorMessage,
  useGetContractTruckDispatchStatusesQuery,
  useGetDeliveryPointsByContractQuery,
  useGetTruckInvoicesByContractQuery,
  useGetTruckStatusInfoByContractQuery,
  useMarkTruckUnloadedMutation,
  useUpdateContractTruckStatusMutation,
  useUploadTruckInvoiceMutation,
  type DeliveryPoint,
  type TruckInvoice,
  type TruckStatusInfo,
} from "../../../../../../core/store/contractTrucksApi";
import "../../../contract-trucks/DeliveryLocationsEditor.scss";
import { useGetContractByContractNumberQuery } from "../../../../../../core/store/contractsApi";
import { useSelectedContract } from "../../../../../../core/context/SelectedContractContext";
import { usePermission } from "../../../../../../core/auth/AuthContext";
import "../../../assign-transports/Assigntransports.scss";
import "./UpdateTruckStatus.scss";

const MAX_INVOICE_FILE_SIZE_MB = 5;
const ALLOWED_INVOICE_FILE_TYPES = ["image/jpeg", "image/jpg", "image/png", "application/pdf"];

// GetContractTruckDispatchStatuses still returns every status (Loading, InTransit,
// Delivered too). Until the backend narrows it, only these two can be set from here;
// a truck starts out Assigned and that stays its default.
const SELECTABLE_STATUS_NAMES = ["loaded", "cancelled"];
// A Loaded truck can only move on to Unloaded (by the seller, buyer, its transporter or an admin), with the unloading details.
const UNLOADED = "unloaded";

const todayInput = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** "10-12-2026 14:05" in the user's local time, from a UTC timestamp. */
const formatStamp = (utc: string | null | undefined): string => {
  if (!utc) return "";
  const d = new Date(/(z|[+-]\d\d:?\d\d)$/i.test(utc) ? utc : `${utc}Z`);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** "2026-12-10" (or a date-time) -> "10-12-2026". */
const formatDay = (value: string | null | undefined): string => {
  const m = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
};

function statusModifier(status: string): string {
  const normalized = status.trim().toLowerCase();
  if (normalized.includes("cancel")) return "cancelled";
  if (normalized.includes("unload")) return "unloaded";
  if (normalized.includes("deliver")) return "delivered";
  if (normalized.includes("transit")) return "transit";
  if (normalized.includes("load")) return "loaded";
  return "assigned";
}

interface UpdateTruckStatusRowProps {
  /** The contract the trucks belong to (the seller invoice is opened for it). */
  contractNumber: string;
  truck: ContractTruckDetail;
  statusOptions: { value: string; label: string }[];
  sellerId: number;
  buyerId: number;
  /** The invoice already stored for this truck, if any. */
  invoice?: TruckInvoice;
  /** The truck's delivery stops when it goes to more than one location (empty otherwise). */
  deliveryPoints?: DeliveryPoint[];
  /** Who set the current status and when, and the unloading details once Unloaded. */
  statusInfo?: TruckStatusInfo;
  /** Holds UPDATE_TRUCK_STATUS.manage: may load / cancel trucks and edit them. Without it only Unloaded can be set here. */
  canManage: boolean;
}

const stopName = (point: DeliveryPoint) => [point.officeName, point.city].filter(Boolean).join(", ") || `Address #${point.addressId}`;

const UpdateTruckStatusRow = ({ contractNumber, truck, statusOptions, sellerId, buyerId, invoice, deliveryPoints = [], statusInfo, canManage }: UpdateTruckStatusRowProps) => {
  const [selectedStatusId, setSelectedStatusId] = useState(String(truck.dispatchStatusId));
  /**
   * Loaded is not saved by hand here: picking it shows "Upload Invoice" (attach the invoice copy) and turns Update
   * into "Create Invoice", which opens Create Seller Invoice for this truck; saving that invoice marks it Loaded.
   * Any other status is picked and saved here as before.
   */
  const canEnterSellerInvoice = usePermission("seller-invoice.view", "ADD_SELLER_INVOICE");
  const handleStatusPick = (value: string) => {
    setError("");
    setSelectedStatusId(value);
  };
  const [updateContractTruckStatus, { isLoading: saving }] = useUpdateContractTruckStatusMutation();
  const navigate = useNavigate();
  const [uploadTruckInvoice, { isLoading: uploading }] = useUploadTruckInvoiceMutation();
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [invoiceFileName, setInvoiceFileName] = useState("");
  const [invoiceError, setInvoiceError] = useState("");
  const [editing, setEditing] = useState(false);
  const invoiceInputRef = useRef<HTMLInputElement | null>(null);

  const [markTruckUnloaded, { isLoading: unloading }] = useMarkTruckUnloadedMutation();
  // Unloading details (Unloading Date and Qty are mandatory; Remarks and the weighment slip optional).
  const [unloadingDate, setUnloadingDate] = useState(todayInput());
  const [unloadedQty, setUnloadedQty] = useState("");
  const [unloadRemarks, setUnloadRemarks] = useState("");
  const [weighmentSlip, setWeighmentSlip] = useState<File | null>(null);
  const [slipDownloading, setSlipDownloading] = useState(false);
  const slipInputRef = useRef<HTMLInputElement | null>(null);

  const hasChanged = selectedStatusId !== String(truck.dispatchStatusId);
  const currentStatus = truck.status.trim().toLowerCase();
  const isLoaded = currentStatus === "loaded";
  const isUnloaded = currentStatus === UNLOADED;
  const isCancelled = currentStatus === "cancelled";
  const isAssigned = currentStatus === "assigned";
  // The current status stays in the list so the dropdown can show it; the rest are what this truck may move to:
  // an Assigned truck to Loaded / Cancelled (UPDATE_TRUCK_STATUS.manage), a Loaded one to Unloaded (seller, buyer, transporter, admin).
  const rowStatusOptions = statusOptions.filter((option) => {
    if (option.value === String(truck.dispatchStatusId)) return true;
    const label = option.label.trim().toLowerCase();
    if (isAssigned) return canManage && SELECTABLE_STATUS_NAMES.includes(label);
    if (isLoaded) return label === UNLOADED;
    return false;
  });

  const selectedStatusLabel = statusOptions.find((option) => option.value === selectedStatusId)?.label ?? "";
  // Exact matches: "Loading" is not "Loaded".
  const selectedStatus = selectedStatusLabel.trim().toLowerCase();
  const selectedIsCancelled = selectedStatus === "cancelled";
  const selectedIsLoaded = selectedStatus === "loaded";
  const selectedIsUnloaded = selectedStatus === UNLOADED && isLoaded;
  // No dropdown when there is nothing to move to (Unloaded / Cancelled are final; an Assigned truck without manage access).
  const isFinalStatus = rowStatusOptions.length <= 1;
  // The invoice copy (scan / PDF) is attached while Loaded is picked, or later on a Loaded truck that has none yet.
  const showUploadInvoice =
    canManage && !invoice && !invoiceFileName && !isCancelled && !selectedIsUnloaded && ((selectedIsLoaded && hasChanged) || isLoaded);
  // Dispatch details stay editable only while the truck is, and stays, merely assigned.
  const showEditDetails = canManage && isAssigned && !selectedIsLoaded && !selectedIsCancelled;

  const handleSlipChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    setError("");
    if (!file) return;
    if (!ALLOWED_INVOICE_FILE_TYPES.includes(file.type)) {
      setError("Unsupported weighment slip format. Upload a JPG, PNG or PDF.");
      return;
    }
    if (file.size > MAX_INVOICE_FILE_SIZE_MB * 1024 * 1024) {
      setError(`The weighment slip must be ${MAX_INVOICE_FILE_SIZE_MB} MB or smaller.`);
      return;
    }
    setWeighmentSlip(file);
  };

  const handleUnload = async () => {
    if (!unloadingDate) {
      setError("Unloading Date is required.");
      return;
    }
    if (unloadingDate > todayInput()) {
      setError("Unloading Date cannot be in the future.");
      return;
    }
    const qty = Number(unloadedQty);
    if (unloadedQty.trim() === "" || !Number.isFinite(qty)) {
      setError("Unloading Qty is required.");
      return;
    }
    if (qty <= 0) {
      setError("Unloading Qty must be greater than 0.");
      return;
    }
    if (!/^\d+(\.\d{1,3})?$/.test(unloadedQty.trim())) {
      setError("Unloading Qty can have at most 3 decimal places.");
      return;
    }
    try {
      await markTruckUnloaded({
        contractDispatchId: truck.contractTruckId,
        unloadingDate,
        unloadedQuantityMT: qty,
        remarks: unloadRemarks,
        weighmentSlip,
      }).unwrap();
      setSaved(true);
      setWeighmentSlip(null);
    } catch (unloadError) {
      setError(getApiErrorMessage((unloadError as { data?: unknown })?.data) || "Failed to mark the truck Unloaded. Please try again.");
    }
  };

  const handleSlipDownload = async () => {
    setError("");
    setSlipDownloading(true);
    try {
      await downloadUnloadingSlip(truck.contractTruckId, statusInfo?.weighmentSlipFileName ?? "");
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Failed to download the weighment slip.");
    } finally {
      setSlipDownloading(false);
    }
  };

  const handleUpdate = async () => {
    setError("");
    setSaved(false);
    const currentUserId = Number(localStorage.getItem("userId")) || 0;

    if (selectedIsUnloaded) {
      await handleUnload();
      return;
    }

    // Loaded: "Create Invoice" opens Create Seller Invoice with the contract, truck, dispatch and the truck's quantity
    // filled in; saving that invoice marks the truck Loaded.
    if (selectedIsLoaded) {
      // Without Seller Invoice access the page would be blocked: say who can do it instead.
      if (!canEnterSellerInvoice) {
        setError("A truck becomes Loaded when its seller invoice is saved. Please ask someone with Seller Invoice access to enter it.");
        return;
      }
      const query = new URLSearchParams({
        contract: contractNumber,
        truck: truck.truckNumber,
        dispatch: String(truck.contractTruckId),
        qty: String(truck.raw?.quantityMT ?? ""),
      });
      navigate(`/admin/payments/seller-invoice/add?${query.toString()}`);
      return;
    }

    try {
      const succeeded = await updateContractTruckStatus({
        contractDispatchId: truck.contractTruckId,
        dispatchStatusId: Number(selectedStatusId),
        modifiedBy: currentUserId,
      }).unwrap();

      if (!succeeded) {
        setError("The server rejected this status update. Please try again.");
        return;
      }
      setSaved(true);
      // (Loaded is not saved here; its "truck loaded" notification is offered after the seller invoice is saved.)
    } catch (error) {
      setError(getApiErrorMessage((error as { data?: unknown })?.data) || "Failed to update truck status. Please try again.");
    }
  };

  const handleInvoiceChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setInvoiceFileName("");
    setInvoiceError("");

    if (!ALLOWED_INVOICE_FILE_TYPES.includes(file.type)) {
      setInvoiceError("Unsupported file format. Upload a JPG, PNG or PDF.");
      return;
    }
    if (file.size > MAX_INVOICE_FILE_SIZE_MB * 1024 * 1024) {
      setInvoiceError(`Invoice must be ${MAX_INVOICE_FILE_SIZE_MB} MB or smaller.`);
      return;
    }

    try {
      // Stored against this truck's dispatch, so it can be downloaded again later.
      await uploadTruckInvoice({
        contractDispatchId: truck.contractTruckId,
        file,
        modifiedBy: Number(localStorage.getItem("userId")) || 0,
      }).unwrap();
      setInvoiceFileName(file.name);
    } catch (uploadError) {
      const data = uploadError && typeof uploadError === "object" ? (uploadError as { data?: unknown }).data : undefined;
      setInvoiceError(getApiErrorMessage(data) || "Failed to upload invoice. Please try again.");
    }
  };

  const handleInvoiceDownload = async () => {
    setInvoiceError("");
    setDownloading(true);
    try {
      await downloadTruckInvoice(truck.contractTruckId, invoice?.fileName ?? invoiceFileName);
    } catch (downloadError) {
      setInvoiceError(downloadError instanceof Error ? downloadError.message : "Failed to download the invoice.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="update-truck-status-card">
      <div className="update-truck-status-card__header">
        <span className="update-truck-status-card__truck">
          <TruckIcon aria-hidden /> {truck.truckNumber}
        </span>

        <span className="update-truck-status-card__meta">
          <span>
            Transporter: <strong>{truck.transporterName}</strong>
          </span>
          <span>
            Qty: <strong>{truck.finalQty}</strong>
          </span>
          <span>
            LR: <strong>{truck.lrNumber}</strong>
          </span>
        </span>

        {/* The dropdown already shows the current status, so the pill is only for
            trucks that have no dropdown. */}
        {isFinalStatus && (
          <span className="update-truck-status-card__current">
            <span
              className={`update-truck-status-card__status update-truck-status-card__status--${statusModifier(
                truck.status,
              )}`}
            >
              {truck.status}
            </span>
          </span>
        )}

        <div className="update-truck-status-card__control">
          {/* Loaded and cancelled are final on the server, so they get no dropdown. */}
          {!isFinalStatus && (
            <SearchableSelect
              options={rowStatusOptions}
              value={selectedStatusId}
              onChange={handleStatusPick}
              placeholder="Select Status"
              ariaLabel={`Update status for ${truck.truckNumber}`}
            />
          )}

          {showUploadInvoice && (
            <>
              <button
                type="button"
                className="update-truck-status-card__upload"
                onClick={() => invoiceInputRef.current?.click()}
                disabled={uploading}
              >
                <UploadIcon aria-hidden /> {uploading ? "Uploading…" : "Upload Invoice"}
              </button>
              <input
                ref={invoiceInputRef}
                type="file"
                className="update-truck-status-card__file-input"
                accept={ALLOWED_INVOICE_FILE_TYPES.join(",")}
                onChange={handleInvoiceChange}
                aria-label={`Upload invoice for ${truck.truckNumber}`}
              />
            </>
          )}

          {invoice && (
            <button
              type="button"
              className="update-truck-status-card__upload"
              onClick={handleInvoiceDownload}
              disabled={downloading}
              title={invoice.fileName}
            >
              <DownloadIcon aria-hidden /> {downloading ? "Downloading…" : "Download Invoice"}
            </button>
          )}

          {!isFinalStatus && (
            <button
              type="button"
              className="update-truck-status-card__save"
              onClick={handleUpdate}
              disabled={!hasChanged || saving || unloading}
            >
              <SaveIcon aria-hidden /> {saving || unloading ? "Updating…" : selectedIsLoaded ? "Create Invoice" : "Update"}
            </button>
          )}

          {isUnloaded && statusInfo?.weighmentSlipFileName && (
            <button
              type="button"
              className="update-truck-status-card__upload"
              onClick={handleSlipDownload}
              disabled={slipDownloading}
              title={statusInfo.weighmentSlipFileName}
            >
              <DownloadIcon aria-hidden /> {slipDownloading ? "Downloading…" : "Weighment Slip"}
            </button>
          )}

          {showEditDetails && (
            <button
              type="button"
              className="update-truck-status-card__edit"
              onClick={() => setEditing(true)}
            >
              <PenIcon aria-hidden /> Edit Details
            </button>
          )}
        </div>
      </div>

      {deliveryPoints.length > 1 && (
        <p className="delivery-stops-line">
          Delivers to {deliveryPoints.length} locations:{" "}
          {deliveryPoints.map((point, index) => (
            <span key={point.stopNo}>
              {index > 0 && " → "}
              <strong>
                {point.stopNo}. {stopName(point)}
              </strong>
              {point.quantityMT != null && ` (${point.quantityMT} MT)`}
            </span>
          ))}
        </p>
      )}

      {/* Who set the current status, and when. */}
      {statusInfo?.statusChangedOn && statusInfo.dispatchStatusId === truck.dispatchStatusId && (
        <p className="update-truck-status-card__stamp">
          {truck.status} by <strong>{statusInfo.statusChangedBy || "—"}</strong> on <strong>{formatStamp(statusInfo.statusChangedOn)}</strong>
        </p>
      )}

      {isUnloaded && statusInfo && (
        <dl className="update-truck-status-card__unloading">
          <div>
            <dt>Unloading Date</dt>
            <dd>{formatDay(statusInfo.unloadingDate) || "—"}</dd>
          </div>
          <div>
            <dt>Unloading Qty</dt>
            <dd>{statusInfo.unloadedQuantityMT != null ? `${statusInfo.unloadedQuantityMT} MT` : "—"}</dd>
          </div>
          {statusInfo.unloadingRemarks && (
            <div className="update-truck-status-card__unloading-wide">
              <dt>Remarks</dt>
              <dd>{statusInfo.unloadingRemarks}</dd>
            </div>
          )}
        </dl>
      )}

      {selectedIsUnloaded && hasChanged && (
        <div className="update-truck-status-card__unload-form">
          <label>
            <span>
              Unloading Date <b aria-hidden>*</b>
            </span>
            <input
              type="date"
              value={unloadingDate}
              max={todayInput()}
              required
              onChange={(event) => setUnloadingDate(event.target.value)}
            />
          </label>
          <label>
            <span>
              Unloading Qty (MT) <b aria-hidden>*</b>
            </span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.001"
              value={unloadedQty}
              placeholder={truck.finalQty ? `Loaded: ${truck.finalQty}` : "Qty in MT"}
              required
              onChange={(event) => setUnloadedQty(event.target.value)}
            />
          </label>
          <label className="update-truck-status-card__unload-wide">
            <span>Remarks</span>
            <textarea
              rows={2}
              maxLength={500}
              value={unloadRemarks}
              placeholder="Optional"
              onChange={(event) => setUnloadRemarks(event.target.value)}
            />
          </label>
          <div className="update-truck-status-card__unload-slip">
            <span>Unloading Weighment Slip</span>
            <button type="button" className="update-truck-status-card__upload" onClick={() => slipInputRef.current?.click()}>
              <UploadIcon aria-hidden /> {weighmentSlip ? "Change File" : "Upload Slip"}
            </button>
            {weighmentSlip && <small>{weighmentSlip.name}</small>}
            <input
              ref={slipInputRef}
              type="file"
              className="update-truck-status-card__file-input"
              accept={ALLOWED_INVOICE_FILE_TYPES.join(",")}
              onChange={handleSlipChange}
              aria-label={`Upload unloading weighment slip for ${truck.truckNumber}`}
            />
          </div>
        </div>
      )}

      {saved && <p className="update-truck-status-card__success">Status updated.</p>}
      {error && <p className="update-truck-status-card__error">{error}</p>}
      {invoiceFileName && (
        <p className="update-truck-status-card__success">Invoice uploaded: {invoiceFileName}</p>
      )}
      {invoiceError && <p className="update-truck-status-card__error">{invoiceError}</p>}

      {editing && (
        <EditContractTruckModal
          open={editing}
          truck={truck.raw}
          sellerId={sellerId}
          buyerId={buyerId}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setSaved(true);
          }}
        />
      )}
    </div>
  );
};

const UpdateTruckStatusContent = ({ contractNumber }: { contractNumber: string }) => {
  const { trucks, isLoading, isError: trucksFailed } = useContractTruckDetails(contractNumber, true);
  const { data: dispatchStatuses } = useGetContractTruckDispatchStatusesQuery();
  const { data: contract } = useGetContractByContractNumberQuery(contractNumber);
  const { data: invoices } = useGetTruckInvoicesByContractQuery({ contractId: contract?.id ?? 0 }, { skip: !contract?.id });
  const { data: deliveryPoints } = useGetDeliveryPointsByContractQuery({ contractId: contract?.id ?? 0 }, { skip: !contract?.id });
  const { data: statusInfo } = useGetTruckStatusInfoByContractQuery({ contractId: contract?.id ?? 0 }, { skip: !contract?.id });
  // Loading / cancelling trucks and editing them needs UPDATE_TRUCK_STATUS.manage; with view only, a Loaded truck can still be marked Unloaded.
  const canManage = usePermission("UPDATE_TRUCK_STATUS.manage", "pending-contracts", "dispatch-by-admin.manage", "dispatch-by-user.manage");

  const statusOptions = (dispatchStatuses ?? []).map((status) => ({
    value: String(status.dispatchStatusId),
    label: status.displayName,
  }));

  if (isLoading) {
    return <p className="update-truck-status-card__empty">Loading trucks…</p>;
  }

  if (trucks.length === 0 && trucksFailed) {
    return (
      <InfoPanel
        icon={TruckIcon}
        title="Trucks Could Not Be Loaded"
        description="The trucks for this contract could not be loaded. Please try again."
      />
    );
  }

  if (trucks.length === 0) {
    return (
      <InfoPanel
        icon={TruckIcon}
        title="No Trucks Yet"
        description="This contract has no trucks assigned yet. Use Add Instant Truck or Schedule Dispatch first."
      />
    );
  }

  return (
    <div className="update-truck-status-list">
      {trucks.map((truck) => (
        <UpdateTruckStatusRow
          key={truck.contractTruckId}
          contractNumber={contractNumber}
          truck={truck}
          statusOptions={statusOptions}
          invoice={invoices?.find((item) => item.contractDispatchId === truck.contractTruckId)}
          deliveryPoints={deliveryPoints?.filter((point) => point.contractDispatchId === truck.contractTruckId)}
          statusInfo={statusInfo?.find((item) => item.contractDispatchId === truck.contractTruckId)}
          canManage={canManage}
          sellerId={contract?.sellerId ?? 0}
          buyerId={contract?.buyerId ?? 0}
        />
      ))}
    </div>
  );
};

const UpdateTruckStatus = () => {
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
            Update Truck Status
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
            <UpdateTruckStatusContent contractNumber={contractNumber} />
          </>
        ) : (
          <InfoPanel
            icon={FileTextIcon}
            title="No Contract Selected"
            description="Open a contract from the Open & Pending Contracts list and use Update Truck Status there."
            action={{ label: "Go to Open & Pending Contracts", to: "/admin/truck-management/open-pending-contracts" }}
          />
        )}
      </div>
    </div>
  );
};

export default UpdateTruckStatus;
