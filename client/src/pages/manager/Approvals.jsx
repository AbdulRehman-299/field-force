import React from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, X, ClipboardList, Wallet, CalendarOff, CheckCircle2, ChevronRight } from "lucide-react";
import api from "../../api/client.js";
import StatusChip from "../../components/StatusChip.jsx";
import { Avatar, PageHeader, TableEmpty, RowSkeleton } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { errMsg, fmtDate, fmtMoney, fmtMonth } from "../../utils/format.js";

const TABS = [
  { key: "plans", label: "Tour Plans", icon: ClipboardList },
  { key: "expenses", label: "Expenses", icon: Wallet },
  { key: "leaves", label: "Leaves", icon: CalendarOff },
];

function ActionButtons({ onApprove, onReject, busy, viewTo }) {
  return (
    <div className="row-actions">
      {viewTo && (
        <Link to={viewTo} onClick={(ev) => ev.stopPropagation()} className="btn btn-neutral btn-sm">
          View <ChevronRight aria-hidden="true" />
        </Link>
      )}
      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={(ev) => {
          ev.stopPropagation();
          onApprove();
        }}
        disabled={busy}
      >
        <Check aria-hidden="true" /> Approve
      </button>
      <button
        type="button"
        className="btn btn-neutral btn-sm"
        onClick={(ev) => {
          ev.stopPropagation();
          onReject();
        }}
        disabled={busy}
      >
        <X className="ico-danger" aria-hidden="true" /> Reject
      </button>
    </div>
  );
}

function Person({ user }) {
  return (
    <div className="who">
      <Avatar name={user?.name} size="sm" />
      <div>
        <div className="who-name">{user?.name}</div>
        {user?.employeeCode && <div className="who-sub">{user.employeeCode}</div>}
      </div>
    </div>
  );
}

