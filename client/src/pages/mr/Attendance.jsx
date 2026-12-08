import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { LogIn, LogOut, Plus, Loader2, Fingerprint, CalendarOff, AlertTriangle, CalendarCheck, MapPin } from "lucide-react";
import api from "../../api/client.js";
import StatusChip from "../../components/StatusChip.jsx";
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

function worked(inT, outT) {
  const mins = Math.max(0, Math.round((new Date(outT) - new Date(inT)) / 60000));
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
}

export default function Attendance() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ fromDate: "", toDate: "", reason: "" });

  const { data: today } = useQuery({ queryKey: ["attendance-today"], queryFn: async () => (await api.get("/attendance/today")).data });
  const { data: history = [], isLoading: historyLoading } = useQuery({ queryKey: ["attendance-mine"], queryFn: async () => (await api.get("/attendance/mine")).data });
  const { data: leaves = [], isLoading: leavesLoading } = useQuery({ queryKey: ["leaves"], queryFn: async () => (await api.get("/leaves")).data });

  const { data: summary } = useQuery({ queryKey: ["attendance-summary"], queryFn: async () => (await api.get("/attendance/summary")).data });
  const { data: balance } = useQuery({ queryKey: ["leave-balance"], queryFn: async () => (await api.get("/leaves/balance")).data });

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
      queryClient.invalidateQueries({ queryKey: ["attendance-today"] });
      queryClient.invalidateQueries({ queryKey: ["attendance-mine"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-mr"] });
      queryClient.invalidateQueries({ queryKey: ["attendance-summary"] });
    },
  });
  const punchOut = useMutation({
    mutationFn: () => api.post("/attendance/punch-out"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["attendance-today"] });
      queryClient.invalidateQueries({ queryKey: ["attendance-mine"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-mr"] });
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

  function doPunch(mutation, okMessage) {
    mutation.mutate(undefined, {
      onSuccess: (res) => toast.success(res?.queued ? "You are offline. Punch-in is saved and will sync when you are back online." : okMessage),
      onError: (e) => toast.error(errMsg(e)),
    });
  }

  const dateLabel = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const state = !today?.punchIn ? "idle" : today?.punchOut ? "done" : "active";

  return (
    <div className="page">
      <PageHeader title="Attendance & Leave" subtitle="Mark your daily attendance and manage leave requests.">
        <button type="button" onClick={() => { requestLeave.reset(); setModalOpen(true); }} className="btn btn-neutral">
          <Plus aria-hidden="true" /> Request leave
        </button>
      </PageHeader>

      <section className="card punch" aria-label="Today's attendance">
        <div className="punch-state">
          <span className={`punch-ico ${state === "idle" ? "off" : ""}`}><Fingerprint /></span>
          <div>
            <h2>
              {state === "idle" && "You haven't punched in yet"}
              {state === "active" && "You're on the clock"}
              {state === "done" && "Day complete"}
            </h2>
            <p>{dateLabel}</p>
            <div className="punch-times">
              <div><span>Punch in</span><b>{today?.punchIn ? fmtTime(today.punchIn) : "—"}</b></div>
              <div><span>Punch out</span><b>{today?.punchOut ? fmtTime(today.punchOut) : "—"}</b></div>
              {state === "done" && <div><span>Time worked</span><b>{worked(today.punchIn, today.punchOut)}</b></div>}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <button type="button" onClick={() => doPunch(punchIn, "You're punched in.")} disabled={!!today?.punchIn || punchIn.isPending} className="btn btn-primary btn-lg">
            {punchIn.isPending ? <Loader2 className="spin" aria-hidden="true" /> : <LogIn aria-hidden="true" />} Punch in
          </button>
          <button type="button" onClick={() => doPunch(punchOut, "You're punched out. See you tomorrow.")} disabled={!today?.punchIn || !!today?.punchOut || punchOut.isPending} className="btn btn-outline btn-lg">
            {punchOut.isPending ? <Loader2 className="spin" aria-hidden="true" /> : <LogOut aria-hidden="true" />} Punch out
          </button>
        </div>
      </section>

      {punchIn.isError && <div className="alert alert-error" role="alert"><MapPin aria-hidden="true" /><span>{errMsg(punchIn.error)}</span></div>}

      <section className="card" aria-label="This month">
        <div className="card-head ruled">
          <div>
            <h2 className="card-title"><CalendarCheck aria-hidden="true" /> This month</h2>
            <p className="card-sub">
              {summary ? `${summary.workingDays} working days` : "Loading"}
              {balance ? ` · Leave balance ${balance.remaining} of ${balance.quota} days` : ""}
            </p>
          </div>
        </div>
        <div className="grid grid-4" style={{ padding: 16, gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))" }}>
          {[["Present", summary?.present], ["Late", summary?.late], ["Absent", summary?.absent], ["On leave", summary?.leaveDays]].map(([l, v]) => (
            <div key={l}><div className="muted" style={{ fontSize: 12 }}>{l}</div><div className="strong" style={{ fontSize: 22 }}>{v ?? "—"}</div></div>
          ))}
        </div>
        {summary?.holidayList?.length > 0 && (
          <p className="card-sub" style={{ padding: "0 16px 14px" }}>
            Holidays: {summary.holidayList.map((h) => `${fmtDate(h.date)}${h.name ? ` (${h.name})` : ""}`).join(", ")}
          </p>
        )}
      </section>

      <section className="card" aria-labelledby="history-title">
        <div className="card-head ruled">
          <div>
            <h2 className="card-title" id="history-title"><CalendarCheck aria-hidden="true" /> My attendance history</h2>
            <p className="card-sub">Punch in & out resets automatically each day so you can mark attendance again tomorrow.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead><tr><th>Date</th><th>Punch in</th><th>Punch out</th><th>Time worked</th><th>Status</th></tr></thead>
            <tbody>
              {historyLoading && <RowSkeleton colSpan={5} />}
              {history.map((rec) => (
                <tr key={rec._id}>
                  <td data-label="Date" className="strong num">{fmtDate(rec.date)}</td>
                  <td data-label="Punch in" className="num">{rec.punchIn ? fmtTime(rec.punchIn) : "—"}</td>
                  <td data-label="Punch out" className="num">{rec.punchOut ? fmtTime(rec.punchOut) : "—"}</td>
                  <td data-label="Time worked" className="num">{rec.punchIn && rec.punchOut ? worked(rec.punchIn, rec.punchOut) : "—"}</td>
                  <td data-label="Status">
                    {!rec.punchIn ? (
                      <span className="badge badge-muted">Not punched in</span>
                    ) : rec.punchOut ? (
                      <span className="badge badge-ok">Day complete</span>
                    ) : (
                      <span className="badge badge-ok">Active</span>
                    )}
                    {rec.late && <span className="badge badge-warn" style={{ marginLeft: 6 }}>Late</span>}
                  </td>
                </tr>
              ))}
              {!historyLoading && history.length === 0 && (
                <TableEmpty colSpan={5} icon={CalendarCheck} title="No attendance records yet" text="Your daily punch-in and punch-out history will appear here." />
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
