import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { LogIn, Plus, Loader2, Fingerprint, CalendarOff, AlertTriangle, CalendarCheck, MapPin } from "lucide-react";
import api from "../../api/client.js";
import StatusChip from "../../components/StatusChip.jsx";
import AttendanceBadge from "../../components/AttendanceBadge.jsx";
import Modal from "../../components/Modal.jsx";
import { PageHeader, TableEmpty, RowSkeleton } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { errMsg, fmtDate, fmtTime } from "../../utils/format.js";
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

export default function Attendance() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ fromDate: "", toDate: "", reason: "" });
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));

  const { data: status } = useQuery({ queryKey: ["attendance-status"], queryFn: async () => (await api.get("/attendance/status")).data, refetchInterval: 60000 });
  const { data: hist, isLoading: historyLoading } = useQuery({ queryKey: ["attendance-history", month], queryFn: async () => (await api.get("/attendance/history", { params: { month } })).data });
  const { data: leaves = [], isLoading: leavesLoading } = useQuery({ queryKey: ["leaves"], queryFn: async () => (await api.get("/leaves")).data });
  const { data: balance } = useQuery({ queryKey: ["leave-balance"], queryFn: async () => (await api.get("/leaves/balance")).data });
  const history = hist?.days || [];
  const summary = hist?.summary;

  const punchIn = useMutation({
    mutationFn: async () => {
      const pos = await getPosition();
      try {
        return await api.post("/attendance/punch-in", pos || {});
      } catch (err) {
        if (isNetworkError(err)) {
          enqueue({ url: "/attendance/punch-in", payload: { ...(pos || {}), at: new Date().toISOString() } });
          return { queued: true };
        }
        throw err;
      }
    },
    onSuccess: () => {
      for (const k of ["attendance-status", "attendance-history", "attendance-today", "dashboard-mr"]) queryClient.invalidateQueries({ queryKey: [k] });
    },
  });
  const requestLeave = useMutation({
    mutationFn: (payload) => api.post("/leaves", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leaves"] });
      queryClient.invalidateQueries({ queryKey: ["leave-balance"] });
      setModalOpen(false);
      setForm({ fromDate: "", toDate: "", reason: "" });
    },
  });

  function submitLeave(e) {
    e.preventDefault();
    requestLeave.mutate(form, { onSuccess: () => toast.success("Leave request submitted.") });
  }

  function doPunch() {
    punchIn.mutate(undefined, {
      onSuccess: (res) => toast.success(res?.queued ? "You are offline. Punch-in is saved and will sync when you are back online." : res?.flagReason ? "Punched in, but it was flagged for your manager." : "You're punched in. Have a good day in the field."),
      onError: (e) => toast.error(errMsg(e)),
    });
  }

  const dateLabel = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const rec = status?.record;
  const st = status?.status || "Pending";
  const punched = !!rec?.punchIn;

  return (
    <div className="page">
      <PageHeader title="Attendance & Leave" subtitle="Punch in once a day at the contact point and manage leave requests.">
        <button type="button" onClick={() => { requestLeave.reset(); setModalOpen(true); }} className="btn btn-neutral">
          <Plus aria-hidden="true" /> Request leave
        </button>
      </PageHeader>

      <section className="card punch" aria-label="Today's attendance">
        <div className="punch-state">
          <span className={`punch-ico ${punched ? "" : "off"}`}><Fingerprint /></span>
          <div>
            <h2>{punched ? "You are punched in for today" : "You haven't punched in yet"}</h2>
            <p>{dateLabel}</p>
            <div className="punch-times">
              <div><span>Punch in</span><b>{punched ? fmtTime(rec.punchIn) : "—"}</b></div>
              <div><span>Status</span><b><AttendanceBadge status={st} /></b></div>
              <div><span>Deadline</span><b>{status?.lateAfter || "09:00"}</b></div>
            </div>
          </div>
        </div>
        <div>
          <button type="button" onClick={doPunch} disabled={punched || punchIn.isPending} className="btn btn-primary btn-lg">
            {punchIn.isPending ? <Loader2 className="spin" aria-hidden="true" /> : <LogIn aria-hidden="true" />} Punch in
          </button>
        </div>
      </section>

      <div className="alert" role="note" style={{ display: "block" }}>
        <MapPin aria-hidden="true" style={{ verticalAlign: "middle", marginRight: 6 }} />
        Punch in at <strong>{status?.contactPoint?.name || "the contact point"}</strong> on or before <strong>{status?.lateAfter || "09:00"}</strong> every day.
        Punching in late, from another place, or not at all is marked in red and shown to your manager. Punch-in starts fresh every day.
        {rec?.flagReason && <div style={{ marginTop: 6, color: "var(--red-600, #c92a2a)" }}>Today: {rec.flagReason}</div>}
      </div>

      <section className="card" aria-label="This month">
        <div className="card-head ruled">
          <div>
            <h2 className="card-title"><CalendarCheck aria-hidden="true" /> Month summary</h2>
            <p className="card-sub">{balance ? `Leave balance ${balance.remaining} of ${balance.quota} days` : ""}</p>
          </div>
          <input type="month" className="input" style={{ width: 170 }} value={month} max={new Date().toISOString().slice(0, 7)} onChange={(e) => setMonth(e.target.value || month)} aria-label="Month" />
        </div>
        <div className="grid grid-4" style={{ padding: 16, gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))" }}>
          {[["On time", summary?.onTime], ["Late", summary?.late], ["Wrong location", summary?.wrongLocation], ["Missed days", summary?.missed], ["On leave", summary?.leaveDays]].map(([l, v]) => (
            <div key={l}><div className="muted" style={{ fontSize: 12 }}>{l}</div><div className="strong" style={{ fontSize: 22 }}>{v ?? "—"}</div></div>
          ))}
        </div>
      </section>

      <section className="card" aria-labelledby="history-title">
        <div className="card-head ruled">
          <div>
            <h2 className="card-title" id="history-title"><CalendarCheck aria-hidden="true" /> My attendance, day by day</h2>
            <p className="card-sub">Every day is kept, including days you missed or punched in late or from the wrong place.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead><tr><th>Date</th><th>Punch in</th><th>Status</th><th>Note</th></tr></thead>
            <tbody>
              {historyLoading && <RowSkeleton colSpan={4} />}
              {history.map((d) => (
                <tr key={d.date} style={d.flagged ? { background: "#FDECEC" } : undefined}>
                  <td data-label="Date" className="strong num">{fmtDate(d.date)}</td>
                  <td data-label="Punch in" className="num">{d.punchIn ? fmtTime(d.punchIn) : "—"}</td>
                  <td data-label="Status"><AttendanceBadge status={d.status} /></td>
                  <td data-label="Note" className="muted">{d.flagReason || d.holidayName || (d.status === "Missed" ? "No punch-in recorded." : "—")}</td>
                </tr>
              ))}
              {!historyLoading && history.length === 0 && (
                <TableEmpty colSpan={4} icon={CalendarCheck} title="No days to show yet" text="Your daily punch-in record for this month will appear here." />
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" aria-labelledby="leave-title">
        <div className="card-head ruled">
          <h2 className="card-title" id="leave-title"><CalendarOff aria-hidden="true" /> My leave requests</h2>
        </div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead><tr><th>From</th><th>To</th><th>Reason</th><th>Status</th></tr></thead>
            <tbody>
              {leavesLoading && <RowSkeleton colSpan={4} />}
              {leaves.map((l) => (
                <tr key={l._id}>
                  <td data-label="From" className="num strong">{fmtDate(l.fromDate)}</td>
                  <td data-label="To" className="num">{fmtDate(l.toDate)}</td>
                  <td data-label="Reason" className="muted" style={{ maxWidth: 320 }}>{l.reason || "—"}</td>
                  <td data-label="Status"><StatusChip status={l.status} /></td>
                </tr>
              ))}
              {!leavesLoading && leaves.length === 0 && (
                <TableEmpty colSpan={4} icon={CalendarOff} title="No leave requests yet" text="When you request leave it will appear here with its approval status." />
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Request leave" icon={CalendarOff}>
        <form onSubmit={submitLeave} className="form-stack">
          <div className="form-grid">
            <div className="field">
              <label className="label" htmlFor="leave-from">From</label>
              <input id="leave-from" className="input" type="date" required value={form.fromDate} onChange={(e) => setForm({ ...form, fromDate: e.target.value })} />
            </div>
            <div className="field">
              <label className="label" htmlFor="leave-to">To</label>
              <input id="leave-to" className="input" type="date" required value={form.toDate} onChange={(e) => setForm({ ...form, toDate: e.target.value })} />
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="leave-reason">Reason <span className="opt">(optional)</span></label>
            <textarea id="leave-reason" className="textarea" rows="3" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Add a short note for your manager" />
          </div>
          {requestLeave.isError && <div className="alert alert-error" role="alert"><AlertTriangle aria-hidden="true" /><span>{errMsg(requestLeave.error)}</span></div>}
          <div className="modal-foot" style={{ marginTop: 4 }}>
            <button type="button" className="btn btn-neutral" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" disabled={requestLeave.isPending} className="btn btn-primary">
              {requestLeave.isPending && <Loader2 className="spin" aria-hidden="true" />}
              {requestLeave.isPending ? "Submitting…" : "Submit request"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
