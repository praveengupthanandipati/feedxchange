import { useState } from "react";
import { DownloadIcon, MailIcon } from "../../../../../shared/components/icon";
import Table from "../../../../../shared/components/table/Table";
import type { TableColumn } from "../../../../../shared/components/table/table.types";
import ShareModal from "../../../../../shared/components/dialog/ShareModal";
import ShareInformationModal from "../../../../../shared/notifications/ShareInformationModal";
import Can from "../../../../../core/auth/Can";
import type { ShareModalPayload } from "../../../../../shared/components/dialog/ShareModal";
import { openShare } from "../../../../../shared/utils/openShare";
import type { BankRow, DocumentRow, BusinessOwnerProfile } from "./businessOwnerDetail.data";
import { toRecipientOptions } from "./businessOwnerDetail.data";

interface BankDetailsTabProps {
  profile: BusinessOwnerProfile;
}

const BankDetailsTab = ({ profile }: BankDetailsTabProps) => {
  const [selectedDocumentKeys, setSelectedDocumentKeys] = useState<string[]>([]);
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [documentModalOpen, setDocumentModalOpen] = useState(false);

  const recipientOptions = toRecipientOptions(profile);

  const toggleKey = (keys: string[], setKeys: (value: string[]) => void, key: string) => {
    setKeys(keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key]);
  };

  const bankColumns: TableColumn<BankRow>[] = [
    { key: "accountType", header: "Bank Account Type" },
    { key: "accountName", header: "Account Name" },
    { key: "accountNumber", header: "Account Number" },
    { key: "bankName", header: "Bank Name" },
    { key: "branchIfsc", header: "Branch & IFSC" },
    {
      key: "isPrimary",
      header: "Primary",
      render: (row) => (row.isPrimary ? <span className="business-owner-detail__tag">Primary</span> : "—"),
    },
    {
      key: "proof",
      header: "Bank Proof",
      render: (row) =>
        row.proofFileUrl ? (
          <a
            href={row.proofFileUrl}
            target="_blank"
            rel="noopener noreferrer"
            download={row.proofFileName}
            className="business-owner-detail__icon-link"
            aria-label={`Download ${row.proofFileName ?? "bank proof"}`}
            title={`Download ${row.proofFileName ?? "bank proof"}`}
          >
            <DownloadIcon aria-hidden />
          </a>
        ) : (
          "—"
        ),
    },
  ];

  const documentColumns: TableColumn<DocumentRow>[] = [
    { key: "sno", header: "S.No", width: "4rem" },
    { key: "documentName", header: "Name of Document" },
    { key: "registrationNumber", header: "Registration / License No" },
    { key: "issueAuthority", header: "Issue Authority" },
    { key: "issueDate", header: "Issue Date" },
    { key: "fileName", header: "File Name" },
    {
      key: "download",
      header: "Download",
      // The uploaded file itself (it used to download a text file holding only the file name). Opens in a new tab,
      // since the file is on the API server and a cross-origin "download" attribute is ignored.
      render: (row) =>
        !row.fileAvailable ? (
          <span className="business-owner-detail__file-missing" title="This document's file is not on the server. Upload it again from Edit.">File not available</span>
        ) : row.fileUrl ? (
        <a
          href={row.fileUrl}
          target="_blank"
          rel="noopener noreferrer"
          download={row.fileName}
          className="business-owner-detail__icon-link"
          aria-label={`Download ${row.fileName}`}
          title={`Download ${row.fileName}`}
        >
          <DownloadIcon aria-hidden />
        </a>
        ) : (
          "—"
        ),
    },
  ];

  // Sends the ticked documents (all of them when none are ticked) with their download links.
  const handleSendDocuments = ({ recipients, message, channel }: ShareModalPayload) => {
    const picked = selectedDocumentKeys.length ? profile.documents.filter((row) => selectedDocumentKeys.includes(row.id)) : profile.documents;
    const lines = picked.map((row) => `- ${row.documentName}${row.registrationNumber ? ` (${row.registrationNumber})` : ""}${row.fileUrl && row.fileAvailable ? `: ${row.fileUrl}` : ""}`);
    const text = [message.trim(), `Documents of ${profile.businessLegalName}:`, ...lines].filter(Boolean).join("\n");
    const people = profile.contacts.filter((contact) => recipients.includes(contact.id)).map((contact) => ({ phone: contact.phone, email: contact.email }));
    openShare(channel, people, text, `Documents - ${profile.businessLegalName}`);
    setSelectedDocumentKeys([]);
  };

  return (
    <div className="business-owner-detail__tab-panel">
      <section className="business-owner-detail__section">
        <div className="business-owner-detail__section-header">
          <h2 className="business-owner-detail__section-title">Bank Details</h2>
          {/* the send dialog needs notifications.send (without it the dialog never opens) */}
          <Can any={["notifications.send"]}>
            <button
              type="button"
              className="business-owners-btn business-owners-btn--warning"
              onClick={() => setBankModalOpen(true)}
            >
              <MailIcon aria-hidden /> Send Bank Details
            </button>
          </Can>
        </div>
        <p className="business-owner-detail__hint">Here you can manage the banks and documents associated with the user.</p>
        <Table
          columns={bankColumns}
          data={profile.bankDetails}
          rowKey={(row) => row.id}
          emptyMessage="No bank details on file."
        />
      </section>

      <section className="business-owner-detail__section">
        <div className="business-owner-detail__section-header">
          <h2 className="business-owner-detail__section-title">User Documents</h2>
          <button
            type="button"
            className="business-owners-btn business-owners-btn--warning"
            onClick={() => setDocumentModalOpen(true)}
          >
            <MailIcon aria-hidden /> Send Documents to Contact
          </button>
        </div>
        <p className="business-owner-detail__hint">Here you can manage the documents associated with the user.</p>
        <Table
          columns={documentColumns}
          data={profile.documents}
          rowKey={(row) => row.id}
          selectable
          selectedRowKeys={selectedDocumentKeys}
          onSelectRow={(key) => toggleKey(selectedDocumentKeys, setSelectedDocumentKeys, key)}
          onSelectAll={(checked) => setSelectedDocumentKeys(checked ? profile.documents.map((row) => row.id) : [])}
          emptyMessage="No documents on file."
        />
      </section>

      {/* Real sending: pick people, channels and a template. The message carries the bank name only - never account number or IFSC. */}
      <ShareInformationModal
        open={bankModalOpen}
        onClose={() => { setBankModalOpen(false); }}
        informationType="BANK_DETAILS"
        profileId={profile.profileId}
        title="Send bank details"
      />

      <ShareModal
        open={documentModalOpen}
        title="Send Documents to Contact"
        onClose={() => setDocumentModalOpen(false)}
        onSend={handleSendDocuments}
        recipientOptions={recipientOptions}
        messagePlaceholder="Enter your message about documents"
        confirmLabel="Send Documents"
      />
    </div>
  );
};

export default BankDetailsTab;
