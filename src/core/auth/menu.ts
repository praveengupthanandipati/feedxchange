import { matchPath } from "react-router-dom";
import type { AsideNavChild, AsideNavItem, AsideNavSection } from "../../layouts/admin-layout/asidemenu/aside.types";
import { iconFor } from "../../layouts/admin-layout/asidemenu/iconMap";
import { adminPath } from "../routes/adminPaths";

// Shape of GET /api/Access/menu - the Modules / Pages / PageActions tables as seen by the signed-in user.
export type PageAction = "view" | "create" | "edit" | "delete";

/** SubModule = dropdown with its own route, Page = menu item, Screen = not in the menu (detail / new / edit). */
export type PageType = "SubModule" | "Page" | "Screen";

export interface AccessPage {
  pageKey: string;
  title: string;
  /** Absent on an API that has not been updated: then it is worked out from showInMenu and the children. */
  pageType?: PageType;
  routePath: string | null;
  relatedPaths: string[];
  icon: string | null;
  sortOrder: number;
  showInMenu: boolean;
  allowed: boolean;
  actions: Record<string, boolean>;
  children: AccessPage[];
}

export interface AccessModule {
  moduleKey: string;
  name: string;
  /** Icon name from the Modules table (same Fi* names as the Sub Modules). */
  icon?: string | null;
  sortOrder: number;
  pages: AccessPage[];
}

export interface AccessMenu {
  modules: AccessModule[];
}

/** The API stores routes without the /admin prefix; this puts the application's URL space on every page and related path. */
export const normalizeMenu = (menu: AccessMenu): AccessMenu => {
  const fix = (page: AccessPage): AccessPage => ({
    ...page,
    routePath: page.routePath ? adminPath(page.routePath) : page.routePath,
    relatedPaths: (page.relatedPaths ?? []).map(adminPath),
    children: (page.children ?? []).map(fix),
  });
  return { ...menu, modules: menu.modules.map((module) => ({ ...module, pages: module.pages.map(fix) })) };
};

const flatten = (pages: AccessPage[]): AccessPage[] => pages.flatMap((page) => [page, ...flatten(page.children)]);

export const allPages = (menu: AccessMenu): AccessPage[] => menu.modules.flatMap((module) => flatten(module.pages));

/**
 * Whether the page may be opened: allowed, and its actions (when the API sends them) include viewing. A page that is "allowed" with an
 * empty action list (e.g. Reports > Seller Buyer Account for a transporter, whose Reports is not allowed) grants nothing.
 */
export const opensPage = (page: AccessPage): boolean =>
  page.allowed && (!page.actions || (Object.keys(page.actions).length > 0 && page.actions.view !== false));

/** The page a URL belongs to. Fixed paths win over ones with parameters ("/admin/products/new" over "/admin/products/:id"). */
export const findPageForPath = (menu: AccessMenu, pathname: string): AccessPage | null => {
  const pages = allPages(menu);
  let matches = pages.filter((page) => page.routePath && matchPath({ path: page.routePath, end: true }, pathname));
  // A screen opened from a menu screen (e.g. Add Truck on Manage Schedule) lists its route as a related path of that page and follows its access.
  if (matches.length === 0) matches = pages.filter((page) => (page.relatedPaths ?? []).some((path) => matchPath({ path, end: true }, pathname)));
  if (matches.length === 0) return null;
  const params = (path: string) => (path.match(/:/g) ?? []).length;
  // on a tie (two pages sharing one route) the one the user may open wins
  matches.sort(
    (a, b) =>
      params(a.routePath!) - params(b.routePath!) ||
      b.routePath!.length - a.routePath!.length ||
      Number(opensPage(b)) - Number(opensPage(a)),
  );
  return matches[0];
};

/** Whether the user may do `action` on the page with `pageKey` (false when the page is unknown). */
export const canOnPage = (menu: AccessMenu | null, pageKey: string, action: PageAction): boolean => {
  if (!menu) return false;
  const page = allPages(menu).find((p) => p.pageKey === pageKey);
  return !!page && page.allowed && page.actions[action] === true;
};

const HIDDEN_MENU_PATHS = new Set([
  "/admin/truck-management/bulk-freight-approval",
  "/admin/truck-management/transporters/freight-approval",
]);

export const isVisibleInMenu = (page: AccessPage) =>
  page.showInMenu &&
  page.allowed &&
  typeOf(page) !== "Screen" &&
  (!page.routePath || !HIDDEN_MENU_PATHS.has(page.routePath));

const typeOf = (page: AccessPage): PageType =>
  page.pageType ?? (!page.showInMenu ? "Screen" : page.children.some((child) => child.showInMenu) ? "SubModule" : "Page");

/**
 * Menu sections for the sidebar: Module (plain text heading) -> Sub Module (dropdown with icon and route)
 * -> Page (item; the sidebar draws one common bullet for every page). Only what the user may open is kept.
 */
export const toNavSections = (menu: AccessMenu): AsideNavSection[] =>
  menu.modules
    .map((module): AsideNavSection => {
      const items = module.pages.filter(isVisibleInMenu).flatMap((page): AsideNavItem[] => {
        const children: AsideNavChild[] = page.children
          .filter((child) => isVisibleInMenu(child) && child.routePath)
          .map((child) => ({
            id: child.pageKey,
            label: child.title,
            path: child.routePath!,
            relatedPaths: child.relatedPaths.length > 0 ? child.relatedPaths : undefined,
          }));
        // a Sub Module normally has its own route (its overview page); if it has none, it opens its first page
        const path = page.routePath || children[0]?.path;
        if (!path && children.length === 0) return [];
        return [
          {
            id: page.pageKey,
            label: page.title,
            icon: iconFor(page.icon),
            path,
            children: children.length > 0 ? children : undefined,
          },
        ];
      });
      return { id: module.moduleKey, title: module.name, icon: iconFor(module.icon), items };
    })
    .filter((section) => section.items.length > 0);
