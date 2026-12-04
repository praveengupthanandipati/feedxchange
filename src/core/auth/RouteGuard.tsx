import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { asideNavSections } from "../../layouts/admin-layout/asidemenu/aside.data";
import { filterNavSections, firstNavPath } from "../../layouts/admin-layout/asidemenu/filterNav";
import { allPages, findPageForPath, opensPage, toNavSections } from "./menu";
import { useAuth } from "./AuthContext";
import NoAccess from "./NoAccess";
import { requiredPermissionsFor } from "./routePermissions";

/** Sends visitors without a login session to the login page (or, right after they logged out, to the website). */
export const RequireSession = ({ children }: { children: ReactNode }) => {
  const { isAuthenticated, postLogoutPath } = useAuth();
  const location = useLocation();
  if (isAuthenticated) return <>{children}</>;
  // The page that was asked for (e.g. a shared contract link) is passed on, so signing in returns to it.
  const from = `${location.pathname}${location.search}${location.hash}`;
  return <Navigate to={postLogoutPath ?? "/admin/login"} replace state={postLogoutPath ? undefined : { from }} />;
};

/** Shows the screen only when the user's role allows it; otherwise a "no access" page (inside the normal layout). */
export const RoutePermissionGate = ({ children }: { children: ReactNode }) => {
  const { can, permissionKeys, menu } = useAuth();
  const { pathname } = useLocation();

  // The API sent a permission list and it is empty: nothing is assigned to this account.
  if (permissionKeys !== null && permissionKeys.size === 0) return <NoAccess noRole />;

  // Preferred: the Pages table (every screen and whether this user may open it). Otherwise the built-in route rules.
  const page = menu ? findPageForPath(menu, pathname) : null;
  const required = page ? null : requiredPermissionsFor(pathname);
  let denied = page ? !opensPage(page) : !!required && !can(...required);
  const isDashboard = pathname === "/admin" || pathname === "/admin/dashboard";
  // Holding the Dashboard permission, or a Dashboard page in the menu, is enough to open it, whatever else matched this route.
  if (denied && isDashboard && (can("dashboard") || (menu ? allPages(menu).some((p) => p.pageKey.toLowerCase() === "dashboard" && p.allowed) : false))) {
    denied = false;
  }
  if (denied) {
    console.warn("[RouteGuard] denied", pathname, { page, required, keys: permissionKeys ? [...permissionKeys] : null });
    // Roles without a Dashboard land on the first screen they can open instead of a dead end.
    if (pathname === "/admin" || pathname === "/admin/dashboard") {
      const sections = menu ? toNavSections(menu) : filterNavSections(asideNavSections, can);
      const first = firstNavPath(sections);
      if (first && first !== pathname) return <Navigate to={first} replace />;
    }
    return <NoAccess />;
  }

  return <>{children}</>;
};
