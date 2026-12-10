import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, Search, ChevronRight } from "lucide-react";
import api from "../../api/client.js";
import Modal from "../../components/Modal.jsx";
import AttendanceBadge from "../../components/AttendanceBadge.jsx";
import { PageHeader, RowSkeleton, TableEmpty } from "../../components/ui.jsx";
import { fmtDate, fmtTime } from "../../utils/format.js";

const todayStr = () => new Date().toISOString().slice(0, 10);

function MrHistory({ user, date, onClose }) {
  const month = date.slice(0, 7);
  const { data, isLoading } = useQuery({
    queryKey: ["attendance-history", user._id, month],
    queryFn: async () => (await api.get("/attendance/history", { params: { user: user._id, month } })).data,
  });
  const s = data?.summary;
  return (
    <Modal open onClose={onClose} title={`${user.name} — attendance`} icon={CalendarCheck}>
      {s && (
        <p className="hint" style={{ marginBottom: 10 }}>
          {month}: on time {s.onTime}, late {s.late}, wrong location {s.wrongLocation}, missed {s.missed}, on leave {s.leaveDays}
        </p>
      )}
      <div className="table-wrap" style={{ maxHeight: 380, overflow: "auto" }}>
        <table className="table">
          <thead><tr><th>Date</th><th>Punch in</th><th>Status</th><th>Note</th></tr></thead>
          <tbody>
            {isLoading && <RowSkeleton colSpan={4} />}
            {(data?.days || []).map((d) => (
              <tr key={d.date} style={d.flagged ? { background: "#FDECEC" } : undefined}>
                <td className="strong num">{fmtDate(d.date)}</td>
                <td className="num">{d.punchIn ? fmtTime(d.punchIn) : "—"}</td>
                <td><AttendanceBadge status={d.status} /></td>
                <td className="muted">{d.flagReason || d.holidayName || "—"}</td>
              </tr>
            ))}
            {!isLoading && (data?.days || []).length === 0 && <TableEmpty colSpan={4} icon={CalendarCheck} title="No days yet" text="Nothing recorded for this month." />}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}

export default function AttendanceOverview() {
  const [date, setDate] = useState(todayStr());
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("All");
  const [open, setOpen] = useState(null);
  const { data, isLoading } = useQuery({
    queryKey: ["attendance-overview", date],
    queryFn: async () => (await api.get("/attendance/overview", { params: { date } })).data,
    refetchInterval: 60000,
  });
  const rows = (data?.rows || []).filter((r) => {
    if (filter === "Flagged" && !r.flagged) return false;
    if (filter === "Not punched in" && !(r.status === "Missed" || r.status === "Not punched in")) return false;
    return !q || `${r.user.name} ${r.user.employeeCode}`.toLowerCase().includes(q.toLowerCase());
  });
  const t = data?.totals;

  return (
    <div className="page">
      <PageHeader title="Attendance" subtitle={`Daily punch-in at ${data?.contactPoint || "the contact point"}, deadline ${data?.lateAfter || "09:00"}. Late, wrong-location and missing punch-ins are marked red.`} />

      <div className="grid grid-kpi">
        {[["Team size", t?.total], ["On time", t?.onTime], ["Flagged (red)", t?.flagged], ["Not punched in", t?.notPunched]].map(([l, v]) => (
          <div key={l} className="card card-pad"><div className="muted" style={{ fontSize: 13 }}>{l}</div><div className="strong" style={{ fontSize: 26 }}>{v ?? "—"}</div></div>
        ))}
      </div>

      <section className="card">
        <div className="toolbar">
          <input type="date" className="input" style={{ width: 160 }} value={date} max={todayStr()} onChange={(e) => setDate(e.target.value || todayStr())} aria-label="Date" />
          <div className="input-group search grow">
            <Search className="lead" aria-hidden="true" />
            <input type="search" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search representative…" aria-label="Search" />
          </div>
          <select className="select" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter">
            <option>All</option><option>Flagged</option><option>Not punched in</option>
          </select>
        </div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead><tr><th>Representative</th><th>Status</th><th>Punch in</th><th>Details</th><th>This month</th><th className="r"> </th></tr></thead>
            <tbody>
              {isLoading && <RowSkeleton colSpan={6} />}
              {rows.map((r) => (
                <tr key={r.user._id} style={r.flagged ? { background: "#FDECEC" } : undefined}>
                  <td data-label="Representative"><div className="strong">{r.user.name}</div><div className="who-sub">{r.user.territory}</div></td>
                  <td data-label="Status"><AttendanceBadge status={r.status} /></td>
                  <td data-label="Punch in" className="num">{r.punchIn ? fmtTime(r.punchIn) : "—"}</td>
                  <td data-label="Details" className="muted" style={{ maxWidth: 280 }}>{r.flagReason || (r.distanceMeters != null ? `${r.distanceMeters} m from contact point` : "—")}</td>
                  <td data-label="This month" className="muted">Late {r.month.late} · Wrong place {r.month.wrongLocation} · Missed {r.month.missed}</td>
                  <td className="r act"><button type="button" className="btn btn-sm btn-neutral" onClick={() => setOpen(r.user)}>History <ChevronRight aria-hidden="true" /></button></td>
                </tr>
              ))}
              {!isLoading && rows.length === 0 && <TableEmpty colSpan={6} icon={CalendarCheck} title="No representatives to show" text="Nothing matches this date or filter." />}
            </tbody>
          </table>
        </div>
      </section>
      {open && <MrHistory user={open} date={date} onClose={() => setOpen(null)} />}
    </div>
  );
}
