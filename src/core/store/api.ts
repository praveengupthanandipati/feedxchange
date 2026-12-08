import { createApi } from "@reduxjs/toolkit/query/react";
import { apiBaseQuery } from "../api/baseQuery";

/**
 * The one RTK Query API for every authenticated call. Each *Api.ts file adds its endpoints with `api.injectEndpoints`, so all of them
 * share one cache, one middleware and one set of tags: a mutation in one file can refresh queries defined in another (e.g. a payment
 * advice refreshing the seller invoices). Endpoint names must be unique across all the files.
 *
 * Only authApi stays separate: sign-in, forgot-password and reset-password go out without a token and must not trigger the
 * refresh-and-sign-out handling of apiBaseQuery.
 */
export const api = createApi({
  reducerPath: "api",
  baseQuery: apiBaseQuery,
  // Every tag any file provides or invalidates (one list, so a typo is a type error).
  tagTypes: [
    // business / transporter / promoter profiles
    "BusinessProfile",
    "ChildBusiness",
    "TransporterProfile",
    "PromoterProfile",
    "UserProfile",
    "RegistrationDetails",
    // products
    "Category",
    "Product",
    // contracts and dispatch
    "Contract",
    "PendingContracts",
    "ContractTruck",
    "TruckInvoice",
    "DoContracts",
    // fleet
    "Truck",
    "Driver",
    "DriverTruckMapping",
    "TruckTrip",
    // invoices and payments
    "Invoices",
    "Contracts",
    "Receipts",
    "InvoicesToClear",
    "Refunds",
    "Conversions",
    // access control
    "RoleAccess",
    "UserAccess",
    // notifications
    "Inbox",
    "UnreadCount",
    "History",
    "Templates",
    "Template",
    "ProfilePrefs",
    "UserPrefs",
    "Audit",
    // website content
    "Banner",
    "Blogger",
  ],
  endpoints: () => ({}),
});
