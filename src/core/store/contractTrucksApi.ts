import { api } from "./api";
import { unwrapArray } from "./userProfilesCommonApi";
import { apiFetch } from "../api/tokenRefresh";
import { getErrorMessage } from "../api/getErrorMessage";

/** The ids of the dispatches just created; the notification dialog needs them to know which truck to talk about. */
export interface AddedTrucksResult {
  contractDispatchIds: number[];
}

/** Whether the schedule saved, and its id (the notification about it is built from that record). */
export interface ScheduleCreatedResult {
  succeeded: boolean;
  dispatchScheduleId: number;
}

/** One delivery location of a truck that unloads at more than one of the buyer's addresses. */
export interface DeliveryPointInput {
  addressId: number;
  /** Optional: how much is unloaded here. */
  quantityMT?: number;
}

/** A saved stop of a truck with more than one delivery location (stop 1 = its delivery address). */
export interface DeliveryPoint {
  contractDispatchId: number;
  stopNo: number;
  addressId: number;
  officeName: string | null;
  city: string | null;
  stateName: string | null;
  quantityMT: number | null;
}

export interface AddContractTruckPayload {
  contractId: number;
  truckAssignmentTypeId: number;
  /**
   * Only for a truck added against a schedule. The endpoint rejects the property
   * being present at all for an Instant Truck, so it is left off otherwise.
   */
  dispatchScheduleTransporterId?: number;
  transporterProfileId: number;
  truckId: number;
  /** null = no driver given yet (Driver Name / Contact No are optional). */
  driverId: number | null;
  assignedOn: string;
  lrNumber: string;
  /** Optional live-tracking link (http/https). */
  trackingUrl?: string;
  quantityMT: number;
  freightPerMT: number;
  fromAddressId: number;
  toAddressId: number;
  dispatchStatusId: number;
  createdBy: number;
  /** Optional: two or more delivery locations in order (the first is toAddressId). Left off for a single delivery address. */
  deliveryPoints?: DeliveryPointInput[];
}

export interface AddMultipleTrucksItem {
  truckId: number;
  /** null = no driver given yet (Driver Name / Contact No are optional). */
  driverId: number | null;
  assignedOn: string;
  lrNumber: string;
  /** Optional live-tracking link (http/https). */
  trackingUrl?: string;
  quantityMT: number;
  /** Optional: two or more delivery locations in order (the first is the request's toAddressId). Left off for a single delivery address. */
  deliveryPoints?: DeliveryPointInput[];
}

/** Trucks that share one transporter, freight and route go up together. */
export interface AddMultipleTrucksPayload {
  contractId: number;
  truckAssignmentTypeId: number;
  dispatchScheduleTransporterId: number;
  transporterProfileId: number;
  freightPerMT: number;
  fromAddressId: number;
  toAddressId: number;
  dispatchStatusId: number;
  createdBy: number;
  createdOn: string;
  trucks: AddMultipleTrucksItem[];
}

export interface UpdateContractTruckPayload {
  contractDispatchId: number;
  contractId: number;
  truckAssignmentTypeId: number;
  // UpdateContractTrucks still takes this under its older name; AddContractTrucks wants
  // dispatchScheduleTransporterId.
  scheduledNotificationId: number;
  /** Not changed by the update; null for a trip without a transporter. */
  transporterProfileId: number | null;
  truckId: number;
  driverId: number;
  assignedOn: string;
  lrNumber: string;
  /** Optional live-tracking link. Left out = unchanged; blank = remove it. */
  trackingUrl?: string;
  quantityMT: number;
  freightPerMT: number;
  fromAddressId: number;
  toAddressId: number;
  dispatchStatusId: number;
  createdBy: number;
  createdOn: string;
  modifiedBy: number;
  modifiedOn: string;
}

export interface UpdateContractTruckRequest {
  contractTruckId: number;
  updateContractTruck: UpdateContractTruckPayload;
}

export interface ScheduleContractTruckPayload {
  transporters: number[];
  contractId: number;
  scheduleDateTime: string;
  quantityMT: number;
  remainingQuantityMT: number;
  fromAddressId: number;
  toAddressId: number;
  scheduleStatusId: number;
  remarks: string;
  freightPerMT: number;
  autoApprove:boolean;
  /** The goods must be re-billed (for example a re-assigned truck); transporters see it on their request. Optional: left off, it is not required. */
  billChangeRequired?: boolean;
  createdBy: number;
  createdOn: string;
}

