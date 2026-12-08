import React, { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Users, TrendingUp, Clock, CheckCircle2, BarChart3, ListChecks, CalendarDays, ArrowRight, Check, X, Activity, ArrowUpRight, ArrowDownRight, UserCheck, ChevronRight } from "lucide-react";
import api from "../../api/client.js";
import KpiCard from "../../components/KpiCard.jsx";
import StatusChip from "../../components/StatusChip.jsx";
import BarChart from "../../components/charts/BarChart.jsx";
import { Avatar, PageHeader, EmptyState, TableEmpty, RowSkeleton } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { errMsg, fmtMonth, fmtTime, monthRangeLabel, startOfWeek, timeAgo } from "../../utils/format.js";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function dayIndex(date, weekStart) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return Math.round((d - weekStart) / 86400000);
}

export default function ManagerDashboard() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ["dashboard-manager"],
    queryFn: async () => (await api.get("/dashboard/manager")).data,
  });

  const { data: attendance = [], isLoading: attLoading } = useQuery({
    queryKey: ["team-attendance"],
    queryFn: async () => (await api.get("/attendance")).data,
  });

  const { data: plans = [], isLoading: plansLoading } = useQuery({ queryKey: ["tourplans"], queryFn: async () => (await api.get("/tourplans")).data });
  const { data: logs = [] } = useQuery({ queryKey: ["calllogs"], queryFn: async () => (await api.get("/calllogs")).data });
  const { data: expenses = [] } = useQuery({ queryKey: ["expenses"], queryFn: async () => (await api.get("/expenses")).data });

  const decidePlan = useMutation({
    mutationFn: ({ id, status }) => api.patch(`/tourplans/${id}/decision`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tourplans"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-manager"] });
    },
  });

  function decide(plan, status) {
    decidePlan.mutate(
      { id: plan._id, status },
      {
        onSuccess: () => toast.success(`${plan.user?.name}'s tour plan ${status.toLowerCase()}.`),
        onError: (e) => toast.error(errMsg(e)),
      }
    );
  }

  /* Planned (approved + pending plan entries) vs completed (logged visits), Mon–Sun this week. */
  const weekData = useMemo(() => {
    const ws = startOfWeek();
    const planned = Array(7).fill(0);
    const done = Array(7).fill(0);
    plans
      .filter((p) => p.status === "Approved" || p.status === "Pending")
      .forEach((p) =>
        (p.entries || []).forEach((e) => {
          const i = dayIndex(e.date, ws);
          if (i >= 0 && i < 7) planned[i]++;
        })
      );
    logs.forEach((l) => {
      const i = dayIndex(l.visitDate, ws);
      if (i >= 0 && i < 7) done[i]++;
    });
    return DAYS.map((label, i) => ({ label, planned: planned[i], completed: done[i] }));
  }, [plans, logs]);

  /* Month-over-month change in logged visits. */
  const visitTrend = useMemo(() => {
    const now = new Date();
    const thisStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const cur = logs.filter((l) => new Date(l.visitDate) >= thisStart).length;
    const prev = logs.filter((l) => new Date(l.visitDate) >= lastStart && new Date(l.visitDate) < thisStart).length;
    if (!prev) return null;
    const pct = Math.round(((cur - prev) / prev) * 100);
    return { pct: Math.abs(pct), up: pct >= 0, flat: pct === 0 };
  }, [logs]);

  /* One merged feed from visits, expense claims and tour plans. */
  const activity = useMemo(() => {
    const items = [];
    logs.slice(0, 20).forEach((l) => items.push({ id: `l${l._id}`, who: l.user?.name, text: `Completed a visit at ${l.contact?.name || "a contact"}`, at: l.visitDate }));
    expenses.slice(0, 20).forEach((x) => items.push({ id: `x${x._id}`, who: x.user?.name, text: `Submitted an expense of Rs. ${Number(x.amount).toLocaleString()}`, at: x.createdAt || x.date }));
    plans.slice(0, 20).forEach((p) => {
      const verb = p.status === "Pending" ? "Submitted the" : p.status === "Draft" ? "Updated the" : `Had the`;
      const tail = p.status === "Approved" || p.status === "Rejected" ? ` ${p.status.toLowerCase()}` : "";
      items.push({ id: `p${p._id}`, who: p.user?.name, text: `${verb} ${fmtMonth(p.month)} tour plan${tail}`, at: p.updatedAt || p.createdAt });
    });
    return items
      .filter((i) => i.who && i.at)
      .sort((a, b) => new Date(b.at) - new Date(a.at))
      .slice(0, 5);
  }, [logs, expenses, plans]);

  const pendingPlans = plans.filter((p) => p.status === "Pending");
  const teamSize = summary?.teamSize ?? 0;
  const rate = teamSize ? Math.round(((summary?.punchedInToday ?? 0) / teamSize) * 100) : 0;
  const pendingTotal = (summary?.pendingPlans ?? 0) + (summary?.pendingExpenses ?? 0);

  return (
    <div className="page">
      <PageHeader title="Manager Dashboard" subtitle="Track your team's field activity and performance.">
        <div className="date-chip" aria-label="Reporting period">
          <CalendarDays aria-hidden="true" />
          {monthRangeLabel()}
        </div>
      </PageHeader>

      <div className="grid grid-kpi">
        <KpiCard label="Team Size" value={teamSize} sub="Active representatives" Icon={Users} loading={summaryLoading} />
        <KpiCard
          label="Visits This Month"
          value={summary?.totalVisitsThisMonth ?? "–"}
          Icon={TrendingUp}
          loading={summaryLoading}
          tone={visitTrend && !visitTrend.flat ? (visitTrend.up ? "up" : "down") : undefined}
          TrendIcon={visitTrend && !visitTrend.flat ? (visitTrend.up ? ArrowUpRight : ArrowDownRight) : undefined}
          trend={visitTrend && !visitTrend.flat ? `${visitTrend.pct}%` : undefined}
          sub={visitTrend ? (visitTrend.flat ? "Same as last month" : "vs last month") : "Team-wide"}
        />
        <KpiCard
          label="Pending Approvals"
          value={pendingTotal}
          Icon={Clock}
          loading={summaryLoading}
          tone={pendingTotal ? "warn" : undefined}
          sub={`${summary?.pendingPlans ?? 0} plans, ${summary?.pendingExpenses ?? 0} expenses`}
        />
        <KpiCard
          label="Punched In Today"
          value={`${summary?.punchedInToday ?? 0}/${teamSize}`}
          Icon={CheckCircle2}
          loading={summaryLoading}
          sub={`${rate}% attendance rate`}
        />
      </div>

      <div className="grid grid-main">
        <section className="card" aria-labelledby="visits-title">
          <div className="card-head">
            <div>
              <h2 className="card-title" id="visits-title">
                <BarChart3 aria-hidden="true" /> Visits overview
              </h2>
              <p className="card-sub">Planned vs completed visits, this week</p>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
              <Link to="/manager/team" className="link-more">
                View details <ArrowRight aria-hidden="true" />
              </Link>
              <div className="legend">
                <span><i style={{ background: "#087F5B" }} />Planned</span>
                <span><i style={{ background: "#8ED1BB" }} />Completed</span>
              </div>
            </div>
          </div>
          <BarChart
            data={weekData}
            series={[
              { key: "planned", label: "Planned", color: "#087F5B" },
              { key: "completed", label: "Completed", color: "#8ED1BB" },
            ]}
            height={330}
            ariaLabel="Planned versus completed visits for each day of this week"
            emptyText="No visits planned or logged this week yet."
          />
        </section>

        <section className="card" aria-labelledby="activity-title" style={{ display: "flex", flexDirection: "column" }}>
          <div className="card-head">
            <h2 className="card-title" id="activity-title">
              <Activity aria-hidden="true" /> Team activity
            </h2>
            <Link to="/manager/team" className="link-more">
              View all <ArrowRight aria-hidden="true" />
            </Link>
          </div>
          {activity.length === 0 ? (
            <EmptyState icon={Activity} title="No activity yet" text="Visits, expense claims and tour plans from your team will appear here." />
          ) : (
            <div className="feed">
              {activity.map((a) => (
                <div className="feed-item" key={a.id}>
                  <Avatar name={a.who} />
                  <div className="feed-text">
                    <strong>{a.who}</strong>
                    <span>{a.text}</span>
                  </div>
                  <span className="feed-time">{timeAgo(a.at)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card" aria-labelledby="requests-title">
        <div className="card-head ruled">
          <h2 className="card-title" id="requests-title">
            <ListChecks aria-hidden="true" /> Recent tour requests
          </h2>
          <Link to="/manager/approvals" className="link-more">
            View all <ArrowRight aria-hidden="true" />
          </Link>
        </div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead>
              <tr>
                <th>#</th>
                <th>Representative</th>
                <th>Month</th>
                <th>Visits</th>
                <th>Status</th>
                <th className="r">Action</th>
              </tr>
            </thead>
            <tbody>
              {plansLoading && <RowSkeleton colSpan={6} />}
              {!plansLoading &&
                pendingPlans.slice(0, 5).map((p, i) => (
                  <tr key={p._id} onClick={() => navigate(`/manager/approvals/plans/${p._id}`)} style={{ cursor: "pointer" }}>
                    <td data-label="#" className="muted num">{i + 1}</td>
                    <td data-label="Representative" className="lead-cell">
                      <div className="who">
                        <Avatar name={p.user?.name} size="sm" />
                        <div>
                          <div className="who-name">{p.user?.name}</div>
                          {p.user?.employeeCode && <div className="who-sub">{p.user.employeeCode}</div>}
                        </div>
                      </div>
                    </td>
                    <td data-label="Month">{fmtMonth(p.month)}</td>
                    <td data-label="Visits" className="num">{p.entries.length} planned</td>
                    <td data-label="Status"><StatusChip status={p.status} /></td>
                    <td className="r act">
                      <div className="row-actions">
                        <Link to={`/manager/approvals/plans/${p._id}`} onClick={(ev) => ev.stopPropagation()} className="btn btn-neutral btn-sm">
                          View <ChevronRight aria-hidden="true" />
                        </Link>
                        <button type="button" className="btn btn-primary btn-sm" disabled={decidePlan.isPending} onClick={(ev) => { ev.stopPropagation(); decide(p, "Approved"); }}>
                          <Check aria-hidden="true" /> Approve
                        </button>
                        <button type="button" className="btn btn-neutral btn-sm" disabled={decidePlan.isPending} onClick={(ev) => { ev.stopPropagation(); decide(p, "Rejected"); }}>
                          <X className="ico-danger" aria-hidden="true" /> Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              {!plansLoading && pendingPlans.length === 0 && (
                <TableEmpty colSpan={6} icon={CheckCircle2} title="You're all caught up" text="There are no tour plans waiting for your approval." />
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" aria-labelledby="attendance-title">
        <div className="card-head ruled">
          <div>
            <h2 className="card-title" id="attendance-title">
              <UserCheck aria-hidden="true" /> Today's attendance
            </h2>
            <p className="card-sub">
              {summary ? `${summary.punchedInToday} of ${teamSize} representatives have punched in` : "Loading attendance…"}
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead>
              <tr>
                <th>Representative</th>
                <th>Punch in</th>
                <th>Punch out</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {attLoading && <RowSkeleton colSpan={4} />}
              {attendance.map((a) => {
                const inn = a.record?.punchIn;
                const out = a.record?.punchOut;
                return (
                  <tr key={a.user._id}>
                    <td data-label="Representative" className="lead-cell">
                      <div className="who">
                        <Avatar name={a.user.name} size="sm" />
                        <div>
                          <div className="who-name">{a.user.name}</div>
                          <div className="who-sub">{a.user.employeeCode}</div>
                        </div>
                      </div>
                    </td>
                    <td data-label="Punch in" className="num">{inn ? fmtTime(inn) : "—"}</td>
                    <td data-label="Punch out" className="num">{out ? fmtTime(out) : "—"}</td>
                    <td data-label="Status">
                      {!inn ? (
                        <span className="badge badge-muted">Not punched in</span>
                      ) : out ? (
                        <span className="badge badge-ok">Day complete</span>
                      ) : (
                        <span className="badge badge-ok"><span className="live-dot" style={{ width: 7, height: 7, boxShadow: "none" }} /> Active</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!attLoading && attendance.length === 0 && (
                <TableEmpty colSpan={4} icon={Users} title="No representatives yet" text="Attendance appears here once representatives are assigned to you." />
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
