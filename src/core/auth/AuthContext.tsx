import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { apiFetch, revokeSessionOnServer, SESSION_REFRESHED_EVENT } from "../api/tokenRefresh";
import { unsubscribeWebPush } from "../../shared/notifications/webPush";
import { resetApiCaches } from "../store/store";
import { hasAnyPermission } from "./access";
import { canOnPage, normalizeMenu } from "./menu";
import type { AccessMenu, PageAction } from "./menu";
import {
  clearSession,
  getDisplayName,
  getBusinessUnitType,
  getPermissionKeys,
  getRoleName,
  getToken,
  getUserId,
  savePermissionKeys,
} from "./session";

interface AuthState {
  isAuthenticated: boolean;
  /** The access token in use; it changes on login and on every silent refresh. */
  token: string;
  /** Who is signed in; a different id means a different user signed in. */
  userId: string;
  displayName: string;
  roleName: string;
  businessUnitType: string;
  /** null = the backend sent no permission list, so nothing is hidden. */
  permissionKeys: ReadonlySet<string> | null;
}

interface AuthContextValue extends AuthState {
  /** Modules / pages / actions for this user from the database (GET /api/Access/menu); null until loaded or when the API has none. */
  menu: AccessMenu | null;
  /** True when the user may do `action` on the page (page keys come from the Pages table, e.g. "products", "truck-master"). */
  canPage: (pageKey: string, action: PageAction) => boolean;
  /** True when the user holds ANY of the given keys ("x.manage" also satisfies "x.view"). */
  can: (...keys: string[]) => boolean;
  /** Re-read the stored session (call after login). */
  reload: () => void;
  /** Ends the session: revokes the refresh token on the server and forgets everything locally. */
  logout: () => void;
  /** Where to go once the session is gone: the website home after a deliberate logout, null otherwise (then the login page). */
  postLogoutPath: string | null;
}

const readState = (): AuthState => {
  const keys = getPermissionKeys();
  return {
    isAuthenticated: getToken() !== "",
    token: getToken(),
    userId: getUserId(),
    displayName: getDisplayName(),
    roleName: getRoleName(),
    businessUnitType: getBusinessUnitType(),
    permissionKeys: keys === null ? null : new Set(keys),
  };
};

const AuthContext = createContext<AuthContextValue | null>(null);

// The last menu the API sent for this user. When /api/Access/menu can't be reached, the sidebar keeps this menu instead of
// switching to the older built-in one (which has different sections). Only the layout is kept; permissions still come from the API.
const MENU_CACHE_KEY = "fx.accessMenu";
const readCachedMenu = (userId: string): AccessMenu | null => {
  if (!userId) return null;
  try {
    const cached = JSON.parse(localStorage.getItem(MENU_CACHE_KEY) ?? "null") as { userId?: string; menu?: AccessMenu } | null;
    return cached?.userId === userId && cached.menu && Array.isArray(cached.menu.modules) ? normalizeMenu(cached.menu) : null;
  } catch {
    return null;
  }
};
const saveCachedMenu = (userId: string, menu: AccessMenu) => {
  try {
    localStorage.setItem(MENU_CACHE_KEY, JSON.stringify({ userId, menu }));
  } catch {
    // storage unavailable: the menu just isn't remembered
  }
};
const clearCachedMenu = () => {
  try {
    localStorage.removeItem(MENU_CACHE_KEY);
  } catch {
    // nothing to clear
  }
};
const MENU_RETRY_DELAYS_MS = [2000, 5000];

