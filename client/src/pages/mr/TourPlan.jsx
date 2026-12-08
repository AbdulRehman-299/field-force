import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Send, Loader2, CalendarDays, ClipboardList, Route, ChevronRight } from "lucide-react";
import api from "../../api/client.js";
import StatusChip from "../../components/StatusChip.jsx";
import { PageHeader, TableEmpty, RowSkeleton } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { errMsg, fmtCsvDate, fmtDate, fmtMonth } from "../../utils/format.js";

function parseTerritories(str = "") {
  return String(str)
    .split(/[,&/;]+|\band\b/i)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export default function TourPlan() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();

  const todayStr = useMemo(() => fmtCsvDate(new Date()), []);
  const currentMonth = todayStr.slice(0, 7);

  const [month, setMonth] = useState(currentMonth);
  const [contactId, setContactId] = useState("");
  const [date, setDate] = useState("");
  const [draftEntries, setDraftEntries] = useState([]);

  const { data: plans = [], isLoading } = useQuery({
    queryKey: ["tourplans"],
    queryFn: async () => (await api.get("/tourplans")).data,
  });

  const { data: contacts = [] } = useQuery({
    queryKey: ["contacts"],
    queryFn: async () => (await api.get("/contacts")).data,
  });

  const { data: myLogs = [] } = useQuery({ queryKey: ["calllogs"], queryFn: async () => (await api.get("/calllogs")).data });
  const { data: due = [] } = useQuery({ queryKey: ["contacts-due"], queryFn: async () => (await api.get("/contacts/due")).data });
  const lastVisitOf = (cid) => {
    const l = myLogs.find((x) => String(x.contact?._id || x.contact) === String(cid) && x.verification !== "Rejected");
    return l ? fmtDate(l.visitDate) : null;
  };

  // Keep an unsaved draft across refreshes.
  const draftKey = user?.id ? `ff_plan_draft_${user.id}` : null;
  useEffect(() => {
    if (!draftKey) return;
    try {
      const d = JSON.parse(localStorage.getItem(draftKey) || "null");
      if (d?.entries?.length) {
        setDraftEntries(d.entries);
        if (d.month >= currentMonth) setMonth(d.month);
      }
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);
  useEffect(() => {
    if (!draftKey) return;
    try {
      if (draftEntries.length) localStorage.setItem(draftKey, JSON.stringify({ month, entries: draftEntries }));
      else localStorage.removeItem(draftKey);
    } catch { /* ignore */ }
  }, [draftKey, draftEntries, month]);

  const allowedTerritories = useMemo(() => parseTerritories(user?.territory), [user?.territory]);
  const allowedContacts = useMemo(() => {
    if (allowedTerritories.length === 0) return contacts;
    return contacts.filter((c) => allowedTerritories.includes(String(c.territory || "").trim().toLowerCase()));
  }, [contacts, allowedTerritories]);

  const createPlan = useMutation({
    mutationFn: (payload) => api.post("/tourplans", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tourplans"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-mr"] });
      setDraftEntries([]);
    },
  });

  const submitPlan = useMutation({
    mutationFn: (id) => api.put(`/tourplans/${id}`, { status: "Pending" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tourplans"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-mr"] });
    },
  });

  function addEntry() {
    if (!contactId || !date) return;
    if (date < todayStr) {
      toast.error("Past dates are not allowed in tour plans.");
      return;
    }
    const chosen = allowedContacts.find((c) => c._id === contactId);
    if (!chosen) {
      toast.error("You can only select doctors or chemists in your assigned area.");
      return;
    }
    if (draftEntries.some((e) => e.contact === contactId && e.date === date)) {
      toast.error("This doctor or chemist is already in the draft for that date.");
      return;
    }
    setDraftEntries((prev) => [...prev, { contact: contactId, date }]);
    setContactId("");
    setDate("");
  }

  function removeEntry(idx) {
    setDraftEntries((prev) => prev.filter((_, i) => i !== idx));
  }

  function saveDraft() {
    if (month < currentMonth) {
      toast.error("Past months are not allowed.");
      return;
    }
    createPlan.mutate(
      { month, entries: draftEntries },
      {
        onSuccess: () => toast.success(`Draft saved for ${fmtMonth(month)}.`),
        onError: (e) => toast.error(errMsg(e)),
      }
    );
  }

  function submitForApproval(plan) {
    submitPlan.mutate(plan._id, {
      onSuccess: () => toast.success(`${fmtMonth(plan.month)} plan sent to your manager.`),
      onError: (e) => toast.error(errMsg(e)),
    });
  }

  return (
    <div className="page">
      <PageHeader title="Tour Plan" subtitle="Create your monthly visit plan and submit it for manager approval." />

      <section className="card" aria-labelledby="builder-title">
        <div className="card-head ruled">
          <div>
            <h2 className="card-title" id="builder-title"><Route aria-hidden="true" /> Build a plan</h2>
            <p className="card-sub">
              {user?.territory
                ? `Add doctors and chemists in your assigned area (${user.territory}) for today or upcoming dates.`
                : "Add the doctors and chemists you intend to visit, then save the plan as a draft."}
            </p>
          </div>
        </div>

        <div className="card-pad form-stack">
          <div className="field" style={{ maxWidth: 240 }}>
            <label className="label" htmlFor="plan-month">Month</label>
            <input
              id="plan-month"
              className="input"
              type="month"
              min={currentMonth}
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </div>

          <div className="form-grid" style={{ gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr) auto", alignItems: "end" }} id="entry-row">
            <div className="field">
              <label className="label" htmlFor="plan-contact">Doctor / chemist</label>
              <select id="plan-contact" className="select" value={contactId} onChange={(e) => setContactId(e.target.value)}>
                <option value="">Select…</option>
                {allowedContacts.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.type}{c.territory ? ` • ${c.territory}` : ""}{c.classification ? ` • Class ${c.classification}` : ""})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="plan-date">Visit date</label>
              <input
                id="plan-date"
                className="input"
                type="date"
                min={todayStr}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <button type="button" onClick={addEntry} disabled={!contactId || !date} className="btn btn-soft" style={{ height: 44 }}>
              <Plus aria-hidden="true" /> Add visit
            </button>
          </div>
          {contactId && (
            <p className="hint" style={{ marginTop: -8 }}>
              Last visit: <strong>{lastVisitOf(contactId) || "none yet"}</strong>
            </p>
          )}
          {due.length > 0 && (
            <div className="alert" role="status" style={{ display: "block" }}>
              <strong>Visits due this month:</strong>{" "}
              {due.slice(0, 6).map((r, i) => (
                <button key={r.contact._id} type="button" style={{ textDecoration: "underline", marginRight: 8 }} onClick={() => setContactId(r.contact._id)}>
                  {r.contact.name} (Class {r.contact.classification}, {r.remaining} more){i < Math.min(5, due.length - 1) ? "," : ""}
                </button>
              ))}
              {due.length > 6 && <span>and {due.length - 6} more</span>}
            </div>
          )}
          {user?.territory && (
            <p className="hint" style={{ marginTop: -8 }}>
              Restricted to your assigned territory: <strong>{user.territory}</strong> ({allowedContacts.length} locations available).
            </p>
          )}

          {draftEntries.length > 0 && (
            <div>
              <p className="label" style={{ marginBottom: 8 }}>Visits in this draft ({draftEntries.length})</p>
              <div className="stack" style={{ gap: 8 }}>
                {draftEntries.map((entry, idx) => {
                  const c = contacts.find((c) => c._id === entry.contact);
                  return (
                    <div key={idx} className="plan-entry">
                      <span>
                        <strong style={{ fontWeight: 600 }}>{c?.name}</strong>
                        <span className="d"> — {fmtDate(entry.date)}</span>
                      </span>
                      <button type="button" onClick={() => removeEntry(idx)} className="btn btn-icon btn-neutral" aria-label={`Remove ${c?.name || "visit"}`}>
                        <Trash2 className="ico-danger" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="button" onClick={saveDraft} disabled={draftEntries.length === 0 || createPlan.isPending} className="btn btn-primary">
              {createPlan.isPending && <Loader2 className="spin" aria-hidden="true" />}
              Save as draft
            </button>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="plans-title">
        <div className="card-head ruled">
          <h2 className="card-title" id="plans-title"><ClipboardList aria-hidden="true" /> My tour plans</h2>
        </div>
        <div className="table-wrap">
          <table className="table stack-sm">
            <thead>
              <tr><th>Month</th><th>Entries</th><th>Status</th><th className="r">Action</th></tr>
            </thead>
            <tbody>
              {isLoading && <RowSkeleton colSpan={4} />}
              {plans.map((plan) => (
                <tr
                  key={plan._id}
                  onClick={() => navigate(`/mr/plan/${plan._id}`)}
                  style={{ cursor: "pointer" }}
                >
                  <td data-label="Month" className="strong">
                    <Link to={`/mr/plan/${plan._id}`} onClick={(ev) => ev.stopPropagation()} style={{ color: "inherit" }}>
                      {fmtMonth(plan.month)}
                    </Link>
                  </td>
                  <td data-label="Entries" className="num">{plan.entries.length} visits</td>
                  <td data-label="Status">
                    <StatusChip status={plan.status} />
                  </td>
                  <td className="r act">
                    <div className="row-actions">
                      <Link
                        to={`/mr/plan/${plan._id}`}
                        onClick={(ev) => ev.stopPropagation()}
                        className="btn btn-neutral btn-sm"
                      >
                        View <ChevronRight aria-hidden="true" />
                      </Link>
                      {plan.status === "Draft" && (
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            submitForApproval(plan);
                          }}
                          disabled={submitPlan.isPending}
                          className="btn btn-primary btn-sm"
                        >
                          <Send aria-hidden="true" /> Submit for approval
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!isLoading && plans.length === 0 && (
                <TableEmpty colSpan={4} icon={CalendarDays} title="No tour plans yet" text="Build your first plan above and submit it to your manager." />
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
