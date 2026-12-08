import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Check, ClipboardList, MessageSquare, User, X } from "lucide-react";
import api from "../../api/client.js";
import StatusChip from "../../components/StatusChip.jsx";
import { Avatar, EmptyState, PageHeader, TableEmpty } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { errMsg, fmtDate, fmtMonth } from "../../utils/format.js";

export default function PlanDetail() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [comment, setComment] = useState("");

  const { data: plan, isLoading, isError, error } = useQuery({
    queryKey: ["tourplan", id],
    queryFn: async () => (await api.get(`/tourplans/${id}`)).data,
  });

  const decidePlan = useMutation({
    mutationFn: ({ status, managerComment }) =>
      api.patch(`/tourplans/${id}/decision`, { status, comment: managerComment }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["tourplan", id] });
      queryClient.invalidateQueries({ queryKey: ["tourplans"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-manager"] });
      toast.success(`Tour plan ${vars.status.toLowerCase()}.`);
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (isLoading) {
    return (
      <div className="page">
        <PageHeader title="Tour Plan Details" subtitle="Loading tour plan…">
          <Link to="/manager/approvals?tab=plans" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Approvals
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

  if (isError || !plan) {
    return (
      <div className="page">
        <PageHeader title="Tour Plan Details">
          <Link to="/manager/approvals?tab=plans" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Approvals
          </Link>
        </PageHeader>
        <div className="card">
          <EmptyState
            icon={ClipboardList}
            title="Tour plan not found"
            text={isError ? errMsg(error) : "This tour plan could not be loaded."}
          >
            <Link to="/manager/approvals?tab=plans" className="btn btn-primary">
              Return to Approvals
            </Link>
          </EmptyState>
        </div>
      </div>
    );
  }

  const entries = plan.entries || [];
  const visitedCount = entries.filter((e) => e.visited).length;

  return (
    <div className="page">
      <PageHeader
        title={`Tour Plan — ${fmtMonth(plan.month)}`}
        subtitle={`Submitted by ${plan.user?.name || "Representative"}${plan.user?.territory ? ` • Area: ${plan.user.territory}` : ""}`}
      >
        <StatusChip status={plan.status} />
        <Link to="/manager/approvals?tab=plans" className="btn btn-neutral">
          <ArrowLeft aria-hidden="true" /> Back to Approvals
        </Link>
      </PageHeader>

      <div className="grid grid-main">
        <div className="stack">
          <section className="card" aria-labelledby="plan-entries-title">
            <div className="card-head ruled">
              <div>
                <h2 className="card-title" id="plan-entries-title">
                  <CalendarDays aria-hidden="true" /> Planned Visits ({entries.length})
                </h2>
                <p className="card-sub">
                  {visitedCount} of {entries.length} visits completed
                </p>
              </div>
            </div>
            <div className="table-wrap">
              <table className="table stack-sm">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Planned date</th>
                    <th>Doctor / chemist</th>
                    <th>Clinic / store</th>
                    <th>Area</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry, idx) => (
                    <tr key={entry._id || idx}>
                      <td data-label="#" className="muted num">{idx + 1}</td>
                      <td data-label="Planned date" className="strong num nowrap">{fmtDate(entry.date)}</td>
                      <td data-label="Doctor / chemist" className="lead-cell">
                        <div className="who-name">{entry.contact?.name || "Unknown Contact"}</div>
                        <div className="who-sub">
                          {[entry.contact?.type, entry.contact?.specialty].filter(Boolean).join(" • ") || "—"}
                        </div>
                      </td>
                      <td data-label="Clinic / store" className="muted">
                        {entry.contact?.clinicName || "—"}
                      </td>
                      <td data-label="Area">
                        {entry.contact?.territory ? (
                          <span className="badge badge-sq badge-ok">{entry.contact.territory}</span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td data-label="Status">
                        <StatusChip status={entry.visited ? "Visited" : "Upcoming"} />
                      </td>
                    </tr>
                  ))}
                  {entries.length === 0 && (
                    <TableEmpty
                      colSpan={6}
                      icon={ClipboardList}
                      title="No visits in this plan"
                      text="This tour plan does not contain any visit entries."
                    />
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {plan.managerComment && (
            <section className="card" aria-labelledby="plan-comment-title">
              <div className="card-head ruled">
                <h2 className="card-title" id="plan-comment-title">
                  <MessageSquare aria-hidden="true" /> Manager Comment
                </h2>
              </div>
              <div className="card-pad">
                <p style={{ whiteSpace: "pre-wrap" }}>{plan.managerComment}</p>
              </div>
            </section>
          )}
        </div>

        <div className="stack">
          <section className="card" aria-labelledby="plan-rep-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="plan-rep-title">
                <User aria-hidden="true" /> Representative
              </h2>
            </div>
            <div className="card-pad">
              <div className="who" style={{ marginBottom: 16 }}>
                <Avatar name={plan.user?.name || "?"} size="lg" />
                <div style={{ minWidth: 0 }}>
                  <div className="who-name" style={{ fontSize: 16 }}>{plan.user?.name || "Unknown"}</div>
                  <div className="who-sub">{plan.user?.email || "—"}</div>
                </div>
              </div>
              <div className="meta-row">
                <span>Employee code</span>
                <strong>{plan.user?.employeeCode || "—"}</strong>
              </div>
              <div className="meta-row">
                <span>Assigned area</span>
                <strong>{plan.user?.territory || "—"}</strong>
              </div>
              <div className="meta-row">
                <span>Plan month</span>
                <strong>{fmtMonth(plan.month)}</strong>
              </div>
              <div className="meta-row">
                <span>Submitted on</span>
                <strong>{fmtDate(plan.createdAt)}</strong>
              </div>
            </div>
          </section>

          {plan.status === "Pending" && (
            <section className="card" aria-labelledby="plan-decision-title">
              <div className="card-head ruled">
                <h2 className="card-title" id="plan-decision-title">Review Decision</h2>
              </div>
              <div className="card-pad form-stack">
                <div className="field">
                  <label className="label" htmlFor="plan-comment">
                    Comment <span className="opt">(optional)</span>
                  </label>
                  <textarea
                    id="plan-comment"
                    className="textarea"
                    rows="3"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Add feedback for the representative…"
                  />
                </div>
                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ flex: 1 }}
                    disabled={decidePlan.isPending}
                    onClick={() => decidePlan.mutate({ status: "Approved", managerComment: comment })}
                  >
                    <Check aria-hidden="true" /> Approve
                  </button>
                  <button
                    type="button"
                    className="btn btn-neutral"
                    style={{ flex: 1 }}
                    disabled={decidePlan.isPending}
                    onClick={() => decidePlan.mutate({ status: "Rejected", managerComment: comment })}
                  >
                    <X className="ico-danger" aria-hidden="true" /> Reject
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