export default function Approvals() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab = tabParam === "expenses" || tabParam === "leaves" ? tabParam : "plans";
  const queryClient = useQueryClient();
  const toast = useToast();

  function switchTab(key) {
    setSearchParams({ tab: key }, { replace: true });
  }

  const { data: plans = [], isLoading: l1 } = useQuery({ queryKey: ["tourplans"], queryFn: async () => (await api.get("/tourplans")).data });
  const { data: expenses = [], isLoading: l2 } = useQuery({ queryKey: ["expenses"], queryFn: async () => (await api.get("/expenses")).data });
  const { data: leaves = [], isLoading: l3 } = useQuery({ queryKey: ["leaves"], queryFn: async () => (await api.get("/leaves")).data });

  const decidePlan = useMutation({
    mutationFn: ({ id, status }) => api.patch(`/tourplans/${id}/decision`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tourplans"] }),
  });
  const decideExpense = useMutation({
    mutationFn: ({ id, status }) => api.patch(`/expenses/${id}/decision`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["expenses"] }),
  });
  const decideLeave = useMutation({
    mutationFn: ({ id, status }) => api.patch(`/leaves/${id}/decision`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["leaves"] }),
  });

  function decide(mutation, noun, row, status) {
    mutation.mutate(
      { id: row._id, status },
      {
        onSuccess: () => toast.success(`${row.user?.name}'s ${noun} ${status.toLowerCase()}.`),
        onError: (e) => toast.error(errMsg(e)),
      }
    );
  }

  const pendingPlans = plans.filter((p) => p.status === "Pending");
  const pendingExpenses = expenses.filter((e) => e.status === "Pending");
  const pendingLeaves = leaves.filter((l) => l.status === "Pending");
  const counts = { plans: pendingPlans.length, expenses: pendingExpenses.length, leaves: pendingLeaves.length };

  return (
    <div className="page">
      <PageHeader title="Approvals" subtitle="Review and approve pending requests from your team." />

      <div className="card">
        <div className="tabs" role="tablist" aria-label="Request type" style={{ padding: "0 12px" }}>
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className="tab" onClick={() => switchTab(t.key)}>
              <t.icon aria-hidden="true" /> {t.label}
              <span className={`count ${counts[t.key] ? "alert" : ""}`}>{counts[t.key]}</span>
            </button>
          ))}
        </div>

        {tab === "plans" && (
          <div className="table-wrap" role="tabpanel">
            <table className="table stack-sm">
              <thead>
                <tr><th>Representative</th><th>Month</th><th>Entries</th><th>Status</th><th className="r">Action</th></tr>
              </thead>
              <tbody>
                {l1 && <RowSkeleton colSpan={5} />}
                {!l1 && pendingPlans.map((p) => (
                  <tr key={p._id} onClick={() => navigate(`/manager/approvals/plans/${p._id}`)} style={{ cursor: "pointer" }}>
                    <td data-label="Representative" className="lead-cell"><Person user={p.user} /></td>
                    <td data-label="Month">{fmtMonth(p.month)}</td>
                    <td data-label="Entries" className="num">{p.entries.length} visits</td>
                    <td data-label="Status"><StatusChip status={p.status} /></td>
                    <td className="r act">
                      <ActionButtons
                        viewTo={`/manager/approvals/plans/${p._id}`}
                        busy={decidePlan.isPending}
                        onApprove={() => decide(decidePlan, "tour plan", p, "Approved")}
                        onReject={() => decide(decidePlan, "tour plan", p, "Rejected")}
                      />
                    </td>
                  </tr>
                ))}
                {!l1 && pendingPlans.length === 0 && <TableEmpty colSpan={5} icon={CheckCircle2} title="No pending tour plans" text="New plans submitted by your team will show up here." />}
              </tbody>
            </table>
          </div>
        )}

        {tab === "expenses" && (
          <div className="table-wrap" role="tabpanel">
            <table className="table stack-sm">
              <thead>
                <tr><th>Representative</th><th>Date</th><th>Category</th><th>Amount</th><th className="r">Action</th></tr>
              </thead>
              <tbody>
                {l2 && <RowSkeleton colSpan={5} />}
                {!l2 && pendingExpenses.map((e) => (
                  <tr key={e._id} onClick={() => navigate(`/manager/approvals/expenses/${e._id}`)} style={{ cursor: "pointer" }}>
                    <td data-label="Representative" className="lead-cell"><Person user={e.user} /></td>
                    <td data-label="Date" className="num">{fmtDate(e.date)}</td>
                    <td data-label="Category">
                      <div className="strong">{e.category}</div>
                      {e.description && <div className="who-sub" style={{ maxWidth: 260 }}>{e.description}</div>}
                    </td>
                    <td data-label="Amount" className="strong num">{fmtMoney(e.amount)}</td>
                    <td className="r act">
                      <ActionButtons
                        viewTo={`/manager/approvals/expenses/${e._id}`}
                        busy={decideExpense.isPending}
                        onApprove={() => decide(decideExpense, "expense claim", e, "Approved")}
                        onReject={() => decide(decideExpense, "expense claim", e, "Rejected")}
                      />
                    </td>
                  </tr>
                ))}
                {!l2 && pendingExpenses.length === 0 && <TableEmpty colSpan={5} icon={CheckCircle2} title="No pending expenses" text="Expense claims waiting for a decision will show up here." />}
              </tbody>
            </table>
          </div>
        )}

        {tab === "leaves" && (
          <div className="table-wrap" role="tabpanel">
            <table className="table stack-sm">
              <thead>
                <tr><th>Representative</th><th>From</th><th>To</th><th>Reason</th><th className="r">Action</th></tr>
              </thead>
              <tbody>
                {l3 && <RowSkeleton colSpan={5} />}
                {!l3 && pendingLeaves.map((l) => (
                  <tr key={l._id}>
                    <td data-label="Representative" className="lead-cell"><Person user={l.user} /></td>
                    <td data-label="From" className="num">{fmtDate(l.fromDate)}</td>
                    <td data-label="To" className="num">{fmtDate(l.toDate)}</td>
                    <td data-label="Reason" className="muted" style={{ maxWidth: 280 }}>{l.reason || "—"}</td>
                    <td className="r act">
                      <ActionButtons busy={decideLeave.isPending} onApprove={() => decide(decideLeave, "leave request", l, "Approved")} onReject={() => decide(decideLeave, "leave request", l, "Rejected")} />
                    </td>
                  </tr>
                ))}
                {!l3 && pendingLeaves.length === 0 && <TableEmpty colSpan={5} icon={CheckCircle2} title="No pending leave requests" text="Leave requests from your team will show up here." />}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