export interface TransporterScheduleResponseStatus {
  responseStatusId: number;
  statusName: string;
  displayName: string;
  isActive: boolean;
  sortOrder: number;
}

export interface ContractTruckDispatchStatus {
  dispatchStatusId: number;
  statusName: string;
  displayName: string;
  isActive: boolean;
  sortOrder: number;
}

export interface DispatchScheduleTransporter {
  dispatchScheduleId: number;
  contractId: number;
  contractNumber: string;
  dispatchScheduleTransporterId: number;
  transporterProfileId: number;
  legalName: string;
  responseStatusId: number;
  displayName: string;
  notifiedDateTime: string | null;
  offeredQuantityMT: number;
  acceptedQuantityMT: number | null;
  cancelledQuantityMT: number | null;
  negotiated: boolean;
  acceptedFreightPerMT: number | null;
  responseDateTime: string | null;
  responseRemarks: string | null;
  createdBy: number;
  firstName: string;
  createdOn: string;
  modifiedBy: number | null;
  modifiedOn: string | null;
}

export interface GetDispatchScheduleTransportersParams {
  contractId: number;
  dispatchScheduleId?: number;
}

export interface ScheduleTruckDispatchDetail {
  dispatchScheduleTransporterId: number;
  dispatchScheduleId: number;
  transporterProfileId: number;
  seller: string | null;
  buyer: string | null;
  scheduleQuantityMT: number;
  remainingQuantityMT: number;
  scheduleStatusId: number;
  scheduleDateTime: string;
  fromAddressId: number;
  toAddressId: number;
  responseStatusId: number;
  notifiedDateTime: string | null;
  offeredQuantityMT: number;
  acceptedQuantityMT: number | null;
  cancelledQuantityMT: number | null;
  negotiated: boolean;
  offeredFreightPerMT: number;
  acceptedFreightPerMT: number | null;
  responseDateTime: string | null;
  responseRemarks: string | null;
  productId: number;
  productName: string;
  buyerId: number;
  sellerId: number;
  contractId: number;
  contractNumber: string;
  loadingAddress: string;
  deliveryAddress: string;
  createdBy: number;
  createdOn: string;
}

export interface GetScheduleTrucksDispatchDetailsParams {
  contractId: number;
  transporterId: number;
}

export interface UpdateScheduleDispatchPayload {
  dispatchScheduleTransporterId: number;
  dispatchScheduleId: number;
  transporterProfileId: number;
  responseStatusId: number;
  notifiedDateTime: string;
  offeredQuantityMT: number;
  acceptedQuantityMT: number | null;
  cancelledQuantityMT: number | null;
  negotiated: boolean;
  offeredFreightPerMT: number;
  acceptedFreightPerMT: number | null;
  responseDateTime: string | null;
  responseRemarks: string;
  createdBy: number;
  createdOn: string;
  modifiedBy: number;
  modifiedOn: string;
}

export interface TruckByContract {
  contractDispatchId: number;
  contractId: number;
  contractNumber: string;
  truckAssignmentTypeId: number;
  truckAssignmentTypeName: string;
  dispatchScheduleTransporterId: number | null;
  /** Null when the trip has none (e.g. a trip created while raising a seller invoice). */
  transporterProfileId: number | null;
  legalName: string | null;
  truckId: number;
  registrationNumber: string;
  driverId: number | null;
  driverName: string | null;
  assignedOn: string;
  lrNumber: string;
  /** The tracking link saved on the trip, if any. */
  trackingUrl: string | null;
  quantityMT: number;
  freightPerMT: number;
  fromAddressId: number;
  loadingAddress: string;
  toAddressId: number;
  deliveryAddress: string;
  dispatchStatusId: number;
  displayName: string;
  createdBy: number;
  firstName: string;
  createdOn: string;
}