/** Where a deliberate logout ends up: the public website. */
const POST_LOGOUT_PATH = "/";
/** How long logout waits for the desktop-push unsubscribe before reloading the page anyway. */
const LOGOUT_RELOAD_MAX_WAIT_MS = 2000;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [state, setState] = useState<AuthState>(readState);
  const [menu, setMenu] = useState<AccessMenu | null>(() => readCachedMenu(getUserId()));
  const lastUserId = useRef(state.userId);

  const [postLogoutPath, setPostLogoutPath] = useState<string | null>(null);

  const reload = useCallback(() => {
    setPostLogoutPath(null);
    setState(readState());
  }, []);

  const logout = useCallback(() => {
    // This browser must stop receiving the signed-out user's desktop notifications. Start it first: it needs the token to tell the server.
    const pushUnsubscribed = unsubscribeWebPush();
    revokeSessionOnServer(); // reads the refresh token, so it must run before the session is cleared (keepalive: survives the reload below)
    clearSession();
    resetApiCaches(); // the next user must not see this user's cached data
    clearCachedMenu();
    setMenu(null);
    setPostLogoutPath(POST_LOGOUT_PATH); // signing out on purpose leads back to the public website
    setState(readState());

    // Then a full page load of the website: everything the app held in memory for this user (every cache, context and
    // in-flight request) is thrown away, and the browser's DevTools Network log of the session is cleared too.
    // It waits for the push unsubscribe (a reload would cancel it), but never longer than LOGOUT_RELOAD_MAX_WAIT_MS.
    const maxWait = new Promise<void>((resolve) => window.setTimeout(resolve, LOGOUT_RELOAD_MAX_WAIT_MS));
    void Promise.race([pushUnsubscribed, maxWait]).finally(() => window.location.replace(POST_LOGOUT_PATH));
  }, []);

  // A silent token refresh (any tab) may bring changed permissions: pick them up.
  useEffect(() => {
    const onRefreshed = () => setState(readState());
    window.addEventListener(SESSION_REFRESHED_EVENT, onRefreshed);
    return () => window.removeEventListener(SESSION_REFRESHED_EVENT, onRefreshed);
  }, []);

  // Pick up role/permission changes made since login without forcing a new login, and load the screen catalogue.
  // Silent on failure (older API without these endpoints): the stored keys and the built-in menu keep working.
  useEffect(() => {
    // never show the previous user's screens while a different user's menu loads (a refresh of the SAME user keeps the menu)
    if (lastUserId.current !== state.userId) {
      lastUserId.current = state.userId;
      setMenu(readCachedMenu(state.userId));
      // nor the previous user's cached API data (lists are limited per user on the server)
      resetApiCaches();
    }
    if (!state.isAuthenticated || state.permissionKeys === null) return;
    const controller = new AbortController();

    apiFetch("/api/Access/me", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { permissionKeys?: string[]; roleKey?: string | null } | null) => {
        if (data && Array.isArray(data.permissionKeys)) {
          savePermissionKeys(data.permissionKeys, data.roleKey);
          setState((previous) => ({ ...previous, permissionKeys: new Set(data.permissionKeys) }));
        }
      })
      .catch(() => undefined);

    // A failed menu call is tried again a couple of times; meanwhile the last menu loaded for this user stays.
    const userId = state.userId;
    let retryTimer: number | undefined;
    const loadMenu = (attempt: number) => {
      const retry = () => {
        if (controller.signal.aborted || attempt >= MENU_RETRY_DELAYS_MS.length) return;
        retryTimer = window.setTimeout(() => loadMenu(attempt + 1), MENU_RETRY_DELAYS_MS[attempt]);
      };
      apiFetch("/api/Access/menu", { signal: controller.signal })
        .then((response) => {
          if (response.ok) return response.json();
          // 4xx: the API has no menu for this user (an older API) - nothing to retry
          if (response.status >= 500) retry();
          return null;
        })
        .then((data: AccessMenu | null) => {
          if (data && Array.isArray(data.modules)) {
            setMenu(normalizeMenu(data));
            saveCachedMenu(userId, data);
          }
        })
        .catch(retry);
    };
    loadMenu(0);
    return () => {
      controller.abort();
      window.clearTimeout(retryTimer);
    };
  }, [state.token]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      menu,
      canPage: (pageKey: string, action: PageAction) => canOnPage(menu, pageKey, action),
      can: (...keys: string[]) => hasAnyPermission(state.permissionKeys, keys),
      reload,
      logout,
      postLogoutPath,
    }),
    [state, menu, reload, logout, postLogoutPath],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
};

/** `const canEdit = usePermission("products.manage")` */
export const usePermission = (...keys: string[]): boolean => useAuth().can(...keys);
