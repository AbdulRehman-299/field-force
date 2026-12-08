import React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, ChevronRight, ClipboardList, FileText, MessageSquare, Send } from "lucide-react";
import api from "../../api/client.js";
import StatusChip from "../../components/StatusChip.jsx";
import { EmptyState, PageHeader, TableEmpty } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { errMsg, fmtDate, fmtMonth } from "../../utils/format.js";

export default function MrPlanDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: plan, isLoading, isError, error } = useQuery({
    queryKey: ["tourplan", id],
    queryFn: async () => (await api.get(`/tourplans/${id}`)).data,
  });

  const { data: logs = [] } = useQuery({
    queryKey: ["calllogs"],
    queryFn: async () => (await api.get("/calllogs")).data,
  });

  const submitPlan = useMutation({
    mutationFn: () => api.put(`/tourplans/${id}`, { status: "Pending" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tourplan", id] });
      queryClient.invalidateQueries({ queryKey: ["tourplans"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-mr"] });
      toast.success("Tour plan sent to your manager for approval.");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (isLoading) {
    return (
      <div className="page">
        <PageHeader title="Tour Plan Details" subtitle="Loading tour plan…">
          <Link to="/mr/plan" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Tour Plans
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
          <Link to="/mr/plan" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Tour Plans
          </Link>
        </PageHeader>
        <div className="card">
          <EmptyState
            icon={ClipboardList}
            title="Tour plan not found"
            text={isError ? errMsg(error) : "This tour plan could not be loaded."}
          >
            <Link to="/mr/plan" className="btn btn-primary">
              Return to Tour Plans
            </Link>
          </EmptyState>
        </div>
      </div>
    );
  }

  const entries = plan.entries || [];
  const visitedCount = entries.filter((e) => e.visited).length;

  function findLogForEntry(entry) {
    const cid = String(entry.contact?._id || entry.contact || "");
    if (!cid) return null;
    return (
      logs.filter((l) => l.verification !== "Rejected").find(
        (l) =>
          String(l.contact?._id || l.contact) === cid &&
          (!l.tourPlan || String(l.tourPlan?._id || l.tourPlan) === String(plan._id))
      ) || logs.filter((l) => l.verification !== "Rejected").find((l) => String(l.contact?._id || l.contact) === cid)
    );
  }

  return (
    <div className="page">
      <PageHeader
        title={`Tour Plan — ${fmtMonth(plan.month)}`}
        subtitle={`${visitedCount} of ${entries.length} planned visits completed.`}
      >
        <StatusChip status={plan.status} />
        {plan.status === "Draft" && (
          <button
            type="button"
            onClick={() => submitPlan.mutate()}
            disabled={submitPlan.isPending}
            className="btn btn-primary"
          >
            <Send aria-hidden="true" /> Submit for approval
          </button>
        )}
        <Link to="/mr/plan" className="btn btn-neutral">
          <ArrowLeft aria-hidden="true" /> Back to Tour Plans
        </Link>
      </PageHeader>

      <div className="grid grid-main">
        <div className="stack">
          <section className="card" aria-labelledby="mr-plan-entries-title">
            <div className="card-head ruled">
              <div>
                <h2 className="card-title" id="mr-plan-entries-title">
                  <CalendarDays aria-hidden="true" /> Planned Visits ({entries.length})
                </h2>
                <p className="card-sub">Doctors and chemists scheduled in this tour plan</p>
              </div>
            </div>
            <div className="table-wrap">
              <table className="table stack-sm">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Planned date</th>
                    <th>Doctor / chemist</th>
                    <th>Area</th>
                    <th>Status</th>
                    <th className="r">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry, idx) => {
                    const matchedLog = entry.visited ? findLogForEntry(entry) : null;
                    const canLog = plan.status === "Approved" && !entry.visited && entry.contact?._id;
                    const targetTo = matchedLog
                      ? `/mr/visits/${matchedLog._id}`
                      : canLog
                        ? `/mr/visits/new?contactId=${entry.contact._id}&planId=${plan._id}&entryId=${entry._id}`
                        : null;

                    return (
                      <tr
                        key={entry._id || idx}
                        onClick={targetTo ? () => navigate(targetTo) : undefined}
                        style={targetTo ? { cursor: "pointer" } : undefined}
                      >
                        <td data-label="#" className="muted num">{idx + 1}</td>
                        <td data-label="Planned date" className="strong num nowrap">{fmtDate(entry.date)}</td>
                        <td data-label="Doctor / chemist" className="lead-cell">
                          <div className="who-name">{entry.contact?.name || "Unknown Contact"}</div>
                          <div className="who-sub">
                            {[entry.contact?.type, entry.contact?.specialty].filter(Boolean).join(" • ") || "—"}
                          </div>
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
                        <td className="r act">
                          <div className="row-actions">
                            {matchedLog && (
                              <Link
                                to={`/mr/visits/${matchedLog._id}`}
                                onClick={(ev) => ev.stopPropagation()}
                                className="btn btn-neutral btn-sm"
                              >
                                View <ChevronRight aria-hidden="true" />
                              </Link>
                            )}
                            {canLog && (
                              <Link
                                to={`/mr/visits/new?contactId=${entry.contact._id}&planId=${plan._id}&entryId=${entry._id}`}
                                onClick={(ev) => ev.stopPropagation()}
                                className="btn btn-primary btn-sm"
                              >
                                <FileText aria-hidden="true" /> Log visit
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {entries.length === 0 && (
                    <TableEmpty
                      colSpan={6}
                      icon={ClipboardList}
                      title="No visits in this plan"
                      text="This tour plan has no entries."
                    />
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="card" aria-labelledby="mr-plan-comment-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="mr-plan-comment-title">
                <MessageSquare aria-hidden="true" /> Manager Comment
              </h2>
            </div>
            <div className="card-pad">
              <p style={{ whiteSpace: "pre-wrap", color: plan.managerComment ? "var(--text)" : "var(--text-2)" }}>
                {plan.managerComment || "No manager comment was added for this tour plan."}
              </p>
            </div>
          </section>

          <section className="card" aria-labelledby="mr-plan-meta-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="mr-plan-meta-title">
                <ClipboardList aria-hidden="true" /> Plan Summary
              </h2>
            </div>
            <div className="card-pad">
              <div className="meta-row">
                <span>Month</span>
                <strong>{fmtMonth(plan.month)}</strong>
              </div>
              <div className="meta-row">
                <span>Status</span>
                <StatusChip status={plan.status} />
              </div>
              <div className="meta-row">
                <span>Total visits</span>
                <strong>{entries.length}</strong>
              </div>
              <div className="meta-row">
                <span>Completed</span>
                <strong>{visitedCount}</strong>
              </div>
              <div className="meta-row">
                <span>Created on</span>
                <strong>{fmtDate(plan.createdAt)}</strong>
              </div>
              <div className="meta-row">
                <span>Last updated</span>
                <strong>{fmtDate(plan.updatedAt)}</strong>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
