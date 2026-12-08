import { configureStore } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { api } from "./api";
import { authApi } from "./authApi";

// Every file below adds its endpoints to `api` (api.injectEndpoints) when it is imported. They are all imported here so every
// endpoint is registered from the start, whichever screen opens first (as when each file had its own createApi in this store).
import "./businessProfilesApi";
import "./transportersApi";
import "./promotersApi";
import "./categoryApi";
import "./contractsApi";
import "./contractTrucksApi";
import "./productsApi";
import "./userProfilesCommonApi";
import "./trucksApi";
import "./driversApi";
import "./truckTripApi";
import "./driverTruckMappingApi";
import "./roleAccessApi";
import "./userAccessApi";
import "./sellerInvoiceApi";
import "./paymentAdviceApi";
import "./notificationsApi";
import "./notificationTemplatesApi";
import "./notificationPreferencesApi";
import "./bannersApi";
import "./registrationDetailsApi";
import "./bloggersApi";
import "./businessDashboardApi";
import "./transporterDashboardApi";
import "./truckDeliveryOrdersApi";

export const store = configureStore({
  reducer: {
    // every authenticated endpoint (one cache, one set of tags)
    [api.reducerPath]: api.reducer,
    // sign-in / password reset: no token, no refresh handling (see authApi.ts)
    [authApi.reducerPath]: authApi.reducer,
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware, authApi.middleware),
  // Redux DevTools only while developing: in production it would let anyone with the extension read the cached data.
  devTools: import.meta.env.DEV,
});

// Lets endpoints opt in to refetchOnFocus / refetchOnReconnect (none does yet, so nothing changes until one does).
setupListeners(store.dispatch);

/** Every API in the store, so their caches can be dropped together. */
const apiSlices = [api, authApi];

/**
 * Forgets every cached API answer. Called when the user signs out and whenever a different user signs in: the server
 * limits data to the signed-in user (a business sees only its own and linked businesses), so a cached answer fetched for
 * one user (e.g. Super Admin's list of every business) must never be shown to the next.
 */
export const resetApiCaches = () => {
  apiSlices.forEach((slice) => store.dispatch(slice.util.resetApiState()));
};

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
