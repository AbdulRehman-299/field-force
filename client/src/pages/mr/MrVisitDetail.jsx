import React from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  FileText,
  MapPin,
  MessageSquare,
  Package,
  Stethoscope,
} from "lucide-react";
import api from "../../api/client.js";
import StatusChip from "../../components/StatusChip.jsx";
import { EmptyState, PageHeader, ProductAvatar } from "../../components/ui.jsx";
import { errMsg, fmtDate, fmtMonth, fmtTime } from "../../utils/format.js";

export default function MrVisitDetail() {
  const { id } = useParams();

  const { data: log, isLoading, isError, error } = useQuery({
    queryKey: ["calllog", id],
    queryFn: async () => (await api.get(`/calllogs/${id}`)).data,
  });

  const { data: plans = [] } = useQuery({
    queryKey: ["tourplans"],
    queryFn: async () => (await api.get("/tourplans")).data,
    enabled: !!log && !log.tourPlan,
  });

  if (isLoading) {
    return (
      <div className="page">
        <PageHeader title="Visit Details" subtitle="Loading visit report…">
          <Link to="/mr" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Home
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
        <PageHeader title="Visit Details">
          <Link to="/mr" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Home
          </Link>
        </PageHeader>
        <div className="card">
          <EmptyState
            icon={ClipboardList}
            title="Visit report not found"
            text={isError ? errMsg(error) : "This visit report could not be loaded."}
          >
            <Link to="/mr" className="btn btn-primary">
              Return to Home
            </Link>
          </EmptyState>
        </div>
      </div>
    );
  }

  const products = log.productsDiscussed || [];
  const samples = (log.samplesGiven || []).filter((s) => s.product);
  const sold = (log.productsSold || []).filter((s) => s.product);

  // Use linked tourPlan if present; otherwise match by visit month + contact for seeded logs
  const visitMonth = log.visitDate ? new Date(log.visitDate).toISOString().slice(0, 7) : "";
  const contactId = String(log.contact?._id || log.contact || "");
  const matchedPlan =
    log.tourPlan ||
    plans.find(
      (p) =>
        p.month === visitMonth &&
        (p.entries || []).some((e) => String(e.contact?._id || e.contact) === contactId)
    ) ||
    plans.find((p) => (p.entries || []).some((e) => String(e.contact?._id || e.contact) === contactId)) ||
    null;

  return (
    <div className="page">
      <PageHeader
        title={`Visit — ${log.contact?.name || "Visit Details"}`}
        subtitle={`Logged on ${fmtDate(log.visitDate)} at ${fmtTime(log.visitDate)}.`}
      >
        <div className="date-chip">
          <CalendarDays aria-hidden="true" />
          {fmtDate(log.visitDate)}
        </div>
        <Link to="/mr" className="btn btn-neutral">
          <ArrowLeft aria-hidden="true" /> Back to Home
        </Link>
      </PageHeader>

      {log.verification === "Rejected" && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
          <span>
            <strong>Visit rejected by your manager.</strong>{" "}
            {log.rejectReason || "No reason given."} This visit is back on your list, so please log it again.
          </span>
        </div>
      )}

      {(log.unplanned || log.jointVisit) && (
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          {log.unplanned && <span className="badge badge-muted">Unplanned visit</span>}
          {log.jointVisit && <span className="badge badge-ok">Joint visit with manager</span>}
        </div>
      )}

      <div className="grid grid-main">
        <div className="stack">
          <section className="card" aria-labelledby="mr-visit-contact-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="mr-visit-contact-title">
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

          <section className="card" aria-labelledby="mr-visit-products-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="mr-visit-products-title">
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

              {sold.length > 0 && (
                <div>
                  <div className="label" style={{ marginBottom: 8 }}>Quantity sold</div>
                  <div className="stack" style={{ gap: 8 }}>
                    {sold.map((s, idx) => (
                      <div key={s._id || idx} className="plan-entry">
                        <strong className="who" style={{ gap: 10 }}><ProductAvatar product={s.product} size="sm" />{s.product?.name}</strong>
                        <span className="badge badge-sq badge-ok">Qty: {s.quantity}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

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

          <section className="card" aria-labelledby="mr-visit-notes-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="mr-visit-notes-title">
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
          <section className="card" aria-labelledby="mr-visit-comment-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="mr-visit-comment-title">
                <MessageSquare aria-hidden="true" /> Manager Comment
              </h2>
              {matchedPlan?.status && <StatusChip status={matchedPlan.status} />}
            </div>
            <div className="card-pad stack" style={{ gap: 12 }}>
              <p style={{ whiteSpace: "pre-wrap", color: matchedPlan?.managerComment ? "var(--text)" : "var(--text-2)" }}>
                {matchedPlan?.managerComment || "No manager comment on the associated tour plan."}
              </p>
              {matchedPlan?._id && (
                <div>
                  <Link to={`/mr/plan/${matchedPlan._id}`} className="link-more">
                    View {fmtMonth(matchedPlan.month)} tour plan →
                  </Link>
                </div>
              )}
            </div>
          </section>

          {log.comments?.length > 0 && (
            <section className="card" aria-labelledby="mr-visit-feedback-title">
              <div className="card-head ruled">
                <h2 className="card-title" id="mr-visit-feedback-title"><MessageSquare aria-hidden="true" /> Manager feedback on this visit</h2>
              </div>
              <div className="card-pad stack" style={{ gap: 10 }}>
                {log.comments.map((c, i) => (
                  <div key={i}>
                    <p style={{ whiteSpace: "pre-wrap" }}>{c.text}</p>
                    <span className="hint">{c.byName} · {fmtDate(c.at)} {fmtTime(c.at)}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="card" aria-labelledby="mr-visit-meta-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="mr-visit-meta-title">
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