/** One contract in a truck's chain, as returned by GetContractTruckChainOverview. */
export interface ContractTruckChainLeg {
  contractDispatchId: number;
  contractId: number;
  contractNumber: string;
  /** 0 is the head; negative is upstream, positive downstream. */
  chainPosition: number;
  chainLevel: number;
  sourceContractDispatchId: number | null;
  reassignmentDirectionId: number | null;
  reassignmentDirectionName: string | null;
  positionLabel: string;
  sellerProfileId: number;
  sellerName: string;
  buyerProfileId: number;
  buyerName: string;
  fromAddressId: number;
  loadingAddress: string;
  loadingCity: string;
  toAddressId: number;
  deliveryAddress: string;
  deliveryCity: string;
  lrNumber: string;
  quantityMT: number;
  freightPerMT: number;
  assignedOn: string;
  dispatchStatusId: number;
  dispatchStatusName: string;
  reassignedByProfileId: number | null;
  reassignedByName: string | null;
  /** Where the truck really loads and unloads, as opposed to a contract address. */
  isPhysicalLoadingPoint: boolean;
  isPhysicalUnloadingPoint: boolean;
  isOriginalArrangement: boolean;
}

/**
 * A leg as returned by GetContractTruckChain, which answers for one viewer: it carries
 * the truck and transporter on every row, the resolved ends of the trip, and the role
 * the caller holds on that leg.
 */
export interface ContractTruckChainViewerLeg extends ContractTruckChainLeg {
  rootContractDispatchId: number;
  truckAssignmentTypeId: number;
  truckAssignmentTypeName: string;
  /** Null when the trip has none (e.g. a trip created while raising a seller invoice). */
  transporterProfileId: number | null;
  transporterName: string | null;
  truckId: number;
  registrationNumber: string;
  driverId: number | null;
  driverName: string | null;
  loadingOffice: string;
  deliveryOffice: string;
  actualFromAddressId: number;
  actualLoadingAddress: string;
  actualToAddressId: number;
  actualDeliveryAddress: string;
  viewerRole: string;
  createdBy: number;
  createdOn: string;
}

export interface ContractTruckChainTruck {
  rootContractDispatchId: number;
  truckId: number;
  registrationNumber: string;
  /** Null when the trip has none (e.g. a trip created while raising a seller invoice). */
  driverId: number | null;
  driverName: string | null;
  transporterProfileId: number | null;
  transporterName: string | null;
  quantityMT: number;
  dispatchStatusId: number;
  dispatchStatusName: string;
  legCount: number;
  chainShape: string | null;
}

/** A contract address the load passes through on paper — never a stop on the road. */
export interface ContractTruckChainPassThrough {
  addressId: number;
  address: string;
  city: string;
  ownerProfileId: number;
  ownerName: string;
}

export interface ContractTruckChainTrip {
  originAddressId: number;
  originAddress: string;
  originCity: string;
  destinationAddressId: number;
  destinationAddress: string;
  destinationCity: string;
  quantityMT: number;
  isDirect: boolean;
  passThroughAddresses: ContractTruckChainPassThrough[];
}


export interface ContractTruckChainParticipant {
  profileId: number;
  name: string;
  role: string;
  legCount: number;
  contracts: string[];
  loadingShown: string[];
  deliveryShown: string[];
  getsRealOrigin: boolean;
  getsRealDestination: boolean;
  isTransporter: boolean;
}

export interface ContractTruckChainDisclosure {
  firstSellerProfileId: number;
  firstSellerName: string;
  finalBuyerProfileId: number;
  finalBuyerName: string;
  originAddressSharedWithAll: boolean;
  originOwnerDisclosed: boolean;
  destinationSharedWithTradingParties: boolean;
  middleParties: string[];
}

export interface ContractTruckChainOverview {
  truck: ContractTruckChainTruck;
  legs: ContractTruckChainLeg[];
  trip: ContractTruckChainTrip;
  participants: ContractTruckChainParticipant[];
  disclosure: ContractTruckChainDisclosure;
}

/** Puts an existing dispatch onto a neighbouring contract, adding a leg to its chain. */
export interface ReassignContractTruckPayload {
  sourceContractDispatchId: number;
  targetContractId: number;
  /** The party doing the reassignment: the head seller upstream, the head buyer downstream. */
  reassignedByProfileId: number;
  loadingAddressId: number;
  deliveryAddressId: number;
  lrNumber: string;
  assignedOn: string;
  freightPerMT: number;
  createdBy: number;
}

