import React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight, ClipboardList, MapPin, Pill, Stethoscope } from "lucide-react";
import api from "../../api/client.js";
import LahoreMap from "../../components/LahoreMap.jsx";
import { Avatar, EmptyState, PageHeader, TableEmpty } from "../../components/ui.jsx";
import { errMsg, fmtDate, fmtTime } from "../../utils/format.js";

export default function ContactDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["contact-detail", id],
    queryFn: async () => (await api.get(`/contacts/${id}`)).data,
  });

  if (isLoading) {
    return (
      <div className="page">
        <PageHeader title="Contact Details" subtitle="Loading master data record…">
          <Link to="/admin/master-data" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Master Data
          </Link>
        </PageHeader>
        <div className="card card-pad stack">
          <span className="skeleton" style={{ width: "40%", height: 22 }} />
          <span className="skeleton" style={{ width: "75%", height: 16 }} />
          <span className="skeleton" style={{ width: "60%", height: 16 }} />
        </div>
      </div>
    );
  }

  if (isError || !data?.contact) {
    return (
      <div className="page">
        <PageHeader title="Contact Details">
          <Link to="/admin/master-data" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Master Data
          </Link>
        </PageHeader>
        <div className="card">
          <EmptyState
            icon={Stethoscope}
            title="Record not found"
            text={isError ? errMsg(error) : "This contact could not be loaded."}
          >
            <Link to="/admin/master-data" className="btn btn-primary">
              Return to Master Data
            </Link>
          </EmptyState>
        </div>
      </div>
    );
  }

  const { contact, visits = [] } = data;
  const Icon = contact.type === "Chemist" ? Pill : Stethoscope;
  const hasCoords = Boolean(contact.latitude && contact.longitude);

  return (
    <div className="page">
      <PageHeader
        title={contact.name}
        subtitle={[contact.type, contact.specialty, contact.territory].filter(Boolean).join(" • ")}
      >
        <span className="badge badge-sq badge-ok">{contact.type}</span>
        <Link to={`/admin/master-data?tab=${contact.type}`} className="btn btn-neutral">
          <ArrowLeft aria-hidden="true" /> Back to {contact.type}s
        </Link>
      </PageHeader>

      <div className="grid grid-main">
        <section className="card" aria-labelledby="contact-info-title">
          <div className="card-head ruled">
            <h2 className="card-title" id="contact-info-title">
              <Icon aria-hidden="true" /> {contact.type} Information
            </h2>
          </div>
          <div className="card-pad">
            <div className="meta-row">
              <span>Name</span>
              <strong>{contact.name}</strong>
            </div>
            <div className="meta-row">
              <span>Type</span>
              <strong>{contact.type}</strong>
            </div>
            {contact.type === "Doctor" && (
              <div className="meta-row">
                <span>Specialty</span>
                <strong>{contact.specialty || "—"}</strong>
              </div>
            )}
            <div className="meta-row">
              <span>{contact.type === "Chemist" ? "Store / pharmacy name" : "Clinic / hospital"}</span>
              <strong>{contact.clinicName || "—"}</strong>
            </div>
            <div className="meta-row">
              <span>Territory / area</span>
              <strong>{contact.territory || "—"}</strong>
            </div>
            <div className="meta-row">
              <span>Address</span>
              <strong style={{ textAlign: "right", maxWidth: "60%" }}>{contact.address || "—"}</strong>
            </div>
            <div className="meta-row">
              <span>Coordinates</span>
              <strong className="mono">
                {hasCoords ? `${contact.latitude}, ${contact.longitude}` : "Not set"}
              </strong>
            </div>
            <div className="meta-row">
              <span>Added on</span>
              <strong>{fmtDate(contact.createdAt)}</strong>
            </div>
          </div>
        </section>

        <section className="card" aria-labelledby="contact-map-title">
          <div className="card-head ruled">
            <h2 className="card-title" id="contact-map-title">
              <MapPin aria-hidden="true" /> Location on Map
            </h2>
          </div>
          <div className="card-pad">
            {hasCoords ? (
              <LahoreMap
                contacts={[contact]}
                height="300px"
                center={[contact.latitude, contact.longitude]}
                zoom={14}
              />
            ) : (
              <EmptyState
                icon={MapPin}
                title="No coordinates saved"
                text="Latitude and longitude were not provided for this record."
              />
            )}
          </div>
        </section>
      </div>

      <section className="card" aria-labelledby="contact-visits-title">
        <div className="card-head ruled">
          <div>
            <h2 className="card-title" id="contact-visits-title">
              <ClipboardList aria-hidden="true" /> Visit History ({visits.length})
            </h2>
            <p className="card-sub">Call reports logged for this {contact.type.toLowerCase()}</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead>
              <tr>
                <th>Date</th>
                <th>Representative</th>
                <th>Products discussed</th>
                <th>Notes</th>
                <th className="r">Details</th>
              </tr>
            </thead>
            <tbody>
              {visits.map((v) => (
                <tr
                  key={v._id}
                  onClick={() => navigate(`/admin/reports/logs/${v._id}`)}
                  style={{ cursor: "pointer" }}
                >
                  <td data-label="Date" className="nowrap">
                    <div className="strong num">{fmtDate(v.visitDate)}</div>
                    <div className="who-sub num">{fmtTime(v.visitDate)}</div>
                  </td>
                  <td data-label="Representative" className="lead-cell">
                    <div className="who">
                      <Avatar name={v.user?.name || "?"} size="sm" />
                      <div>
                        <div className="who-name">{v.user?.name || "Unknown Representative"}</div>
                        {v.user?.employeeCode && <div className="who-sub">{v.user.employeeCode}</div>}
                      </div>
                    </div>
                  </td>
                  <td data-label="Products" className="muted" style={{ maxWidth: 240 }}>
                    {v.productsDiscussed?.map((p) => p.name).filter(Boolean).join(", ") || "—"}
                  </td>
                  <td data-label="Notes" className="muted" style={{ maxWidth: 260 }}>
                    <span
                      style={{
                        display: "block",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {v.notes || "—"}
                    </span>
                  </td>
                  <td className="r act">
                    <Link
                      to={`/admin/reports/logs/${v._id}`}
                      onClick={(ev) => ev.stopPropagation()}
                      className="btn btn-neutral btn-sm"
                    >
                      View <ChevronRight aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              ))}
              {visits.length === 0 && (
                <TableEmpty
                  colSpan={5}
                  icon={ClipboardList}
                  title="No visits logged yet"
                  text={`No representative call reports have been logged for ${contact.name} yet.`}
                />
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
