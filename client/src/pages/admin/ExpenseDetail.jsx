import React from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, FileText, MessageSquare, Receipt, User } from "lucide-react";
import api from "../../api/client.js";
import StatusChip from "../../components/StatusChip.jsx";
import { Avatar, EmptyState, PageHeader } from "../../components/ui.jsx";
import { errMsg, fmtDate, fmtMoney, fmtTime } from "../../utils/format.js";

export default function ExpenseDetail() {
  const { id } = useParams();

  const { data: expense, isLoading, isError, error } = useQuery({
    queryKey: ["expense", id],
    queryFn: async () => (await api.get(`/expenses/${id}`)).data,
  });

  if (isLoading) {
    return (
      <div className="page">
        <PageHeader title="Expense Report Details" subtitle="Loading expense claim…">
          <Link to="/admin/reports?tab=reports" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Reports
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
        <PageHeader title="Expense Report Details">
          <Link to="/admin/reports?tab=reports" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Reports
          </Link>
        </PageHeader>
        <div className="card">
          <EmptyState
            icon={Receipt}
            title="Expense report not found"
            text={isError ? errMsg(error) : "This expense report could not be loaded."}
          >
            <Link to="/admin/reports?tab=reports" className="btn btn-primary">
              Return to Reports
            </Link>
          </EmptyState>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <PageHeader
        title="Expense Report Details"
        subtitle={`Claim for ${fmtDate(expense.date)} submitted by ${expense.user?.name || "Unknown Representative"}.`}
      >
        <StatusChip status={expense.status} />
        <Link to="/admin/reports?tab=reports" className="btn btn-neutral">
          <ArrowLeft aria-hidden="true" /> Back to Reports
        </Link>
      </PageHeader>

      <div className="grid grid-main">
        <div className="stack">
          <section className="card" aria-labelledby="expense-summary-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="expense-summary-title">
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
                <span>Approval status</span>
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

          <section className="card" aria-labelledby="expense-desc-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="expense-desc-title">
                <FileText aria-hidden="true" /> Description
              </h2>
            </div>
            <div className="card-pad">
              <p style={{ whiteSpace: "pre-wrap", color: expense.description ? "var(--text)" : "var(--text-2)" }}>
                {expense.description || "No description was provided for this expense claim."}
              </p>
            </div>
          </section>

          <section className="card" aria-labelledby="expense-comment-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="expense-comment-title">
                <MessageSquare aria-hidden="true" /> Manager Comment
              </h2>
            </div>
            <div className="card-pad">
              <p style={{ whiteSpace: "pre-wrap", color: expense.managerComment ? "var(--text)" : "var(--text-2)" }}>
                {expense.managerComment || "No manager comment recorded."}
              </p>
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="card" aria-labelledby="exp-rep-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="exp-rep-title">
                <User aria-hidden="true" /> Representative
              </h2>
            </div>
            <div className="card-pad">
              <div className="who" style={{ marginBottom: 16 }}>
                <Avatar name={expense.user?.name || "?"} size="lg" />
                <div style={{ minWidth: 0 }}>
                  <div className="who-name" style={{ fontSize: 16 }}>
                    {expense.user?.name || "Unknown Representative"}
                  </div>
                  <div className="who-sub">{expense.user?.email || "—"}</div>
                </div>
              </div>
              <div className="meta-row">
                <span>Employee code</span>
                <strong>{expense.user?.employeeCode || "—"}</strong>
              </div>
              <div className="meta-row">
                <span>Territory</span>
                <strong>{expense.user?.territory || "—"}</strong>
              </div>
            </div>
          </section>

          <section className="card" aria-labelledby="exp-meta-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="exp-meta-title">
                <CalendarDays aria-hidden="true" /> Record Information
              </h2>
            </div>
            <div className="card-pad">
              <div className="meta-row">
                <span>Expense date</span>
                <strong>{fmtDate(expense.date)}</strong>
              </div>
              <div className="meta-row">
                <span>Submitted on</span>
                <strong>
                  {fmtDate(expense.createdAt)} {expense.createdAt ? `• ${fmtTime(expense.createdAt)}` : ""}
                </strong>
              </div>
              <div className="meta-row">
                <span>Last updated</span>
                <strong>
                  {fmtDate(expense.updatedAt)} {expense.updatedAt ? `• ${fmtTime(expense.updatedAt)}` : ""}
                </strong>
              </div>
              <div className="meta-row">
                <span>Claim ID</span>
                <strong className="mono" style={{ fontSize: 12.5 }}>{expense._id}</strong>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
