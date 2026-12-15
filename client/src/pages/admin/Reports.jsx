import React, { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Download, ClipboardList, Receipt, Search, ChevronRight, FileSpreadsheet, Printer } from "lucide-react";
import Pager, { usePaged } from "../../components/Pager.jsx";
import { toCSV, downloadCSV, downloadXLSX, printPDF } from "../../utils/exporters.js";
import api from "../../api/client.js";
import StatusChip from "../../components/StatusChip.jsx";
import { Avatar, PageHeader, TableEmpty, RowSkeleton, ProductInlineList } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { fmtCsvDate, fmtDate, fmtMoney, fmtTime } from "../../utils/format.js";

const TABS = [
  { key: "logs", label: "Logs", icon: ClipboardList },
  { key: "reports", label: "Reports", icon: Receipt },
];

export default function Reports() {
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") === "reports" ? "reports" : "logs";

  const [search, setSearch] = useState("");
  const [repFilter, setRepFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [terrFilter, setTerrFilter] = useState("All");

  const { data: logs = [], isLoading: l1 } = useQuery({
    queryKey: ["calllogs"],
    queryFn: async () => (await api.get("/calllogs")).data,
  });
  const { data: expenses = [], isLoading: l2 } = useQuery({
    queryKey: ["expenses"],
    queryFn: async () => (await api.get("/expenses")).data,
  });

  function switchTab(next) {
    setSearchParams({ tab: next }, { replace: true });
    setSearch("");
    setRepFilter("All");
    setStatusFilter("All");
    setFrom("");
    setTo("");
    setTerrFilter("All");
  }

  const inRange = (d) => {
    const k = fmtCsvDate(d);
    return (!from || k >= from) && (!to || k <= to);
  };

  const logReps = useMemo(() => {
    const map = new Map();
    logs.forEach((l) => {
      if (l.user?._id) map.set(l.user._id, l.user.name);
    });
    return Array.from(map.entries());
  }, [logs]);

  const territories = useMemo(() => {
    const set = new Set();
    logs.forEach((l) => l.contact?.territory && set.add(l.contact.territory));
    expenses.forEach((e) => e.user?.territory && set.add(e.user.territory));
    return Array.from(set).sort();
  }, [logs, expenses]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (repFilter !== "All" && l.user?._id !== repFilter) return false;
      if (!inRange(l.visitDate)) return false;
      if (terrFilter !== "All" && (l.contact?.territory || "") !== terrFilter) return false;
      if (!q) return true;
      const products = l.productsDiscussed?.map((p) => p.name).join(" ") || "";
      return (
        (l.user?.name || "").toLowerCase().includes(q) ||
        (l.user?.employeeCode || "").toLowerCase().includes(q) ||
        (l.contact?.name || "").toLowerCase().includes(q) ||
        (l.contact?.specialty || "").toLowerCase().includes(q) ||
        products.toLowerCase().includes(q) ||
        (l.notes || "").toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logs, search, repFilter, from, to, terrFilter]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (statusFilter !== "All" && e.status !== statusFilter) return false;
      if (!inRange(e.date)) return false;
      if (terrFilter !== "All" && (e.user?.territory || "") !== terrFilter) return false;
      if (!q) return true;
      return (
        (e.user?.name || "").toLowerCase().includes(q) ||
        (e.user?.employeeCode || "").toLowerCase().includes(q) ||
        (e.category || "").toLowerCase().includes(q) ||
        (e.description || "").toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenses, search, statusFilter, from, to, terrFilter]);

  const pagedLogs = usePaged(filteredLogs, 15);
  const pagedExpenses = usePaged(filteredExpenses, 15);

  const visitColumns = [
      { label: "Date", get: (r) => fmtCsvDate(r.visitDate) },
      { label: "Time", get: (r) => (r.visitDate ? fmtTime(r.visitDate) : "") },
      { label: "Representative Name", get: (r) => r.user?.name || "Unknown Representative" },
      { label: "Employee Code", get: (r) => r.user?.employeeCode || "" },
      { label: "Contact Name", get: (r) => r.contact?.name || "Unknown Contact" },
      { label: "Contact Type", get: (r) => r.contact?.type || "" },
      { label: "Specialty", get: (r) => r.contact?.specialty || "" },
      { label: "Territory", get: (r) => r.contact?.territory || r.user?.territory || "" },
      { label: "Products Discussed", get: (r) => r.productsDiscussed?.map((p) => p.name).filter(Boolean).join("; ") || "" },
      {
        label: "Samples Given",
        get: (r) =>
          r.samplesGiven
            ?.filter((s) => s.product)
            .map((s) => `${s.product.name} (${s.quantity})`)
            .join("; ") || "",
      },
      { label: "Units Sold", get: (r) => (r.productsSold || []).reduce((a, p) => a + (Number(p.quantity) || 0), 0) },
      { label: "Verification", get: (r) => r.verification || "Verified" },
      { label: "Notes", get: (r) => r.notes || "" },
    ];

  const expenseColumns = [
      { label: "Date", get: (r) => fmtCsvDate(r.date) },
      { label: "Representative Name", get: (r) => r.user?.name || "Unknown Representative" },
      { label: "Employee Code", get: (r) => r.user?.employeeCode || "" },
      { label: "Territory", get: (r) => r.user?.territory || "" },
      { label: "Category", get: (r) => r.category || "" },
      { label: "Description", get: (r) => r.description || "" },
      { label: "Amount (Rs.)", get: (r) => Number(r.amount || 0) },
      { label: "Status", get: (r) => r.status || "" },
      { label: "Manager Comment", get: (r) => r.managerComment || "" },
    ];

  function runExport(kind) {
    const isLogs = activeTab === "logs";
    const rows = isLogs ? filteredLogs : filteredExpenses;
    const cols = isLogs ? visitColumns : expenseColumns;
    const base = isLogs ? "visits_report" : "expenses_report";
    if (kind === "csv") downloadCSV(`${base}.csv`, toCSV(rows, cols));
    else if (kind === "xlsx") downloadXLSX(`${base}.xlsx`, rows, cols, isLogs ? "Visits" : "Expenses");
    else if (!printPDF(isLogs ? "Visit report" : "Expense report", rows, cols)) {
      toast.error("Allow pop-ups to create the PDF.");
      return;
    }
    toast.success(kind === "pdf" ? "Print dialog opened. Choose Save as PDF." : "Report exported.");
  }

  const claimedTotal = filteredExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const approvedTotal = filteredExpenses
    .filter((e) => e.status === "Approved")
    .reduce((s, e) => s + Number(e.amount || 0), 0);

  return (
    <div className="page">
      <PageHeader title="Reports & Logs" subtitle="Browse visit logs and expense reports, open full details, or export CSV.">
        {(() => {
          const off = activeTab === "logs" ? l1 || filteredLogs.length === 0 : l2 || filteredExpenses.length === 0;
          return (
            <>
              <button type="button" onClick={() => runExport("pdf")} disabled={off} className="btn btn-neutral"><Printer aria-hidden="true" /> PDF</button>
              <button type="button" onClick={() => runExport("xlsx")} disabled={off} className="btn btn-neutral"><FileSpreadsheet aria-hidden="true" /> Excel</button>
              <button type="button" onClick={() => runExport("csv")} disabled={off} className="btn btn-primary"><Download aria-hidden="true" /> Export CSV</button>
            </>
          );
        })()}
      </PageHeader>

      <section className="card">
        <div className="tabs" role="tablist" aria-label="Reports and logs view" style={{ padding: "0 12px" }}>
          {TABS.map((t) => {
            const count = t.key === "logs" ? logs.length : expenses.length;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={activeTab === t.key}
                className="tab"
                onClick={() => switchTab(t.key)}
              >
                <t.icon aria-hidden="true" /> {t.label} <span className="count">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="toolbar">
          <div className="input-group search grow">
            <Search className="lead" aria-hidden="true" />
            <input
              type="search"
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                activeTab === "logs"
                  ? "Search by rep, doctor, product or notes…"
                  : "Search by rep, category or description…"
              }
              aria-label={activeTab === "logs" ? "Search visit logs" : "Search expense reports"}
            />
          </div>

          <input type="date" className="input" style={{ width: 150 }} value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
          <input type="date" className="input" style={{ width: 150 }} value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
          {territories.length > 0 && (
            <select className="select" value={terrFilter} onChange={(e) => setTerrFilter(e.target.value)} aria-label="Filter by territory">
              <option value="All">All territories</option>
              {territories.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          )}

          {activeTab === "logs" && logReps.length > 1 && (
            <select
              className="select"
              value={repFilter}
              onChange={(e) => setRepFilter(e.target.value)}
              aria-label="Filter by representative"
            >
              <option value="All">All representatives</option>
              {logReps.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}

          {activeTab === "reports" && (
            <select
              className="select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="All">All statuses</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          )}

          <span className="spacer">
            {activeTab === "logs"
              ? `${filteredLogs.length} of ${logs.length} logs`
              : `${filteredExpenses.length} of ${expenses.length} reports • ${fmtMoney(claimedTotal)} total (${fmtMoney(approvedTotal)} approved)`}
          </span>
        </div>

        {activeTab === "logs" && (
          <div className="table-wrap" role="tabpanel">
            <table className="table stack-sm">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Representative</th>
                  <th>Contact</th>
                  <th>Products</th>
                  <th>Notes</th>
                  <th className="r">Details</th>
                </tr>
              </thead>
              <tbody>
                {l1 && <RowSkeleton colSpan={6} />}
                {!l1 &&
                  pagedLogs.slice.map((l) => {
                    const prodText = l.productsDiscussed?.map((p) => p.name).filter(Boolean).join(", ");
                    return (
                      <tr
                        key={l._id}
                        onClick={() => navigate(`/admin/reports/logs/${l._id}`)}
                        style={{ cursor: "pointer" }}
                      >
                        <td data-label="Date" className="nowrap">
                          <div className="strong num">{fmtDate(l.visitDate)}</div>
                          <div className="who-sub num">{fmtTime(l.visitDate)}</div>
                        </td>
                        <td data-label="Representative" className="lead-cell">
                          <div className="who">
                            <Avatar name={l.user?.name || "?"} size="sm" />
                            <div>
                              <div className="who-name">{l.user?.name || "Unknown Representative"}</div>
                              {l.user?.employeeCode && <div className="who-sub">{l.user.employeeCode}</div>}
                            </div>
                          </div>
                        </td>
                        <td data-label="Contact">
                          <div className="strong">{l.contact?.name || "Unknown Contact"}</div>
                          <div className="who-sub">
                            {[l.contact?.type, l.contact?.specialty].filter(Boolean).join(" • ") || "—"}
                          </div>
                        </td>
                        <td data-label="Products" style={{ maxWidth: 220 }}>
                          {prodText ? (
                            <span className="muted"><ProductInlineList products={l.productsDiscussed} /></span>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td data-label="Notes" className="muted" style={{ maxWidth: 240 }}>
                          <span
                            style={{
                              display: "block",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {l.notes || "—"}
                          </span>
                        </td>
                        <td className="r act">
                          <div className="row-actions">
                            <Link
                              to={`/admin/reports/logs/${l._id}`}
                              onClick={(ev) => ev.stopPropagation()}
                              className="btn btn-neutral btn-sm"
                            >
                              View <ChevronRight aria-hidden="true" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                {!l1 && filteredLogs.length === 0 && (
                  <TableEmpty
                    colSpan={6}
                    icon={ClipboardList}
                    title={logs.length ? "No logs match your search" : "No visit logs yet"}
                    text={
                      logs.length
                        ? "Try clearing your search or representative filter."
                        : "Visit call reports logged by representatives will appear here."
                    }
                  />
                )}
              </tbody>
            </table>
            <Pager {...pagedLogs} />
          </div>
        )}

        {activeTab === "reports" && (
          <div className="table-wrap" role="tabpanel">
            <table className="table stack-sm">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Representative</th>
                  <th>Category</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th className="r">Details</th>
                </tr>
              </thead>
              <tbody>
                {l2 && <RowSkeleton colSpan={6} />}
                {!l2 &&
                  pagedExpenses.slice.map((e) => (
                    <tr
                      key={e._id}
                      onClick={() => navigate(`/admin/reports/expenses/${e._id}`)}
                      style={{ cursor: "pointer" }}
                    >
                      <td data-label="Date" className="strong num nowrap">
                        {fmtDate(e.date)}
                      </td>
                      <td data-label="Representative" className="lead-cell">
                        <div className="who">
                          <Avatar name={e.user?.name || "?"} size="sm" />
                          <div>
                            <div className="who-name">{e.user?.name || "Unknown Representative"}</div>
                            {e.user?.employeeCode && <div className="who-sub">{e.user.employeeCode}</div>}
                          </div>
                        </div>
                      </td>
                      <td data-label="Category">
                        <div className="strong">{e.category}</div>
                        {e.description && (
                          <div
                            className="who-sub"
                            style={{
                              maxWidth: 260,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {e.description}
                          </div>
                        )}
                      </td>
                      <td data-label="Amount" className="strong num nowrap">
                        {fmtMoney(e.amount)}
                      </td>
                      <td data-label="Status">
                        <StatusChip status={e.status} />
                      </td>
                      <td className="r act">
                        <div className="row-actions">
                          <Link
                            to={`/admin/reports/expenses/${e._id}`}
                            onClick={(ev) => ev.stopPropagation()}
                            className="btn btn-neutral btn-sm"
                          >
                            View <ChevronRight aria-hidden="true" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                {!l2 && filteredExpenses.length === 0 && (
                  <TableEmpty
                    colSpan={6}
                    icon={Receipt}
                    title={expenses.length ? "No reports match your search" : "No expense reports yet"}
                    text={
                      expenses.length
                        ? "Try clearing your search or status filter."
                        : "Expense claims submitted by representatives will appear here."
                    }
                  />
                )}
              </tbody>
            </table>
            <Pager {...pagedExpenses} />
          </div>
        )}
      </section>
    </div>
  );
}
