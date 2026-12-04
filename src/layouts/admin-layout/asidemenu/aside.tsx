import { createElement, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronDownIcon, ChevronLeftIcon, LogOutIcon, XIcon } from "../../../shared/components/icon";
import logo from "../../../shared/assets/img/logo.png";
import favIcon from "../../../shared/assets/img/fav.png";
import { asideNavSections } from "./aside.data";
import { filterNavSections, withLocalChildren, withLocalSections } from "./filterNav";
import { toNavSections } from "../../../core/auth/menu";
import { isShownProfileStep } from "../../../features/admin/usermanagement/profileSettingsVisibility";
import { useAuth } from "../../../core/auth/AuthContext";
import AsideMenuItem from "./AsideMenuItem";
import { useSelectedContract } from "../../../core/context/SelectedContractContext";
import "./aside.scss";

// The Contract Dispatch Management children all act on one specific contract.
// Once a contract has been picked they carry it along automatically; before that
// they still open, and each screen asks for a contract itself.
// (the built-in menu calls it "contract-dispatch-management", the Pages table "pending-contracts")
const CONTRACT_SCOPED_ITEM_IDS = ["contract-dispatch-management", "pending-contracts"];

const SCROLL_INDICATOR_TIMEOUT = 800;

// Wide report screens: opening one folds the left menu away to give the report the full width (it can be opened again with the arrow).
const COLLAPSE_MENU_ON_ROUTES = ["/admin/reports/seller-buyer-accounts"];

interface AsideProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const Aside = ({ mobileOpen = false, onCloseMobile }: AsideProps) => {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [isScrolling, setIsScrolling] = useState(false);
  // The sub-module holding the current page, and every sub-module open now (that one plus at most one being browsed).
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [openItemIds, setOpenItemIds] = useState<Set<string>>(() => new Set());
  const scrollTimer = useRef<number | undefined>(undefined);
  const { selectedContract } = useSelectedContract();
  const { can, logout, menu } = useAuth();