export interface ReassignContractTruckResult {
  succeeded: boolean;
  /** The server's reason when it refuses, e.g. the truck was already re-assigned. */
  errorMessage: string;
}

/**
 * Reads the server's error text from a response body. It arrives either at the top level,
 * as in { "ErrorMessage": ["…"] }, or inside a validation problem, as in
 * { "title": "One or more validation errors occurred.", "errors": { "ErrorMessage": ["…"] } }.
 */
/** A refusal stated explicitly in a body ({ ErrorMessage } or { errors: {…} }); "" for anything else. */
function explicitErrorMessage(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const record = body as Record<string, unknown>;
  if (!record.ErrorMessage && !record.errorMessage && !(record.errors && typeof record.errors === "object")) return "";
  return getErrorMessage({ data: { ErrorMessage: record.ErrorMessage ?? record.errorMessage, errors: record.errors } }, "The request was refused.");
}

export function getApiErrorMessage(body: unknown): string {
  // Same reading as everywhere else (ErrorMessage, errors{…}, message, detail …), and never raw backend data.
  return getErrorMessage({ data: body }, "");
}

/** An invoice file attached to a truck dispatch (the file itself comes from downloadTruckInvoice). */
export interface TruckInvoice {
  contractDispatchId: number;
  fileName: string;
  contentType: string | null;
  fileSize: number;
  uploadedOn: string | null;
}

export interface UploadTruckInvoicePayload {
  contractDispatchId: number;
  file: File;
  modifiedBy: number;
}

