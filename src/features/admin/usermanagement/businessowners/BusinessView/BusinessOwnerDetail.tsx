import { useMemo, useState } from "react";
import { isNotFoundError } from "../../../../../core/api/isNotFoundError";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeftIcon,
  BellIcon,
  CreditCardIcon,
  PenLineIcon,
  PhoneIcon,
  Share2Icon,
  UserIcon,
  UsersIcon,
} from "../../../../../shared/components/icon";
import {
  useGetBusinessProfileByIdQuery,
  useGetAllBusinessLinesQuery,
  useGetBusinessTypesByLineQuery,
  useGetBusinessSubTypesQuery,
} from "../../../../../core/store/businessProfilesApi";
import { useGetProductsQuery } from "../../../../../core/store/productsApi";
import ShareModal from "../../../../../shared/components/dialog/ShareModal";
import type { ShareModalPayload } from "../../../../../shared/components/dialog/ShareModal";
import { openShare } from "../../../../../shared/utils/openShare";
import { mapBusinessProfileDetail, toRecipientOptions } from "./businessOwnerDetail.data";
import OverviewTab from "./OverviewTab";
import ContactsTab from "./ContactsTab";
import BankDetailsTab from "./BankDetailsTab";
import LinkedBusinessTab from "./LinkedBusinessTab";
import "../BusinessList/Businessowners.scss";
import "./BusinessOwnerDetail.scss";

import Can from "../../../../../core/auth/Can";
import { usePermission } from "../../../../../core/auth/AuthContext";
import ProfilePreferencesPanel from "../../../notification-preferences/ProfilePreferencesPanel";
import { useBusinessScope } from "../useBusinessScope";

const TABS = [
  { id: "overview", label: "Overview", icon: UserIcon },
  { id: "contacts", label: "Contacts", icon: PhoneIcon },
  { id: "bank", label: "Bank Details & Docs", icon: CreditCardIcon },
  { id: "linked", label: "Linked Business", icon: UsersIcon },
  { id: "notifications", label: "Notifications", icon: BellIcon },
] as const;

type TabId = (typeof TABS)[number]["id"];

/** Wizard step that Edit opens for each tab (Linked Business has no step of its own, so it opens the profile). */
const EDIT_STEP_FOR_TAB: Partial<Record<TabId, string>> = {contacts: "contacts",bank: "bank-details",notifications: "notification-preferences"};

