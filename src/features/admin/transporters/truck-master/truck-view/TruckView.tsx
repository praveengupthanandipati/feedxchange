import type { ReactNode } from "react";
import { isNotFoundError } from "../../../../../core/api/isNotFoundError";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeftIcon, PenLineIcon } from "../../../../../shared/components/icon";
import { formatCapacity, useGetTruckDetailsByIdQuery } from "../../../../../core/store/trucksApi";
import "../../../usermanagement/businessowners/BusinessView/BusinessOwnerDetail.scss";
import "../trucks-list/Trucks.scss";

import Can from "../../../../../core/auth/Can";

interface DetailFieldProps {
  label: string;
  value: ReactNode;
}

const DetailField = ({ label, value }: DetailFieldProps) => (
  <div className="business-owner-detail-field">
    <span className="business-owner-detail-field__label">{label}</span>
    <p className="business-owner-detail-field__value">{value || "N/A"}</p>
  </div>
);

const TruckView = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: truck, isLoading, error } = useGetTruckDetailsByIdQuery(id ?? "", { skip: !id });

  if (!truck) {
    // A real 404 means the truck doesn't exist; any other failure is a load error (no raw backend data shown).
    const notFound = !error || isNotFoundError(error);

    return (
      <div className="business-owner-detail">
        <Link to="/admin/truck-management/transporters/truck-master" className="business-owner-detail__back">
          <ArrowLeftIcon aria-hidden /> Back to Trucks List
        </Link>
        <div className="business-owner-detail__card">
          <p>
            {isLoading
              ? "Loading truck…"
              : notFound
                ? `No truck found for id "${id}".`
                : "Could not load this truck. Please try again."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="business-owner-detail">
      <Link to="/admin/truck-management/transporters/truck-master" className="business-owner-detail__back">
        <ArrowLeftIcon aria-hidden /> Back to Trucks List
      </Link>

      <div className="business-owner-detail__card">
        <div className="business-owner-detail__header">
          <div>
            <h1>{truck.truckNumber}</h1>
          </div>
          <div className="business-owner-detail__header-actions">
            <Can any={["truck-master.manage"]}>
              <button
                type="button"
                className="trucks-btn trucks-btn--outline"
                onClick={() => navigate(`/admin/truck-management/transporters/truck-master/new?id=${truck.truckId}`)}
              >
                <PenLineIcon aria-hidden /> Edit
              </button>
            </Can>
          </div>
        </div>

        <div className="business-owner-detail__main">
          <section className="business-owner-detail__section">
            <h2 className="business-owner-detail__section-title">Truck Identification</h2>
            <div className="business-owner-detail__grid">
              <DetailField label="Truck Number" value={truck.truckNumber} />
              <DetailField label="Truck Type" value={truck.truckType} />
              <DetailField label="Status" value={truck.status} />
            </div>
          </section>

          <section className="business-owner-detail__section">
            <h2 className="business-owner-detail__section-title">Vehicle Specifications</h2>
            <div className="business-owner-detail__grid">
              <DetailField label="Make" value={truck.make} />
              <DetailField label="Model" value={truck.model} />
              <DetailField label="Year of Manufacture" value={truck.manufactureYear} />
              <DetailField label="Capacity" value={formatCapacity(truck)} />
              <DetailField label="Fuel Type" value={truck.fuelType} />
              <DetailField
                label="Tracking URL"
                value={
                  truck.trackingUrl ? (
                    <a href={truck.trackingUrl} target="_blank" rel="noopener noreferrer">
                      {truck.trackingUrl}
                    </a>
                  ) : null
                }
              />
            </div>
          </section>

          <section className="business-owner-detail__section">
            <h2 className="business-owner-detail__section-title">Ownership</h2>
            <div className="business-owner-detail__grid">
              <DetailField label="Ownership Type" value={truck.ownershipType} />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default TruckView;