/** Downloads the invoice stored for a truck dispatch and hands it to the browser as a file. */
export async function downloadTruckInvoice(contractDispatchId: number, fileName: string): Promise<void> {
  const response = await apiFetch(`/api/ContractTrucks/DownloadTruckInvoice?contractDispatchId=${contractDispatchId}`);
  if (!response.ok) throw new Error(response.status === 404 ? "The invoice file could not be found." : "Failed to download the invoice.");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName || "invoice";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** A truck's current status with who set it and when, and its unloading details once Unloaded (GetTruckStatusInfoByContract). */
export interface TruckStatusInfo {
  contractDispatchId: number;
  dispatchStatusId: number;
  status: string;
  statusChangedBy: string | null;
  /** UTC. */
  statusChangedOn: string | null;
  unloadingDate: string | null;
  unloadedQuantityMT: number | null;
  unloadingRemarks: string | null;
  weighmentSlipFileName: string | null;
  unloadedBy: string | null;
  unloadedOn: string | null;
}

/** A Loaded truck still waiting to be marked Unloaded (dashboards). */
export interface PendingUnload {
  contractDispatchId: number;
  contractId: number;
  contractNumber: string;
  truckNumber: string;
  transporterName: string | null;
  sellerName: string | null;
  buyerName: string | null;
  commodity: string | null;
  quantityMT: number;
  /** UTC. */
  loadedOn: string | null;
  /** Seller, Buyer, Transporter (joined with " / "), or Platform. */
  role: string;
}

export interface MarkTruckUnloadedPayload {
  contractDispatchId: number;
  /** yyyy-MM-dd */
  unloadingDate: string;
  unloadedQuantityMT: number;
  remarks?: string;
  weighmentSlip?: File | null;
}

/** Downloads the unloading weighment slip of a truck. */
export async function downloadUnloadingSlip(contractDispatchId: number, fileName: string): Promise<void> {
  const response = await apiFetch(`/api/ContractTrucks/DownloadUnloadingSlip?contractDispatchId=${contractDispatchId}`);
  if (!response.ok) throw new Error(response.status === 404 ? "The weighment slip could not be found." : "Failed to download the weighment slip.");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName || "weighment-slip";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export interface UpdateContractTruckStatusPayload {
  contractDispatchId: number;
  dispatchStatusId: number;
  modifiedBy: number;
}

export interface BusyTruck {
  truckId: number;
  truckNumber: string | null;
  contractDispatchId: number;
  contractId: number;
  contractNumber: string | null;
  assignedOn: string;
  approxTravelDays: number | null;
  approxTravelHours: number | null;
  /** AssignedOn + approx. travel time; null = busy until the dispatch is marked Loaded or Cancelled. */
  busyUntil: string | null;
}

const normalizeTruckKey = (value: string | null | undefined) => (value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/** The busy-truck entry for a selected truck (an id from the list, or a typed truck number), if it is on another trip. */
export function findBusyTruck(busyTrucks: BusyTruck[] | undefined, value: string): BusyTruck | undefined {
  if (!value) return undefined;
  const key = normalizeTruckKey(value);
  return (busyTrucks ?? []).find((b) => String(b.truckId) === value || (!!key && normalizeTruckKey(b.truckNumber) === key));
}

/** "This truck is already on another trip ..." message shown when a busy truck is selected. */
export function describeBusyTruck(busy: BusyTruck): string {
  const trip = `contract ${busy.contractNumber ?? busy.contractId}, dispatch ${busy.contractDispatchId}`;
  if (busy.busyUntil) {
    const until = new Date(busy.busyUntil).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
    return `${busy.truckNumber ?? "This truck"} is already on another trip (${trip}) and is busy until about ${until}. It can be assigned again after that, or sooner once that trip is marked Loaded or Cancelled.`;
  }
  return `${busy.truckNumber ?? "This truck"} is already on another trip (${trip}). It can be assigned again once that trip is marked Loaded or Cancelled.`;
}

export const contractTrucksApi = api.injectEndpoints({



  endpoints: (builder) => ({
    addContractTrucks: builder.mutation<AddedTrucksResult, AddContractTruckPayload>({
      query: ({ dispatchScheduleTransporterId, ...truck }) => ({
        url: "/api/ContractTrucks/AddContractTrucks",
        method: "POST",
        // "DispatchScheduleTransporterId must not be set when TruckAssignmentTypeId
        // is Instant Truck" — a 0 placeholder still counts as set, so the key is
        // omitted entirely unless there is a real schedule to link the truck to.
        body: dispatchScheduleTransporterId
          ? { ...truck, dispatchScheduleTransporterId }
          : truck,
      }),
      invalidatesTags: ["ContractTruck"],
    }),

    addMultipleTrucks: builder.mutation<AddedTrucksResult, AddMultipleTrucksPayload>({
      query: (body) => ({
        url: "/api/ContractTrucks/AddMultipleTrucks",
        method: "POST",
        body,
      }),
      invalidatesTags: ["ContractTruck"],
    }),

    updateContractTrucks: builder.mutation<boolean, UpdateContractTruckRequest>({
      query: ({ contractTruckId, updateContractTruck }) => ({
        url: "/api/ContractTrucks/UpdateContractTrucks",
        method: "PUT",
        params: { contractTruckId },
        body: updateContractTruck,
      }),
      invalidatesTags: ["ContractTruck"],
    }),

    // Status-only update; UpdateContractTrucks resends the whole dispatch record.
    updateContractTruckStatus: builder.mutation<boolean, UpdateContractTruckStatusPayload>({
      query: (body) => ({
        url: "/api/ContractTrucks/UpdateContractTruckStatus",
        method: "PUT",
        body,
      }),
      invalidatesTags: ["ContractTruck"],
    }),

    // Loaded -> Unloaded with the unloading details (multipart: the weighment slip is optional).
    markTruckUnloaded: builder.mutation<boolean, MarkTruckUnloadedPayload>({
      query: ({ contractDispatchId, unloadingDate, unloadedQuantityMT, remarks, weighmentSlip }) => {
        const body = new FormData();
        body.append("ContractDispatchId", String(contractDispatchId));
        body.append("UnloadingDate", unloadingDate);
        body.append("UnloadedQuantityMT", String(unloadedQuantityMT));
        if (remarks?.trim()) body.append("Remarks", remarks.trim());
        if (weighmentSlip) body.append("WeighmentSlip", weighmentSlip);
        return { url: "/api/ContractTrucks/MarkTruckUnloaded", method: "POST", body };
      },
      invalidatesTags: ["ContractTruck"],
    }),

    getTruckStatusInfoByContract: builder.query<TruckStatusInfo[], { contractId: number }>({
      query: (params) => ({ url: "/api/ContractTrucks/GetTruckStatusInfoByContract", method: "GET", params }),
      transformResponse: unwrapArray<TruckStatusInfo>,
      providesTags: ["ContractTruck"],
    }),

    // Without a profile: every truck the caller may see; with one, only that business's / transporter's (a dashboard's profile).
    getPendingUnloads: builder.query<PendingUnload[], { profileId?: number | null } | void>({
      query: (args) => ({
        url: "/api/ContractTrucks/GetPendingUnloads",
        method: "GET",
        params: args && args.profileId ? { profileId: args.profileId } : undefined,
      }),
      transformResponse: unwrapArray<PendingUnload>,
      providesTags: ["ContractTruck"],
    }),

    // Stores the invoice file against the dispatch (a new upload replaces the earlier one).
    uploadTruckInvoice: builder.mutation<TruckInvoice, UploadTruckInvoicePayload>({
      query: ({ contractDispatchId, file, modifiedBy }) => {
        const body = new FormData();
        body.append("contractDispatchId", String(contractDispatchId));
        body.append("modifiedBy", String(modifiedBy));
        body.append("file", file);
        return { url: "/api/ContractTrucks/UploadTruckInvoice", method: "POST", body };
      },
      invalidatesTags: ["TruckInvoice"],
    }),

    getDeliveryPointsByContract: builder.query<DeliveryPoint[], { contractId: number }>({
      query: (params) => ({
        url: "/api/ContractTrucks/GetDeliveryPointsByContract",
        method: "GET",
        params,
      }),
      transformResponse: unwrapArray<DeliveryPoint>,
      providesTags: ["ContractTruck"],
    }),

    getTruckInvoicesByContract: builder.query<TruckInvoice[], { contractId: number }>({
      query: (params) => ({
        url: "/api/ContractTrucks/GetTruckInvoicesByContract",
        method: "GET",
        params,
      }),
      transformResponse: unwrapArray<TruckInvoice>,
      providesTags: ["TruckInvoice"],
    }),

    scheduleContractTrucks: builder.mutation<ScheduleCreatedResult, ScheduleContractTruckPayload>({
      query: (body) => ({
        url: "/api/ContractTrucks/ScheduleContractTrucks",
        method: "POST",
        body,
      }),
      invalidatesTags: ["ContractTruck"],
    }),

    getTransporterScheduleResponseStatuses: builder.query<TransporterScheduleResponseStatus[], void>({
      query: () => ({
        url: "/api/ContractTrucks/GetTransporterScheduleResponseStatuses",
        method: "GET",
      }),
      transformResponse: unwrapArray<TransporterScheduleResponseStatus>,
    }),

    getScheduleTrucksDispatchDetails: builder.query<
      ScheduleTruckDispatchDetail[],
      GetScheduleTrucksDispatchDetailsParams
    >({
      query: (params) => ({
        url: "/api/ContractTrucks/GetScheduleTrucksDispatchDetails",
        method: "GET",
        params,
      }),
      transformResponse: unwrapArray<ScheduleTruckDispatchDetail>,
      providesTags: ["ContractTruck"],
    }),

    updateScheduleDispatch: builder.mutation<boolean, UpdateScheduleDispatchPayload>({
      query: (body) => ({
        url: "/api/ContractTrucks/UpdateScheduleDispatchAsync",
        method: "POST",
        body,
      }),
      invalidatesTags: ["ContractTruck"],
    }),

    // The legs one party is allowed to see, newest reassignment included.
    getContractTruckChain: builder.query<
      ContractTruckChainViewerLeg[],
      { contractDispatchId: number; requestingProfileId: number; requestingUserId: number }
    >({
      query: (params) => ({
        url: "/api/ContractTrucks/GetContractTruckChain",
        method: "GET",
        params,
      }),
      transformResponse: unwrapArray<ContractTruckChainViewerLeg>,
      providesTags: ["ContractTruck"],
    }),

    // The whole chain: truck, legs, resolved trip, who sees what, and what stays hidden.
    getContractTruckChainOverview: builder.query<
      ContractTruckChainOverview | null,
      { contractDispatchId: number; requestingUserId: number }
    >({
      query: (params) => ({
        url: "/api/ContractTrucks/GetContractTruckChainOverview",
        method: "GET",
        params,
      }),
      providesTags: ["ContractTruck"],
    }),

    reassignContractTruck: builder.mutation<ReassignContractTruckResult, ReassignContractTruckPayload>({
      query: (body) => ({
        url: "/api/ContractTrucks/ReassignContractTruck",
        method: "POST",
        body,
      }),
      // The endpoint documents no response body, so anything but an explicit false or an
      // ErrorMessage counts as done — a 2xx with no body must not read as a rejection.
      transformResponse: (payload: unknown): ReassignContractTruckResult => {
        // Only an explicit ErrorMessage / errors{} is a refusal: a success body may carry a plain
        // { message: "Reassigned…" } or text, which must not read as a failure.
        const errorMessage = explicitErrorMessage(payload);
        return { succeeded: payload !== false && !errorMessage, errorMessage };
      },
      // Only a done re-assignment refreshes the trucks. A plain tag list is invalidated on
      // failure too, which refetches the chain, remounts the form and wipes its error.
      invalidatesTags: (result) => (result?.succeeded ? ["ContractTruck"] : []),
    }),

    // Same DispatchScheduleTransporterDto body as UpdateScheduleDispatchAsync.
    cancelDispatchScheduleTransporter: builder.mutation<boolean, UpdateScheduleDispatchPayload>({
      query: (body) => ({
        url: "/api/ContractTrucks/CancelDispatchScheduleTransporter",
        method: "POST",
        body,
      }),
      invalidatesTags: ["ContractTruck"],
    }),

    getAllTrucksByContract: builder.query<TruckByContract[], { contractId: number }>({
      query: (params) => ({
        url: "/api/ContractTrucks/GetAllTrucksByContract",
        method: "GET",
        params,
      }),
      transformResponse: unwrapArray<TruckByContract>,
      providesTags: ["ContractTruck"],
    }),

    /** Trucks that cannot take a new trip now: on an Assigned dispatch (until Loaded / Cancelled, or until the contract's approx. travel time has elapsed). */
    getBusyTrucks: builder.query<BusyTruck[], void>({
      query: () => ({
        url: "/api/ContractTrucks/GetBusyTrucks",
        method: "GET",
      }),
      transformResponse: unwrapArray<BusyTruck>,
      providesTags: ["ContractTruck"],
    }),

    getContractTruckDispatchStatuses: builder.query<ContractTruckDispatchStatus[], void>({
      query: () => ({
        url: "/api/ContractTrucks/GetContractTruckDispatchStatuses",
        method: "GET",
      }),
      transformResponse: unwrapArray<ContractTruckDispatchStatus>,
    }),

    getDispatchScheduleTransporters: builder.query<
      DispatchScheduleTransporter[],
      GetDispatchScheduleTransportersParams
    >({
      query: (params) => ({
        url: "/api/ContractTrucks/GetDispatchScheduleTransporters",
        method: "GET",
        params,
      }),
      transformResponse: unwrapArray<DispatchScheduleTransporter>,
      providesTags: ["ContractTruck"],
    }),
  }),
});

export const {
  useAddContractTrucksMutation,
  useAddMultipleTrucksMutation,
  useUpdateContractTrucksMutation,
  useUpdateContractTruckStatusMutation,
  useUploadTruckInvoiceMutation,
  useMarkTruckUnloadedMutation,
  useGetTruckStatusInfoByContractQuery,
  useGetPendingUnloadsQuery,
  useGetTruckInvoicesByContractQuery,
  useGetDeliveryPointsByContractQuery,
  useScheduleContractTrucksMutation,
  useGetTransporterScheduleResponseStatusesQuery,
  useGetScheduleTrucksDispatchDetailsQuery,
  useUpdateScheduleDispatchMutation,
  useCancelDispatchScheduleTransporterMutation,
  useReassignContractTruckMutation,
  useGetContractTruckChainQuery,
  useGetContractTruckChainOverviewQuery,
  useGetAllTrucksByContractQuery,
  useGetContractTruckDispatchStatusesQuery,
  useGetBusyTrucksQuery,
  useGetDispatchScheduleTransportersQuery,
} = contractTrucksApi;