const BusinessOwnerDetail = () => {
  const { id } = useParams<{ id: string }>();
  const canSeeNotifications = usePermission("notification-preferences.view");
  const navigate = useNavigate();
  const [shareProfileOpen, setShareProfileOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>("overview");

  // A business user may open only their own business and the ones linked under it; any other id is "not found" (and never loaded).
  const scope = useBusinessScope();
  const outOfScope = scope.limited && !scope.loading && !scope.allows(Number(id));

  const {
    data: rawProfile,
    isFetching,
    isError,
    error: loadError,
  } = useGetBusinessProfileByIdQuery(id ?? "", { skip: !id || scope.loading || outOfScope });
  // The full-page loader is for a first load or another business only: a background refresh (e.g. after linking a business)
  // keeps the page and its open tab.
  const showLoader = scope.loading || (isFetching && String(rawProfile?.profileId ?? "") !== id);
  // A real 404 means there is no such business owner; any other failure is a load error.
  const loadFailed = isError && !isNotFoundError(loadError);

  const details = rawProfile?.businessProfileDetails;
  const businessLineId = details ? String(details.businessLineId) : "";
  const businessTypeId = details ? String(details.businessTypeId) : "";

  const { data: businessLines } = useGetAllBusinessLinesQuery();
  const { data: businessTypes } = useGetBusinessTypesByLineQuery(businessLineId, { skip: !businessLineId });
  const { data: businessSubTypes } = useGetBusinessSubTypesQuery(businessTypeId, { skip: !businessTypeId });
  const { data: products } = useGetProductsQuery();

  const profile = useMemo(() => {
    if (!rawProfile) return null;
    const mapped = mapBusinessProfileDetail(rawProfile);
    const lineName = businessLines?.find((line) => line.businessLineId === details?.businessLineId)?.businessLineName;
    const typeName = businessTypes?.find((type) => type.businessTypeId === details?.businessTypeId)?.businessTypeName;
    const subTypeName = businessSubTypes?.find(
      (subType) => subType.businessSubTypeId === details?.businessSubTypeId,
    )?.businessSubTypeName;

    // productName can come back null from the backend join — fall back to
    // the live product list so the row still shows a name instead of blank.
    const productNameById = new Map((products ?? []).map((product) => [product.id, product.name ?? ""]));

    return {
      ...mapped,
      lineOfBusiness: lineName ?? mapped.lineOfBusiness,
      businessType: typeName ?? mapped.businessType,
      subTypeOfBusiness: subTypeName ?? mapped.subTypeOfBusiness,
      brokerageCharges: mapped.brokerageCharges.map((charge) => ({
        ...charge,
        product: charge.product || productNameById.get(charge.productId) || "",
      })),
      capacity: mapped.capacity.map((req) => ({
        ...req,
        product: req.product || productNameById.get(req.productId) || "",
      })),
    };
  }, [rawProfile, details, businessLines, businessTypes, businessSubTypes, products]);
  const recipientOptions = useMemo(() => (profile ? toRecipientOptions(profile) : []), [profile]);

  // Sends the profile's main details through the chosen app to the picked contacts.
  const handleShareProfile = ({ recipients, message, channel }: ShareModalPayload) => {
    if (!profile) return;
    const details = [
      ["Business", profile.businessLegalName],
      ["Trading name", profile.tradingName],
      ["Line of business", profile.lineOfBusiness],
      ["Business type", profile.businessType],
      ["GST", profile.gstNumber],
      ["Mobile", profile.mobile],
      ["Email", profile.email],
      ["Website", profile.website],
      ["Location", [profile.location, profile.state].filter(Boolean).join(", ")],
    ]
      .filter(([, value]) => value)
      .map(([label, value]) => `${label}: ${value}`);
    const text = [message.trim(), ...details].filter(Boolean).join("\n");
    const people = profile.contacts.filter((contact) => recipients.includes(contact.id)).map((contact) => ({ phone: contact.phone, email: contact.email }));
    openShare(channel, people, text, `Business profile - ${profile.businessLegalName}`);
  };

  if (showLoader) {
    return (
      <div className="business-owner-detail">
        <Link to="/admin/business-owners" className="business-owner-detail__back">
          <ArrowLeftIcon aria-hidden /> Back to Business Owners
        </Link>
        <div className="business-owner-detail__card">
          <p>Loading business profile…</p>
        </div>
      </div>
    );
  }

  if (outOfScope || isError || !profile) {
    return (
      <div className="business-owner-detail">
        <Link to="/admin/business-owners" className="business-owner-detail__back">
          <ArrowLeftIcon aria-hidden /> Back to Business Owners
        </Link>
        <div className="business-owner-detail__card">
          <p>{loadFailed ? "Could not load this business owner. Please try again." : `No business owner found for id "${id}".`}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="business-owner-detail">
      <Link to="/admin/business-owners" className="business-owner-detail__back">
        <ArrowLeftIcon aria-hidden /> Back to Business Owners
      </Link>

      <div className="business-owner-detail__card">
        <div className="business-owner-detail__header">
          <div>
            <h1>{profile.businessLegalName}</h1>
            <span
              className={`business-owners__status business-owners__status--${profile.status.toLowerCase()}`}
            >
              {profile.status}
            </span>
          </div>
          <div className="business-owner-detail__header-actions">
            <Can any={["profiles.business.manage"]}>
              <button
                type="button"
                className="business-owners-btn business-owners-btn--outline"
                onClick={() => navigate(`/admin/business-owners/profile?id=${profile.profileId}${EDIT_STEP_FOR_TAB[activeTab] ? `&step=${EDIT_STEP_FOR_TAB[activeTab]}` : ""}`)}
              >
                <PenLineIcon aria-hidden /> Edit
              </button>
            </Can>
            <button
              type="button"
              className="business-owners-btn business-owners-btn--primary"
              onClick={() => setShareProfileOpen(true)}
            >
              <Share2Icon aria-hidden /> Share Profile
            </button>
          </div>
        </div>

        <nav className="business-owner-detail__tabs" role="tablist" aria-label="Business owner detail sections">
          {TABS.filter((tab) => tab.id !== "notifications" || canSeeNotifications).map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`business-owner-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`business-owner-tabpanel-${tab.id}`}
                className={`business-owner-detail__tab ${selected ? "is-active" : ""}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon aria-hidden />
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div
          className="business-owner-detail__main"
          role="tabpanel"
          id={`business-owner-tabpanel-${activeTab}`}
          aria-labelledby={`business-owner-tab-${activeTab}`}
        >
          {activeTab === "overview" && <OverviewTab profile={profile} />}
          {activeTab === "contacts" && <ContactsTab profile={profile} />}
          {activeTab === "bank" && <BankDetailsTab profile={profile} />}
          {activeTab === "linked" && <LinkedBusinessTab ownerId={String(profile.profileId)} />}
          {activeTab === "notifications" && canSeeNotifications && <ProfilePreferencesPanel profileId={profile.profileId} compact readOnly />}
        </div>
      </div>

      <ShareModal
        open={shareProfileOpen}
        title="Share Profile"
        onClose={() => setShareProfileOpen(false)}
        onSend={handleShareProfile}
        recipientOptions={recipientOptions}
        messagePlaceholder="Enter a note to include with this profile"
        confirmLabel="Share Profile"
      />
    </div>
  );
};

export default BusinessOwnerDetail;
