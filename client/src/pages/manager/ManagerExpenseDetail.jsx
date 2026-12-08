import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Check, FileText, MessageSquare, Receipt, User, X } from "lucide-react";
import api from "../../api/client.js";
import StatusChip from "../../components/StatusChip.jsx";
import { Avatar, EmptyState, PageHeader } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { errMsg, fmtDate, fmtMoney, fmtTime } from "../../utils/format.js";

export default function ManagerExpenseDetail() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [comment, setComment] = useState("");

  const { data: expense, isLoading, isError, error } = useQuery({
    queryKey: ["expense", id],
    queryFn: async () => (await api.get(`/expenses/${id}`)).data,
  });

  const decideExpense = useMutation({
    mutationFn: ({ status, managerComment }) =>
      api.patch(`/expenses/${id}/decision`, { status, comment: managerComment }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["expense", id] });
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-manager"] });
      toast.success(`Expense claim ${vars.status.toLowerCase()}.`);
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (isLoading) {
    return (
      <div className="page">
        <PageHeader title="Expense Claim Details" subtitle="Loading expense claim…">
          <Link to="/manager/approvals?tab=expenses" className="btn btn-neutral">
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

  if (isError || !expense) {
    return (
      <div className="page">
        <PageHeader title="Expense Claim Details">
          <Link to="/manager/approvals?tab=expenses" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Approvals
          </Link>
        </PageHeader>
        <div className="card">
          <EmptyState
            icon={Receipt}
            title="Expense claim not found"
            text={isError ? errMsg(error) : "This expense claim could not be loaded."}
          >
            <Link to="/manager/approvals?tab=expenses" className="btn btn-primary">
              Return to Approvals
            </Link>
          </EmptyState>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <PageHeader
        title="Expense Claim Details"
        subtitle={`Claim for ${fmtDate(expense.date)} submitted by ${expense.user?.name || "Representative"}.`}
      >
        <StatusChip status={expense.status} />
        <Link to="/manager/approvals?tab=expenses" className="btn btn-neutral">
          <ArrowLeft aria-hidden="true" /> Back to Approvals
        </Link>
      </PageHeader>

      <div className="grid grid-main">
        <div className="stack">
          <section className="card" aria-labelledby="mgr-exp-summary">
            <div className="card-head ruled">
              <h2 className="card-title" id="mgr-exp-summary">
                <Receipt aria-hidden="true" /> Claim Summary
              </h2>
              <span className="badge badge-sq badge-muted">{expense.category}</span>
            </div>
            <div className="card-pad">
              <div className="grid grid-even" style={{ marginBottom: 16, gap: 0, border: "1px solid var(--border)", borderRadius: 12 }}>
                <div className="stat">
                  <div className="k">Claimed amount</div>
                  <div className="v" style={{ color: "var(--green-700)" }}>{fmtMoney(expense.amount)}</div>
                </div>
                <div className="stat" style={{ borderLeft: "1px solid var(--border)" }}>
                  <div className="k">Expense date</div>
                  <div className="v" style={{ fontSize: 22 }}>{fmtDate(expense.date)}</div>
                </div>
              </div>
              <div className="meta-row">
                <span>Category</span>
                <strong>{expense.category}</strong>
              </div>
              <div className="meta-row">
                <span>Status</span>
                <StatusChip status={expense.status} />
              </div>
            </div>
          </section>

          {(expense.receiptImage || expense.overLimit || expense.distanceKm) && (
            <section className="card" aria-label="Receipt and limits">
              <div className="card-head ruled">
                <h2 className="card-title"><FileText aria-hidden="true" /> Receipt and checks</h2>
                {expense.overLimit && <span className="badge badge-warn">Over limit</span>}
              </div>
              <div className="card-pad stack" style={{ gap: 10 }}>
                {expense.limitNote && <p className="hint">{expense.limitNote}</p>}
                {expense.distanceKm ? <p className="hint">Distance claimed: {expense.distanceKm} km</p> : null}
                {expense.receiptImage && (
                  <a href={expense.receiptImage} target="_blank" rel="noreferrer">
                    <img src={expense.receiptImage} alt="Expense receipt" style={{ maxWidth: "100%", maxHeight: 360, borderRadius: 8, border: "1px solid var(--border)" }} />
                  </a>
                )}
              </div>
            </section>
          )}

          <section className="card" aria-labelledby="mgr-exp-desc">
            <div className="card-head ruled">
              <h2 className="card-title" id="mgr-exp-desc">
                <FileText aria-hidden="true" /> Description
              </h2>
            </div>
            <div className="card-pad">
              <p style={{ whiteSpace: "pre-wrap", color: expense.description ? "var(--text)" : "var(--text-2)" }}>
                {expense.description || "No description was provided for this claim."}
              </p>
            </div>
          </section>

          {expense.managerComment && (
            <section className="card" aria-labelledby="mgr-exp-comment">
              <div className="card-head ruled">
                <h2 className="card-title" id="mgr-exp-comment">
                  <MessageSquare aria-hidden="true" /> Manager Comment
                </h2>
              </div>
              <div className="card-pad">
                <p style={{ whiteSpace: "pre-wrap" }}>{expense.managerComment}</p>
              </div>
            </section>
          )}
        </div>

        <div className="stack">
          <section className="card" aria-labelledby="mgr-exp-rep">
            <div className="card-head ruled">
              <h2 className="card-title" id="mgr-exp-rep">
                <User aria-hidden="true" /> Representative
              </h2>
            </div>
            <div className="card-pad">
              <div className="who" style={{ marginBottom: 16 }}>
                <Avatar name={expense.user?.name || "?"} size="lg" />
                <div style={{ minWidth: 0 }}>
                  <div className="who-name" style={{ fontSize: 16 }}>{expense.user?.name || "Unknown"}</div>
                  <div className="who-sub">{expense.user?.email || "—"}</div>
                </div>
              </div>
              <div className="meta-row">
                <span>Employee code</span>
                <strong>{expense.user?.employeeCode || "—"}</strong>
              </div>
              <div className="meta-row">
                <span>Assigned area</span>
                <strong>{expense.user?.territory || "—"}</strong>
              </div>
              <div className="meta-row">
                <span>Submitted on</span>
                <strong>
                  <CalendarDays style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 6, color: "var(--green-700)" }} aria-hidden="true" />
                  {fmtDate(expense.createdAt)} {expense.createdAt ? `• ${fmtTime(expense.createdAt)}` : ""}
                </strong>
              </div>
            </div>
          </section>

          {expense.status === "Pending" && (
            <section className="card" aria-labelledby="mgr-exp-decision">
              <div className="card-head ruled">
                <h2 className="card-title" id="mgr-exp-decision">Review Decision</h2>
              </div>
              <div className="card-pad form-stack">
                <div className="field">
                  <label className="label" htmlFor="exp-comment">
                    Comment <span className="opt">(optional)</span>
                  </label>
                  <textarea
                    id="exp-comment"
                    className="textarea"
                    rows="3"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Add a note for the representative…"
                  />
                </div>
                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ flex: 1 }}
                    disabled={decideExpense.isPending}
                    onClick={() => decideExpense.mutate({ status: "Approved", managerComment: comment })}
                  >
                    <Check aria-hidden="true" /> Approve
                  </button>
                  <button
                    type="button"
                    className="btn btn-neutral"
                    style={{ flex: 1 }}
                    disabled={decideExpense.isPending}
                    onClick={() => decideExpense.mutate({ status: "Rejected", managerComment: comment })}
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
