import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Plus, Trash2, Send, Loader2, CheckCircle2 } from "lucide-react";
import api from "../../api/client.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../Toast.jsx";
import { errMsg, fmtCsvDate, fmtDate } from "../../utils/format.js";

const TIME_SLOTS = ["09:00 - 10:00", "10:00 - 11:00", "11:00 - 12:00", "12:00 - 13:00", "14:00 - 15:00", "15:00 - 16:00", "16:00 - 17:00", "17:00 - 18:00"];

function parseTerritories(str = "") {
  return String(str)
    .split(/[,&/;]+|\band\b/i)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

let uidCounter = 0;
const nextUid = () => `stop-${Date.now()}-${uidCounter++}`;

function toStop(s) {
  return {
    uid: nextUid(),
    contact: String(s.contactId || s.contact || ""),
    contactName: s.contactName || "",
    date: s.date || "",
    timeSlot: s.timeSlot || "",
    purpose: s.purpose || "",
    notes: s.notes || "",
  };
}

export default function TourPlanDraftCard({ payload, conversationId, messageId, onSubmitted }) {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const todayStr = useMemo(() => fmtCsvDate(new Date()), []);

  const [stops, setStops] = useState(() => (payload?.stops || []).map(toStop));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(payload?.submitted || null);

  const { data: contacts = [] } = useQuery({ queryKey: ["contacts"], queryFn: async () => (await api.get("/contacts")).data });

  const allowedContacts = useMemo(() => {
    const allowed = parseTerritories(user?.territory);
    if (!allowed.length) return contacts;
    return contacts.filter((c) => allowed.includes(String(c.territory || "").trim().toLowerCase()));
  }, [contacts, user?.territory]);

  const nameById = useMemo(() => new Map(contacts.map((c) => [String(c._id), c])), [contacts]);

  function update(uid, field, value) {
    setError("");
    setStops((prev) => prev.map((s) => (s.uid === uid ? { ...s, [field]: value } : s)));
  }

  function addStop() {
    const last = stops[stops.length - 1];
    setStops((prev) => [...prev, { uid: nextUid(), contact: "", contactName: "", date: last?.date || todayStr, timeSlot: "", purpose: "", notes: "" }]);
  }

  function validate() {
    if (!stops.length) return "Add at least one stop.";
    const seen = new Set();
    for (const [i, s] of stops.entries()) {
      if (!s.contact) return `Stop ${i + 1}: choose a doctor or chemist.`;
      if (!s.date) return `Stop ${i + 1}: choose a date.`;
      if (s.date < todayStr) return `Stop ${i + 1}: past dates are not allowed.`;
      const key = `${s.contact}|${s.date}`;
      if (seen.has(key)) return `Stop ${i + 1}: this contact is already planned for ${fmtDate(s.date)}.`;
      seen.add(key);
    }
    return "";
  }

  async function submit() {
    const problem = validate();
    if (problem) return setError(problem);

    setSubmitting(true);
    setError("");

    // A plan belongs to one month, so stops that span months become one plan per month.
    const byMonth = new Map();
    stops.forEach((s) => byMonth.set(s.date.slice(0, 7), [...(byMonth.get(s.date.slice(0, 7)) || []), s]));

    const planIds = [];
    const finished = [];
    try {
      for (const [month, list] of [...byMonth.entries()].sort()) {
        const entries = list.map(({ contact, date, timeSlot, purpose, notes }) => ({ contact, date, timeSlot, purpose: purpose.trim(), notes: notes.trim() }));
        const { data: draft } = await api.post("/tourplans", { month, entries });
        finished.push(month);
        await api.put(`/tourplans/${draft._id}`, { status: "Pending" });
        planIds.push(draft._id);
      }
      const submitted = { at: new Date().toISOString(), planIds };
      setDone(submitted);
      onSubmitted?.(submitted);
      api.patch(`/ai-chat/conversations/${conversationId}/messages/${messageId}/submitted`, { planIds }).catch(() => {});
      toast.success(planIds.length > 1 ? "Tour plans sent to your manager." : "Tour plan sent to your manager.");
    } catch (err) {
      setError(errMsg(err));
      setStops((prev) => prev.filter((s) => !finished.includes(s.date.slice(0, 7))));
      if (finished.length) toast.error("Part of the plan was saved. Review the remaining stops and try again.");
    } finally {
      setSubmitting(false);
      ["tourplans", "dashboard-mr", "contacts-due"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
    }
  }

  if (done) {
    return (
      <div className="ai-card ai-card-done">
        <CheckCircle2 aria-hidden="true" />
        <div>
          <strong>Tour plan submitted for approval</strong>
          <p>
            Your manager has been notified.{" "}
            {done.planIds?.[0] && <Link to={`/mr/plan/${done.planIds[0]}`}>View plan</Link>}
          </p>
        </div>
      </div>
    );
  }

  const options = (s) => {
    const list = allowedContacts.some((c) => String(c._id) === s.contact) ? allowedContacts : [...allowedContacts, ...(nameById.get(s.contact) ? [nameById.get(s.contact)] : s.contact ? [{ _id: s.contact, name: s.contactName || "Selected contact", type: "" }] : [])];
    return list;
  };

  return (
    <div className="ai-card">
      <div className="ai-card-head">
        <span className="ai-card-ico"><CalendarCheck aria-hidden="true" /></span>
        <div>
          <strong>{payload?.title || "Suggested tour plan"}</strong>
          <span>Edit anything you like, then submit it to your manager.</span>
        </div>
      </div>

      <div className="ai-stops">
        {stops.map((s, i) => (
          <fieldset className="ai-stop" key={s.uid} disabled={submitting}>
            <legend className="sr-only">Stop {i + 1}</legend>
            <div className="ai-stop-top">
              <span className="ai-stop-n">{i + 1}</span>
              <select className="select input-sm" aria-label={`Stop ${i + 1} doctor or chemist`} value={s.contact} onChange={(e) => update(s.uid, "contact", e.target.value)}>
                <option value="">Select doctor / chemist…</option>
                {options(s).map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}{c.type ? ` (${c.type}${c.territory ? ` • ${c.territory}` : ""})` : ""}
                  </option>
                ))}
              </select>
              <button type="button" className="btn btn-icon btn-danger-soft" onClick={() => setStops((p) => p.filter((x) => x.uid !== s.uid))} aria-label={`Remove stop ${i + 1}`} title="Remove stop">
                <Trash2 />
              </button>
            </div>
            <div className="ai-stop-grid">
              <label className="field">
                <span className="label">Date</span>
                <input type="date" className="input input-sm" min={todayStr} value={s.date} onChange={(e) => update(s.uid, "date", e.target.value)} />
              </label>
              <label className="field">
                <span className="label">Time slot</span>
                <select className="select input-sm" value={s.timeSlot} onChange={(e) => update(s.uid, "timeSlot", e.target.value)}>
                  <option value="">Flexible</option>
                  {s.timeSlot && !TIME_SLOTS.includes(s.timeSlot) && <option value={s.timeSlot}>{s.timeSlot}</option>}
                  {TIME_SLOTS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label className="field">
                <span className="label">Purpose</span>
                <input className="input input-sm" maxLength={140} value={s.purpose} onChange={(e) => update(s.uid, "purpose", e.target.value)} placeholder="e.g. Product follow-up" />
              </label>
              <label className="field">
                <span className="label">Notes <span className="opt">(optional)</span></span>
                <input className="input input-sm" maxLength={300} value={s.notes} onChange={(e) => update(s.uid, "notes", e.target.value)} placeholder="Anything to remember" />
              </label>
            </div>
          </fieldset>
        ))}
        {stops.length === 0 && <p className="hint" style={{ padding: "6px 2px" }}>No stops left. Add one to continue.</p>}
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <div className="ai-card-foot">
        <button type="button" className="btn btn-neutral btn-sm" onClick={addStop} disabled={submitting}>
          <Plus /> Add stop
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={submit} disabled={submitting || stops.length === 0}>
          {submitting ? <Loader2 className="spin" /> : <Send />} Submit Tour Plan Request
        </button>
      </div>
    </div>
  );
}
