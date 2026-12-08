import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Users, UserCog, Stethoscope, TrendingUp, BarChart3, PieChart, MapPin, ClipboardList, UserPlus, FileBarChart, ArrowRight } from "lucide-react";
import api from "../../api/client.js";
import KpiCard from "../../components/KpiCard.jsx";
import BarChart from "../../components/charts/BarChart.jsx";
import DonutChart from "../../components/charts/DonutChart.jsx";
import { Avatar, PageHeader, EmptyState, TableEmpty } from "../../components/ui.jsx";
import { fmtDate } from "../../utils/format.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function AdminDashboard() {
  const { data: summary, isLoading } = useQuery({ queryKey: ["dashboard-admin"], queryFn: async () => (await api.get("/dashboard/admin")).data });
  const { data: users = [] } = useQuery({ queryKey: ["all-users"], queryFn: async () => (await api.get("/users")).data });
  const { data: contacts = [] } = useQuery({ queryKey: ["contacts"], queryFn: async () => (await api.get("/contacts")).data });
  const { data: logs = [], isLoading: logsLoading } = useQuery({ queryKey: ["calllogs"], queryFn: async () => (await api.get("/calllogs")).data });

  /* Logged visits for each of the last six months. */
  const monthly = useMemo(() => {
    const now = new Date();
    const buckets = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      return { key: `${d.getFullYear()}-${d.getMonth()}`, label: MONTHS[d.getMonth()], visits: 0 };
    });
    logs.forEach((l) => {
      const d = new Date(l.visitDate);
      const b = buckets.find((x) => x.key === `${d.getFullYear()}-${d.getMonth()}`);
      if (b) b.visits++;
    });
    return buckets;
  }, [logs]);

  const roleData = useMemo(() => {
    const active = users.filter((u) => u.isActive !== false);
    return [
      { label: "Medical reps", value: active.filter((u) => u.role === "MR").length, color: "#087F5B" },
      { label: "Managers", value: active.filter((u) => u.role === "Manager").length, color: "#42B99A" },
      { label: "Admins", value: active.filter((u) => u.role === "Admin").length, color: "#A9DCCB" },
    ];
  }, [users]);

  const territories = useMemo(() => {
    const map = contacts.reduce((acc, c) => {
      const t = c.territory || "Unassigned";
      acc[t] = (acc[t] || 0) + 1;
      return acc;
    }, {});
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [contacts]);
  const topTerritory = territories[0]?.[1] || 1;

  const recent = logs.slice(0, 6);

  return (
    <div className="page">
      <PageHeader title="Admin Dashboard" subtitle="Company-wide activity across all territories and teams.">
        <Link to="/admin/reports" className="btn btn-neutral"><FileBarChart aria-hidden="true" /> Reports</Link>
        <Link to="/admin/users" className="btn btn-primary"><UserPlus aria-hidden="true" /> Add user</Link>
      </PageHeader>

      <div className="grid grid-kpi">
        <KpiCard label="Total Users" value={summary?.totalUsers ?? "–"} sub="Active accounts" Icon={Users} loading={isLoading} />
        <KpiCard label="Medical Reps" value={summary?.totalMRs ?? "–"} sub={`${summary?.totalManagers ?? 0} ${summary?.totalManagers === 1 ? "manager" : "managers"}`} Icon={UserCog} loading={isLoading} />
        <KpiCard label="Doctors & Chemists" value={summary?.totalContacts ?? "–"} sub="In master database" Icon={Stethoscope} loading={isLoading} />
        <KpiCard label="Visits This Month" value={summary?.totalVisitsThisMonth ?? "–"} sub="Company-wide" Icon={TrendingUp} loading={isLoading} />
      </div>

      <div className="grid grid-main">
        <section className="card" aria-labelledby="monthly-title">
          <div className="card-head">
            <div>
              <h2 className="card-title" id="monthly-title"><BarChart3 aria-hidden="true" /> Visits by month</h2>
              <p className="card-sub">Logged call reports over the last six months</p>
            </div>
          </div>
          <BarChart
            data={monthly}
            series={[{ key: "visits", label: "Visits", color: "#087F5B" }]}
            height={280}
            ariaLabel="Logged visits for each of the last six months"
            emptyText="No visits have been logged in this period."
          />
        </section>

        <section className="card" aria-labelledby="team-title">
          <div className="card-head">
            <div>
              <h2 className="card-title" id="team-title"><PieChart aria-hidden="true" /> Team composition</h2>
              <p className="card-sub">Active accounts by role</p>
            </div>
          </div>
          <div className="donut-wrap">
            <DonutChart data={roleData} centerValue={roleData.reduce((s, d) => s + d.value, 0)} centerLabel="people" ariaLabel="Active accounts by role" />
            <div className="donut-legend">
              {roleData.map((d) => (
                <div key={d.label}><i style={{ background: d.color }} />{d.label}<span>{d.value}</span></div>
              ))}
            </div>
          </div>
        </section>
      </div>

      <div className="grid grid-main-rev">
        <section className="card" aria-labelledby="terr-title">
          <div className="card-head">
            <div>
              <h2 className="card-title" id="terr-title"><MapPin aria-hidden="true" /> Contacts by territory</h2>
              <p className="card-sub">Doctors and chemists in each area</p>
            </div>
            <Link to="/admin/map" className="link-more">Open map <ArrowRight aria-hidden="true" /></Link>
          </div>
          {territories.length === 0 ? (
            <EmptyState icon={MapPin} title="No contacts yet" text="Add doctors and chemists in Master Data to see them here." />
          ) : (
            <div className="hbars">
              {territories.map(([name, count]) => (
                <div key={name}>
                  <div className="hbar-top"><span>{name}</span><span>{count}</span></div>
                  <div className="progress"><span style={{ width: `${(count / topTerritory) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card" aria-labelledby="recent-title">
          <div className="card-head ruled">
            <h2 className="card-title" id="recent-title"><ClipboardList aria-hidden="true" /> Recent visits</h2>
            <Link to="/admin/reports" className="link-more">All reports <ArrowRight aria-hidden="true" /></Link>
          </div>
          <div className="table-wrap">
            <table className="table stack-sm">
              <thead><tr><th>Representative</th><th>Contact</th><th>Date</th></tr></thead>
              <tbody>
                {recent.map((l) => (
                  <tr key={l._id}>
                    <td data-label="Representative" className="lead-cell">
                      <div className="who"><Avatar name={l.user?.name} size="sm" /><div><div className="who-name">{l.user?.name}</div><div className="who-sub">{l.user?.employeeCode}</div></div></div>
                    </td>
                    <td data-label="Contact">
                      <div className="strong">{l.contact?.name}</div>
                      <div className="who-sub">{l.contact?.specialty || l.contact?.type}</div>
                    </td>
                    <td data-label="Date" className="num">{fmtDate(l.visitDate)}</td>
                  </tr>
                ))}
                {!logsLoading && recent.length === 0 && <TableEmpty colSpan={3} icon={ClipboardList} title="No visits logged yet" text="Call reports from medical representatives will appear here." />}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
