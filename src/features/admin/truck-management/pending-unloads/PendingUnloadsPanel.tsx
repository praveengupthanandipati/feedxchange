import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRightIcon, TruckIcon } from "../../../../shared/components/icon";
import { useGetPendingUnloadsQuery, type PendingUnload } from "../../../../core/store/contractTrucksApi";
import "./PendingUnloadsPanel.scss";

const UPDATE_TRUCK_STATUS = "/admin/truck-management/open-pending-contracts/update-truck-status";
const SHOWN = 5;

/** "10-12-2026" in local time, from a UTC timestamp. */
const day = (utc: string | null): string => {
  if (!utc) return "—";
  const d = new Date(/(z|[+-]\d\d:?\d\d)$/i.test(utc) ? utc : `${utc}Z`);
  if (Number.isNaN(d.getTime())) return "—";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()}`;
};

const parties = (row: PendingUnload) => [row.sellerName, row.buyerName].filter(Boolean).join(" → ");

/**
 * Actionable on the dashboards: Loaded trucks still waiting to be marked Unloaded, for the caller's contracts as seller or buyer and the
 * trucks it transports (every contract for platform users). Each row opens Update Truck Status for its contract. Hidden when none.
 *
 * @param profileId only this business / transporter (the profile a dashboard shows); omitted = everything the user may see.
 */
const PendingUnloadsPanel = ({ profileId }: { profileId?: number | null }) => {
  const [expanded, setExpanded] = useState(false);
  const { data } = useGetPendingUnloadsQuery(profileId ? { profileId } : undefined, { refetchOnMountOrArgChange: 60 });
  const rows = data ?? [];
  if (rows.length === 0) return null;

  const visible = expanded ? rows : rows.slice(0, SHOWN);
  return (
    <section className="pending-unloads" aria-labelledby="pending-unloads-title">
      <header className="pending-unloads__head">
        <span className="pending-unloads__icon" aria-hidden>
          <TruckIcon />
        </span>
        <div>
          <h2 id="pending-unloads-title" className="pending-unloads__title">
            Pending UNLOADED status <span className="pending-unloads__count">{rows.length}</span>
          </h2>
          <p className="pending-unloads__sub">Loaded trucks waiting to be marked Unloaded with the unloading date and quantity.</p>
        </div>
      </header>

      <div className="pending-unloads__table-wrap">
        <table className="pending-unloads__table">
          <thead>
            <tr>
              <th scope="col">Contract</th>
              <th scope="col">Truck</th>
              <th scope="col">Seller → Buyer</th>
              <th scope="col">Transporter</th>
              <th scope="col" className="is-num">
                Qty (MT)
              </th>
              <th scope="col">Loaded on</th>
              <th scope="col">You are</th>
              <th scope="col">
                <span className="visually-hidden">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.contractDispatchId}>
                <td>
                  <strong>{row.contractNumber}</strong>
                  {row.commodity && <small>{row.commodity}</small>}
                </td>
                <td>{row.truckNumber || "—"}</td>
                <td>{parties(row) || "—"}</td>
                <td>{row.transporterName || "—"}</td>
                <td className="is-num">{row.quantityMT}</td>
                <td>{day(row.loadedOn)}</td>
                <td>{row.role}</td>
                <td>
                  <Link
                    className="pending-unloads__go"
                    to={`${UPDATE_TRUCK_STATUS}?contract=${encodeURIComponent(row.contractNumber)}`}
                    title={`Mark truck ${row.truckNumber} Unloaded`}
                  >
                    Update <ArrowRightIcon aria-hidden />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {rows.length > SHOWN && (
        <button type="button" className="pending-unloads__more" onClick={() => setExpanded((value) => !value)}>
          {expanded ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
    </section>
  );
};

export default PendingUnloadsPanel;