  // the phone drawer closes with Escape, like every other dialog
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseMobile?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen, onCloseMobile]);

  useEffect(() => () => window.clearTimeout(scrollTimer.current), []);

  const navSections = useMemo(
    () =>
      // The backend menu already lists every module (and only what the user may open); the local sections (no permission keys, so
      // open to everyone) are only the fallback while that menu is not available.
      (menu ? withLocalChildren(toNavSections(menu), can) : withLocalSections(filterNavSections(asideNavSections, can))).map((section) => ({
        ...section,
        items: section.items.map((item) => {
          // Profile Settings is hidden for now (profileSettingsVisibility.ts), whichever menu it came from.
          if (item.children?.some((child) => !isShownProfileStep(child))) item = { ...item, children: item.children.filter(isShownProfileStep) };
          if (!CONTRACT_SCOPED_ITEM_IDS.includes(item.id) || !selectedContract) return item;

          return {
            ...item,
            children: item.children?.map((child) => ({
              ...child,
              path: `${child.path}?contract=${encodeURIComponent(selectedContract)}`,
            })),
          };
        }),
      })),
    [selectedContract, can, menu],
  );

  // Sub-modules with children: the one holding the current page stays open while another is opened to browse; opening a
  // third one replaces the browsed one (not the active one). Clicking an open sub-module closes it.
  const handleItemToggle = (id: string) => {
    setOpenItemIds((prev) => {
      if (prev.has(id)) {
        const next = new Set(prev);
        next.delete(id);
        return next;
      }
      return new Set([...(activeItemId && prev.has(activeItemId) ? [activeItemId] : []), id]);
    });
  };
  const handleItemRouteActive = (id: string) => {
    setActiveItemId(id);
    setOpenItemIds(new Set([id]));
  };
  const handleItemRouteLeft = (id: string) => {
    setActiveItemId((prev) => (prev === id ? null : prev));
    setOpenItemIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  // Module headings are collapsible. The module holding the current page opens with the page and stays open while another
  // module is opened to browse its items (opening a third replaces the browsed one, never the active one). Navigating to
  // another module opens that one instead; a clicked heading toggles its own module.
  const location = useLocation();
  // The module whose page matches the current route most closely: "Pending Contract" (Contracts) is
  // /admin/truck-management/open-pending-contracts, a prefix of every Truck Management page, so the first
  // match alone would mark Contracts on all truck screens.
  const activeSectionId = useMemo(() => {
    const matchLength = (path?: string) => {
      if (!path) return 0;
      const base = path.split("?")[0];
      return location.pathname === base || location.pathname.startsWith(`${base}/`) ? base.length : 0;
    };
    let best: { id: string; length: number } | null = null;
    for (const section of navSections) {
      for (const item of section.items) {
        const paths = [item.path, ...(item.children ?? []).flatMap((child) => [child.path, ...(child.relatedPaths ?? [])])];
        for (const path of paths) {
          const length = matchLength(path);
          if (length > (best?.length ?? 0)) best = { id: section.id, length };
        }
      }
    }
    return best?.id ?? null;
  }, [navSections, location.pathname]);
  useEffect(() => {
    if (COLLAPSE_MENU_ON_ROUTES.includes(location.pathname)) setCollapsed(true);
  }, [location.pathname]);
  const [openSectionIds, setOpenSectionIds] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    setOpenSectionIds(new Set(activeSectionId ? [activeSectionId] : []));
    // only when the page (or the module it belongs to) changes, not when the menu data refreshes
  }, [activeSectionId]);
  const toggleSection = (id: string) =>
    setOpenSectionIds((prev) => {
      if (prev.has(id)) {
        const next = new Set(prev);
        next.delete(id);
        return next;
      }
      return new Set([...(activeSectionId && prev.has(activeSectionId) ? [activeSectionId] : []), id]);
    });
  const handleNavScroll = () => {
    setIsScrolling(true);
    window.clearTimeout(scrollTimer.current);
    scrollTimer.current = window.setTimeout(
      () => setIsScrolling(false),
      SCROLL_INDICATOR_TIMEOUT,
    );
  };

  return (
    <aside
      className={`aside ${collapsed ? "aside--collapsed" : ""} ${mobileOpen ? "aside--mobile-open" : ""}`}
      // open on a phone it is a modal drawer (focus stays inside: shared/a11y/modalFocus.ts)
      {...(mobileOpen ? { role: "dialog", "aria-modal": true, "aria-label": "Menu" } : {})}
    >
      <div className="aside__brand">
        <img
          src={collapsed ? favIcon : logo}
          alt="feedXchange"
          className={collapsed ? "aside__logo-icon" : "aside__logo"}
        />
        <button
          type="button"
          className="aside__toggle"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
        >
          <ChevronLeftIcon className={collapsed ? "is-rotated" : ""} />
        </button>
        <button
          type="button"
          className="aside__mobile-close"
          onClick={onCloseMobile}
          aria-label="Close menu"
        >
          <XIcon aria-hidden />
        </button>
      </div>

      <nav
        className={`aside__nav ${isScrolling ? "is-scrolling" : ""}`}
        onScroll={handleNavScroll}
        // Collapsed: clicking any menu entry (also in a hover flyout) opens the sidebar again.
        onClickCapture={(event) => {
          if (collapsed && (event.target as HTMLElement).closest("a, button")) setCollapsed(false);
        }}
      >
        {navSections.map((section) => {
          // A module heading opens / closes its sub-modules. Only a section without a heading is always open.
          const alwaysOpen = !section.title;
          const sectionOpen = alwaysOpen || openSectionIds.has(section.id);
          return (
          <div key={section.id} className={`aside__section ${sectionOpen ? "" : "is-closed"} ${section.id === activeSectionId ? "is-active" : ""}`}>
            {section.title && alwaysOpen && <p className="aside__section-title">{section.title}</p>}
            {section.title && !alwaysOpen && (
              <button
                type="button"
                className="aside__section-title aside__section-toggle"
                onClick={() => toggleSection(section.id)}
                aria-expanded={sectionOpen}
                aria-controls={`aside-section-${section.id}`}
              >
                {section.icon && createElement(section.icon, { className: "aside__section-icon", "aria-hidden": true })}
                <span className="aside__section-label">{section.title}</span>
                {/* open / closed arrow, shown only while the heading is hovered or focused */}
                <ChevronDownIcon className={`aside__section-chevron ${sectionOpen ? "is-open" : ""}`} aria-hidden />
              </button>
            )}
            <ul className="aside__list" id={`aside-section-${section.id}`}>
              {section.items.map((item) => (
                <AsideMenuItem
                  key={item.id}
                  item={item}
                  collapsed={collapsed}
                  isOpen={openItemIds.has(item.id)}
                  onToggle={handleItemToggle}
                  onRouteActive={handleItemRouteActive}
                  onRouteLeft={handleItemRouteLeft}
                  onNavigate={onCloseMobile}
                />
              ))}
            </ul>
          </div>
          );
        })}
      </nav>

      <div className="aside__footer">
        <button
          type="button"
          className="aside__cta"
          title="Logout"
          onClick={() => {
            onCloseMobile?.();
            logout();
            navigate("/", { replace: true });
          }}
        >
          {!collapsed && <span>Logout</span>}
          <LogOutIcon aria-hidden />
        </button>
      </div>
    </aside>
  );
};

export default Aside;
