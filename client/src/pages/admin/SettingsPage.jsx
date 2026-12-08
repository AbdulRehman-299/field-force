import React, { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Settings as SettingsIcon, Loader2, Plus, Trash2, MapPin, CalendarOff, Wallet } from "lucide-react";
import api from "../../api/client.js";
import LocationPicker from "../../components/LocationPicker.jsx";
import { PageHeader } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { errMsg } from "../../utils/format.js";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data, isLoading } = useQuery({ queryKey: ["settings"], queryFn: async () => (await api.get("/settings")).data });
  const [f, setF] = useState(null);
  const [hDate, setHDate] = useState("");
  const [hName, setHName] = useState("");

  useEffect(() => {
    if (data) setF({ ...data, expenseLimits: { Travel: 0, Fuel: 0, Food: 0, Other: 0, ...(data.expenseLimits || {}) } });
  }, [data]);

  const save = useMutation({
    mutationFn: (payload) => api.put("/settings", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      toast.success("Settings saved.");
    },
  });

  if (isLoading || !f) {
    return <div className="page"><PageHeader title="Settings" subtitle="Loading…" /></div>;
  }

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const toggleDay = (d) => set("weekendDays", f.weekendDays.includes(d) ? f.weekendDays.filter((x) => x !== d) : [...f.weekendDays, d]);

  return (
    <div className="page">
      <PageHeader title="Settings" subtitle="Office location, attendance, leave and expense rules for the whole company." />

      <form onSubmit={(e) => { e.preventDefault(); save.mutate(f); }} className="stack" style={{ gap: 20 }}>
        <section className="card" aria-labelledby="set-office">
          <div className="card-head ruled">
            <div>
              <h2 className="card-title" id="set-office"><MapPin aria-hidden="true" /> Office and punch-in</h2>
              <p className="card-sub">Representatives can punch in only within the radius of this location.</p>
            </div>
          </div>
          <div className="card-pad form-stack">
            <div className="form-grid">
              <div className="field">
                <label className="label" htmlFor="s-name">Office name</label>
                <input id="s-name" className="input" value={f.officeName} onChange={(e) => set("officeName", e.target.value)} />
              </div>
              <div className="field">
                <label className="label" htmlFor="s-rad">Allowed radius (metres)</label>
                <input id="s-rad" className="input" type="number" min="10" value={f.punchInRadiusMeters} onChange={(e) => set("punchInRadiusMeters", e.target.value)} />
              </div>
            </div>
            <div className="field">
              <span className="label">Office location <span className="opt">(use "my current location" if you are at the office)</span></span>
              <LocationPicker
                lat={f.officeLatitude}
                lng={f.officeLongitude}
                onChange={(la, lo) => setF((x) => ({ ...x, officeLatitude: la, officeLongitude: lo }))}
              />
            </div>
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" checked={!!f.enforcePunchIn} onChange={(e) => set("enforcePunchIn", e.target.checked)} />
              <span>Require representatives to be at the office to punch in</span>
            </label>
            <div className="field" style={{ maxWidth: 220 }}>
              <label className="label" htmlFor="s-late">Late after (HH:MM)</label>
              <input id="s-late" className="input" type="time" value={f.lateAfter} onChange={(e) => set("lateAfter", e.target.value)} />
            </div>
          </div>
        </section>

        <section className="card" aria-labelledby="set-leave">
          <div className="card-head ruled">
            <h2 className="card-title" id="set-leave"><CalendarOff aria-hidden="true" /> Leave, weekends and holidays</h2>
          </div>
          <div className="card-pad form-stack">
            <div className="field" style={{ maxWidth: 220 }}>
              <label className="label" htmlFor="s-quota">Leave days per year</label>
              <input id="s-quota" className="input" type="number" min="0" value={f.leaveQuotaPerYear} onChange={(e) => set("leaveQuotaPerYear", e.target.value)} />
            </div>
            <div className="field">
              <span className="label">Weekly off days</span>
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                {DAYS.map((d, i) => (
                  <label key={d} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <input type="checkbox" checked={f.weekendDays.includes(i)} onChange={() => toggleDay(i)} /> {d}
                  </label>
                ))}
              </div>
            </div>
            <div className="field">
              <span className="label">Public holidays</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input className="input" type="date" style={{ width: 170 }} value={hDate} onChange={(e) => setHDate(e.target.value)} aria-label="Holiday date" />
                <input className="input" style={{ flex: 1, minWidth: 160 }} placeholder="Name (e.g. Independence Day)" value={hName} onChange={(e) => setHName(e.target.value)} aria-label="Holiday name" />
                <button type="button" className="btn btn-soft" disabled={!hDate} onClick={() => { set("holidays", [...f.holidays.filter((h) => h.date !== hDate), { date: hDate, name: hName }].sort((a, b) => a.date.localeCompare(b.date))); setHDate(""); setHName(""); }}>
                  <Plus aria-hidden="true" /> Add
                </button>
              </div>
              <div className="stack" style={{ gap: 6, marginTop: 8 }}>
                {f.holidays.length === 0 && <span className="hint">No holidays added.</span>}
                {f.holidays.map((h) => (
                  <div key={h.date} className="plan-entry">
                    <span><strong>{h.date}</strong> <span className="d">{h.name}</span></span>
                    <button type="button" className="btn btn-icon btn-neutral" aria-label={`Remove ${h.date}`} onClick={() => set("holidays", f.holidays.filter((x) => x.date !== h.date))}><Trash2 className="ico-danger" aria-hidden="true" /></button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="card" aria-labelledby="set-exp">
          <div className="card-head ruled">
            <div>
              <h2 className="card-title" id="set-exp"><Wallet aria-hidden="true" /> Expense rules</h2>
              <p className="card-sub">A limit of 0 means no limit. Claims above a limit are flagged for the manager.</p>
            </div>
          </div>
          <div className="card-pad form-stack">
            <div className="form-grid">
              {["Travel", "Fuel", "Food", "Other"].map((c) => (
                <div className="field" key={c}>
                  <label className="label" htmlFor={`lim-${c}`}>{c} limit per claim (Rs.)</label>
                  <input id={`lim-${c}`} className="input" type="number" min="0" value={f.expenseLimits[c]} onChange={(e) => setF((x) => ({ ...x, expenseLimits: { ...x.expenseLimits, [c]: e.target.value } }))} />
                </div>
              ))}
              <div className="field">
                <label className="label" htmlFor="s-rate">Rate per km (Rs.)</label>
                <input id="s-rate" className="input" type="number" min="0" value={f.ratePerKm} onChange={(e) => set("ratePerKm", e.target.value)} />
              </div>
            </div>
          </div>
        </section>

        {save.isError && <div className="alert alert-error" role="alert"><span>{errMsg(save.error)}</span></div>}
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="submit" className="btn btn-primary" disabled={save.isPending}>
            {save.isPending ? <Loader2 className="spin" aria-hidden="true" /> : <SettingsIcon aria-hidden="true" />} Save settings
          </button>
        </div>
      </form>
    </div>
  );
}
