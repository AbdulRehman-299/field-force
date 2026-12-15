import React from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, ClipboardList, FileText, MapPin, Package, Stethoscope, User } from "lucide-react";
import api from "../../api/client.js";
import { Avatar, EmptyState, PageHeader, ProductAvatar } from "../../components/ui.jsx";
import { errMsg, fmtDate, fmtTime } from "../../utils/format.js";

export default function LogDetail() {
  const { id } = useParams();

  const { data: log, isLoading, isError, error } = useQuery({
    queryKey: ["calllog", id],
    queryFn: async () => (await api.get(`/calllogs/${id}`)).data,
  });

  if (isLoading) {
    return (
      <div className="page">
        <PageHeader title="Visit Log Details" subtitle="Loading call report…">
          <Link to="/admin/reports?tab=logs" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Logs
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

  if (isError || !log) {
    return (
      <div className="page">
        <PageHeader title="Visit Log Details">
          <Link to="/admin/reports?tab=logs" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Logs
          </Link>
        </PageHeader>
        <div className="card">
          <EmptyState
            icon={ClipboardList}
            title="Visit log not found"
            text={isError ? errMsg(error) : "This visit log could not be loaded."}
          >
            <Link to="/admin/reports?tab=logs" className="btn btn-primary">
              Return to Logs
            </Link>
          </EmptyState>
        </div>
      </div>
    );
  }

  const products = log.productsDiscussed || [];
  const samples = (log.samplesGiven || []).filter((s) => s.product);

  return (
    <div className="page">
      <PageHeader
        title="Visit Log Details"
        subtitle={`Call report logged on ${fmtDate(log.visitDate)} at ${fmtTime(log.visitDate)}.`}
      >
        <div className="date-chip">
          <CalendarDays aria-hidden="true" />
          {fmtDate(log.visitDate)}
        </div>
        <Link to="/admin/reports?tab=logs" className="btn btn-neutral">
          <ArrowLeft aria-hidden="true" /> Back to Logs
        </Link>
      </PageHeader>

      <div className="grid grid-main">
        <div className="stack">
          <section className="card" aria-labelledby="contact-card-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="contact-card-title">
                <Stethoscope aria-hidden="true" /> Contact & Location
              </h2>
              {log.contact?.type && <span className="badge badge-sq badge-ok">{log.contact.type}</span>}
            </div>
            <div className="card-pad">
              <div className="meta-row">
                <span>Contact name</span>
                <strong>{log.contact?.name || "Unknown Contact"}</strong>
              </div>
              <div className="meta-row">
                <span>Specialty</span>
                <strong>{log.contact?.specialty || "—"}</strong>
              </div>
              <div className="meta-row">
                <span>{log.contact?.type === "Chemist" ? "Store / pharmacy" : "Clinic / hospital"}</span>
                <strong>{log.contact?.clinicName || "—"}</strong>
              </div>
              <div className="meta-row">
                <span>Territory</span>
                <strong>{log.contact?.territory || "—"}</strong>
              </div>
              <div className="meta-row">
                <span>Address</span>
                <strong style={{ textAlign: "right", maxWidth: "60%" }}>{log.contact?.address || "—"}</strong>
              </div>
            </div>
          </section>

          <section className="card" aria-labelledby="products-card-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="products-card-title">
                <Package aria-hidden="true" /> Products & Samples
              </h2>
            </div>
            <div className="card-pad stack" style={{ gap: 16 }}>
              <div>
                <div className="label" style={{ marginBottom: 8 }}>Products discussed</div>
                {products.length === 0 ? (
                  <p className="muted">No products were recorded for this visit.</p>
                ) : (
                  <div className="chips">
                    {products.map((p) => (
                      <span key={p._id} className="badge badge-ok" style={{ height: "auto", padding: "4px 10px 4px 4px", gap: 8 }}>
                        <ProductAvatar product={p} size="xs" />
                        {p.name}
                        {p.category ? ` • ${p.category}` : ""}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {samples.length > 0 && (
                <div>
                  <div className="label" style={{ marginBottom: 8 }}>Samples given</div>
                  <div className="stack" style={{ gap: 8 }}>
                    {samples.map((s, idx) => (
                      <div key={s._id || idx} className="plan-entry">
                        <strong className="who" style={{ gap: 10 }}><ProductAvatar product={s.product} size="sm" />{s.product?.name}</strong>
                        <span className="badge badge-sq badge-muted">Qty: {s.quantity}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="card" aria-labelledby="notes-card-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="notes-card-title">
                <FileText aria-hidden="true" /> Discussion Notes
              </h2>
            </div>
            <div className="card-pad">
              <p style={{ whiteSpace: "pre-wrap", color: log.notes ? "var(--text)" : "var(--text-2)" }}>
                {log.notes || "No discussion notes were entered for this visit."}
              </p>
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="card" aria-labelledby="rep-card-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="rep-card-title">
                <User aria-hidden="true" /> Representative
              </h2>
            </div>
            <div className="card-pad">
              <div className="who" style={{ marginBottom: 16 }}>
                <Avatar name={log.user?.name || "?"} size="lg" />
                <div style={{ minWidth: 0 }}>
                  <div className="who-name" style={{ fontSize: 16 }}>
                    {log.user?.name || "Unknown Representative"}
                  </div>
                  <div className="who-sub">{log.user?.email || "—"}</div>
                </div>
              </div>
              <div className="meta-row">
                <span>Employee code</span>
                <strong>{log.user?.employeeCode || "—"}</strong>
              </div>
              <div className="meta-row">
                <span>Territory</span>
                <strong>{log.user?.territory || "—"}</strong>
              </div>
            </div>
          </section>

          <section className="card" aria-labelledby="meta-card-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="meta-card-title">
                <MapPin aria-hidden="true" /> Record Information
              </h2>
            </div>
            <div className="card-pad">
              <div className="meta-row">
                <span>Visit date</span>
                <strong>{fmtDate(log.visitDate)}</strong>
              </div>
              <div className="meta-row">
                <span>Visit time</span>
                <strong>{fmtTime(log.visitDate)}</strong>
              </div>
              <div className="meta-row">
                <span>Logged on</span>
                <strong>{fmtDate(log.createdAt)}</strong>
              </div>
              <div className="meta-row">
                <span>Log ID</span>
                <strong className="mono" style={{ fontSize: 12.5 }}>{log._id}</strong>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
