import React, { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  MapPin,
  TrendingUp,
  Clock,
  Award,
  FileText,
  Search,
  LogIn,
  CalendarCheck,
  Loader2,
  CalendarX2,
  ArrowRight,
  ChevronRight,
  ClipboardList,
  Package,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import api from "../../api/client.js";
import KpiCard from "../../components/KpiCard.jsx";
import AttendanceBadge from "../../components/AttendanceBadge.jsx";
import StatusChip from "../../components/StatusChip.jsx";
import { PageHeader, TableEmpty, RowSkeleton, ProductAvatar, ProductInlineList } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { errMsg, fmtCsvDate, fmtDate, fmtMonth, fmtTime, firstName } from "../../utils/format.js";
import { enqueue, isNetworkError } from "../../utils/offlineQueue.js";

function getPosition() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
    );
  });
}

export default function MrHome() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("All");

  const { data: summary, isLoading } = useQuery({
    queryKey: ["dashboard-mr"],
    queryFn: async () => (await api.get("/dashboard/mr")).data,
  });

  const { data: targetData } = useQuery({ queryKey: ["targets-mine"], queryFn: async () => (await api.get("/targets")).data });
  const { data: due = [] } = useQuery({ queryKey: ["contacts-due"], queryFn: async () => (await api.get("/contacts/due")).data });
  const myTarget = targetData?.rows?.[0];
  const { data: attStatus } = useQuery({ queryKey: ["attendance-status"], queryFn: async () => (await api.get("/attendance/status")).data });
  const { data: stockMine = [] } = useQuery({ queryKey: ["stock-mine"], queryFn: async () => (await api.get("/stock/mine")).data });

  const { data: logs = [], isLoading: logsLoading } = useQuery({
    queryKey: ["calllogs"],
    queryFn: async () => (await api.get("/calllogs")).data,
  });

  const punchIn = useMutation({
    mutationFn: async () => {
      const pos = await getPosition();
      try {
        return await api.post("/attendance/punch-in", pos || {});
      } catch (err) {
        if (isNetworkError(err)) {
          enqueue({ url: "/attendance/punch-in", payload: pos || {} });
          return { queued: true };
        }
        throw err;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dashboard-mr"] });
      queryClient.invalidateQueries({ queryKey: ["attendance-today"] });
      queryClient.invalidateQueries({ queryKey: ["attendance-mine"] });
    },
  });

  function handlePunchIn() {
    punchIn.mutate(undefined, {
      onSuccess: (res) => toast.success(res?.queued ? "You are offline. Punch-in is saved and will sync when you are back online." : "You're punched in. Have a good day in the field."),
      onError: (e) => toast.error(errMsg(e)),
    });
  }

  const allEntries = summary?.activePlan?.entries || [];
  const entries = allEntries.filter((e) =>
    e.contact?.name?.toLowerCase().includes(search.toLowerCase())
  );
  const visitedCount = allEntries.filter((e) => e.visited).length;
  const attendance = summary?.attendanceToday;
  const pct = allEntries.length ? Math.round((visitedCount / allEntries.length) * 100) : 0;

  function findLogForEntry(entry) {
    const cid = String(entry.contact?._id || entry.contact || "");
    const planId = String(summary?.activePlan?._id || "");
    if (!cid) return null;
    return (
      logs.filter((l) => l.verification !== "Rejected").find(
        (l) =>
          String(l.contact?._id || l.contact) === cid &&
          planId &&
          String(l.tourPlan?._id || l.tourPlan) === planId
      ) || logs.filter((l) => l.verification !== "Rejected").find((l) => String(l.contact?._id || l.contact) === cid)
    );
  }

  function getEntryTarget(entry) {
    if (!entry.visited && entry.contact?._id && summary?.activePlan?._id) {
      return `/mr/visits/new?contactId=${entry.contact._id}&planId=${summary.activePlan._id}&entryId=${entry._id}`;
    }
    const matched = findLogForEntry(entry);
    if (matched) return `/mr/visits/${matched._id}`;
    if (summary?.activePlan?._id) return `/mr/plan/${summary.activePlan._id}`;
    return null;
  }

  const availableMonths = useMemo(() => {
    const set = new Set();
    logs.forEach((l) => {
      const ym = fmtCsvDate(l.visitDate).slice(0, 7);
      if (ym) set.add(ym);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [logs]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return logs.filter((l) => {
      const ym = fmtCsvDate(l.visitDate).slice(0, 7);
      if (monthFilter !== "All" && ym !== monthFilter) return false;
      if (!q) return true;
      const prodNames = l.productsDiscussed?.map((p) => p.name).join(" ") || "";
      return (
        (l.contact?.name || "").toLowerCase().includes(q) ||
        (l.contact?.specialty || "").toLowerCase().includes(q) ||
        (l.contact?.territory || "").toLowerCase().includes(q) ||
        prodNames.toLowerCase().includes(q) ||
        (l.notes || "").toLowerCase().includes(q)
      );
    });
  }, [logs, historySearch, monthFilter]);

  return (
    <div className="page">
      <PageHeader
        title={`Welcome back${user?.name ? `, ${firstName(user.name)}` : ""}`}
        subtitle="Here is your field activity overview and scheduled visits."
      >
        <Link to="/mr/visits/new?unplanned=1" className="btn btn-neutral">
          <FileText aria-hidden="true" /> Log unplanned visit
        </Link>
        {!attendance?.punchIn ? (
          <button type="button" onClick={handlePunchIn} disabled={punchIn.isPending} className="btn btn-primary btn-lg">
            {punchIn.isPending ? <Loader2 className="spin" aria-hidden="true" /> : <LogIn aria-hidden="true" />}
            {punchIn.isPending ? "Punching in…" : "Punch in"}
          </button>
        ) : (
          <div className="date-chip">
            <span className="live-dot" aria-hidden="true" />
            Punched in at <strong>{fmtTime(attendance.punchIn)}</strong>
            {attStatus?.status && attStatus.status !== "On time" && <span style={{ marginLeft: 8 }}><AttendanceBadge status={attStatus.status} /></span>}
          </div>
        )}
      </PageHeader>

      {myTarget || due.length > 0 || stockMine.length > 0 ? (
        <div className="grid grid-even">
          {myTarget && myTarget.targetValue > 0 && (
            <section className="card card-pad" aria-label="Monthly target">
              <h2 className="card-title"><Award aria-hidden="true" /> Monthly sales target</h2>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>{myTarget.percent ?? 0}%</div>
              <p style={{ margin: "2px 0 8px", fontSize: 13 }}>Rs. {Number(myTarget.achievedValue).toLocaleString()} of Rs. {Number(myTarget.targetValue).toLocaleString()}</p>
              <div style={{ height: 8, borderRadius: 99, background: "var(--green-100, #e7f5f0)" }}>
                <div style={{ width: `${Math.min(100, myTarget.percent || 0)}%`, height: "100%", borderRadius: 99, background: "var(--green-600, #0c8f68)" }} />
              </div>
              <Link to="/mr/targets" className="hint" style={{ display: "inline-block", marginTop: 10, textDecoration: "underline" }}>Product-wise targets</Link>
            </section>
          )}
          {stockMine.length > 0 && (
            <section className="card card-pad" aria-label="My samples">
              <h2 className="card-title"><Package aria-hidden="true" /> My samples</h2>
              <ul style={{ listStyle: "none", padding: 0, margin: "10px 0 0", display: "grid", gap: 6 }}>
                {stockMine.slice(0, 5).map((s) => (
                  <li key={s._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13 }}><span className="who" style={{ gap: 8 }}><ProductAvatar product={s.product} size="xs" />{s.product?.name}</span><strong>{s.quantity}</strong></li>
                ))}
              </ul>
              <Link to="/mr/samples" className="hint" style={{ display: "inline-block", marginTop: 10, textDecoration: "underline" }}>View all</Link>
            </section>
          )}
          {due.length > 0 && (
            <section className="card card-pad" aria-label="Visits due">
              <h2 className="card-title"><ClipboardList aria-hidden="true" /> Visits due this month</h2>
              <ul style={{ listStyle: "none", padding: 0, margin: "10px 0 0", display: "grid", gap: 6 }}>
                {due.slice(0, 5).map((r) => (
                  <li key={r.contact._id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                    <span>{r.contact.name} <span className="badge badge-muted">Class {r.contact.classification}</span></span>
                    <strong>{r.remaining} more</strong>
                  </li>
                ))}
              </ul>
              {due.length > 5 && <p className="hint" style={{ marginTop: 8 }}>and {due.length - 5} more. See the tour plan page.</p>}
            </section>
          )}
        </div>
      ) : null}

      <div className="grid grid-kpi">
        <KpiCard label="Plan progress" value={`${visitedCount}/${allEntries.length || 0}`} sub={`${allEntries.length - visitedCount} remaining`} Icon={MapPin} loading={isLoading} />
        <KpiCard label="Visits this month" value={summary?.visitsThisMonth ?? "–"} sub="Across all doctors and chemists" Icon={TrendingUp} loading={isLoading} />
        <KpiCard
          label="Pending expenses"
          value={summary?.pendingExpenses ?? "–"}
          sub="Awaiting manager approval"
          tone={summary?.pendingExpenses > 0 ? "warn" : undefined}
          Icon={Clock}
          loading={isLoading}
        />
        <KpiCard label="Plan status" value={summary?.activePlan ? "Approved" : "None"} sub={summary?.activePlan ? fmtMonth(summary.activePlan.month) : "Create a tour plan"} Icon={Award} loading={isLoading} />
      </div>

      <section className="card" aria-labelledby="visits-title">
        <div className="card-head ruled">
          <div style={{ minWidth: 0 }}>
            <h2 className="card-title" id="visits-title">
              <CalendarCheck aria-hidden="true" /> This month's planned visits
            </h2>
            <p className="card-sub">
              Assigned doctors and chemists from your approved tour plan.
              {summary?.activePlan?._id && (
                <>
                  {" "}
                  <Link to={`/mr/plan/${summary.activePlan._id}`} className="link-more" style={{ display: "inline-flex" }}>
                    View plan details <ArrowRight aria-hidden="true" />
                  </Link>
                </>
              )}
            </p>
          </div>
          <div className="input-group search" style={{ width: 260, maxWidth: "100%" }}>
            <Search className="lead" aria-hidden="true" />
            <input type="search" className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search doctor…" aria-label="Search planned visits" />
          </div>
        </div>

        {allEntries.length > 0 && (
          <div style={{ padding: "14px 22px 0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--text-2)", marginBottom: 8 }}>
              <span>{visitedCount} of {allEntries.length} visits completed</span>
              <span className="num">{pct}%</span>
            </div>
            <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Plan completion">
              <span style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}

        <div className="table-wrap" style={{ marginTop: allEntries.length > 0 ? 14 : 0 }}>
          {entries.length === 0 ? (
            <div className="empty">
              <span className="empty-ico"><CalendarX2 /></span>
              <strong>{search ? "No visits match your search" : "No approved tour plan yet"}</strong>
              <p>{search ? "Try a different name." : "Create this month's plan and submit it. Approved visits will appear here."}</p>
              {!search && (
                <Link to="/mr/plan" className="btn btn-primary">
                  Go to tour plan <ArrowRight aria-hidden="true" />
                </Link>
              )}
            </div>
          ) : (
            <table className="table stack-sm">
              <thead>
                <tr>
                  <th>Doctor / entity</th>
                  <th>Specialty / type</th>
                  <th>Planned date</th>
                  <th>Status</th>
                  <th className="r">Action</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => {
                  const target = getEntryTarget(entry);
                  return (
                    <tr
                      key={entry._id}
                      onClick={target ? () => navigate(target) : undefined}
                      style={target ? { cursor: "pointer" } : undefined}
                    >
                      <td data-label="Doctor / entity" className="lead-cell">
                        <div className="who-name">{entry.contact?.name}</div>
                        <div className="who-sub">{entry.contact?.type}</div>
                      </td>
                      <td data-label="Specialty">{entry.contact?.specialty || "—"}</td>
                      <td data-label="Planned date" className="num">{fmtDate(entry.date)}</td>
                      <td data-label="Status"><StatusChip status={entry.visited ? "Visited" : "Upcoming"} /></td>
                      <td className="r act">
                        <div className="row-actions">
                          {target && (
                            <Link
                              to={target}
                              onClick={(ev) => ev.stopPropagation()}
                              className={`btn btn-sm ${entry.visited ? "btn-neutral" : "btn-primary"}`}
                            >
                              {entry.visited ? (
                                <>
                                  View <ChevronRight aria-hidden="true" />
                                </>
                              ) : (
                                <>
                                  <FileText aria-hidden="true" /> Log visit
                                </>
                              )}
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className="card" aria-labelledby="history-visits-title">
        <div className="card-head ruled">
          <div>
            <h2 className="card-title" id="history-visits-title">
              <ClipboardList aria-hidden="true" /> All Visit History
            </h2>
            <p className="card-sub">Every call report you have logged across all months till date.</p>
          </div>
          <Link to="/mr/plan" className="link-more">
            All tour plans <ArrowRight aria-hidden="true" />
          </Link>
        </div>

        <div className="toolbar">
          <div className="input-group search grow">
            <Search className="lead" aria-hidden="true" />
            <input
              type="search"
              className="input"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search by doctor, area, product or notes…"
              aria-label="Search visit history"
            />
          </div>
          {availableMonths.length > 0 && (
            <select
              className="select"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Filter visits by month"
            >
              <option value="All">All months</option>
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {fmtMonth(ym)}
                </option>
              ))}
            </select>
          )}
          <span className="spacer">{filteredHistory.length} of {logs.length} visits</span>
        </div>

        <div className="table-wrap">
          <table className="table stack-sm">
            <thead>
              <tr>
                <th>Date</th>
                <th>Doctor / chemist</th>
                <th>Area</th>
                <th>Products discussed</th>
                <th>Notes</th>
                <th className="r">Details</th>
              </tr>
            </thead>
            <tbody>
              {logsLoading && <RowSkeleton colSpan={6} />}
              {!logsLoading &&
                filteredHistory.map((l) => (
                  <tr
                    key={l._id}
                    onClick={() => navigate(`/mr/visits/${l._id}`)}
                    style={{ cursor: "pointer" }}
                  >
                    <td data-label="Date" className="nowrap">
                      <div className="strong num">{fmtDate(l.visitDate)}</div>
                      <div className="who-sub num">{fmtTime(l.visitDate)}</div>
                    </td>
                    <td data-label="Doctor / chemist" className="lead-cell">
                      <div className="who-name">{l.contact?.name || "Unknown Contact"}</div>
                      <div className="who-sub">
                        {[l.contact?.type, l.contact?.specialty].filter(Boolean).join(" • ") || "—"}
                      </div>
                    </td>
                    <td data-label="Area">
                      {l.contact?.territory ? (
                        <span className="badge badge-sq badge-ok">{l.contact.territory}</span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td data-label="Products" className="muted" style={{ maxWidth: 220 }}>
                      <ProductInlineList products={l.productsDiscussed} />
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
                          to={`/mr/visits/${l._id}`}
                          onClick={(ev) => ev.stopPropagation()}
                          className="btn btn-neutral btn-sm"
                        >
                          View <ChevronRight aria-hidden="true" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              {!logsLoading && filteredHistory.length === 0 && (
                <TableEmpty
                  colSpan={6}
                  icon={ClipboardList}
                  title={logs.length ? "No visits match your filters" : "No visits logged yet"}
                  text={
                    logs.length
                      ? "Try clearing your search or selecting All months."
                      : "Your completed doctor and chemist visits will appear here."
                  }
                />
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
