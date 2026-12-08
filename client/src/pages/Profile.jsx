import React, { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { KeyRound, Loader2, UserCircle } from "lucide-react";
import api from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { Avatar, PageHeader } from "../components/ui.jsx";
import { useToast } from "../components/Toast.jsx";
import { errMsg } from "../utils/format.js";

export default function Profile() {
  const { user } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [localErr, setLocalErr] = useState("");

  const change = useMutation({
    mutationFn: () => api.put("/auth/change-password", { currentPassword: form.currentPassword, newPassword: form.newPassword }),
    onSuccess: () => {
      toast.success("Password updated.");
      setForm({ currentPassword: "", newPassword: "", confirm: "" });
    },
  });

  function submit(e) {
    e.preventDefault();
    setLocalErr("");
    if (form.newPassword !== form.confirm) return setLocalErr("The new passwords do not match.");
    change.mutate();
  }

  return (
    <div className="page">
      <PageHeader title="My profile" subtitle="Your account details and password." />
      <div className="grid grid-even">
        <section className="card" aria-labelledby="pf-title">
          <div className="card-head ruled"><h2 className="card-title" id="pf-title"><UserCircle aria-hidden="true" /> Account</h2></div>
          <div className="card-pad">
            <div className="who" style={{ marginBottom: 16 }}>
              <Avatar name={user?.name} size="lg" />
              <div><div className="who-name" style={{ fontSize: 16.5 }}>{user?.name}</div><div className="who-sub">{user?.email}</div></div>
            </div>
            <div className="meta-row"><span>Role</span><strong>{user?.role}</strong></div>
            <div className="meta-row"><span>Employee code</span><strong>{user?.employeeCode || "—"}</strong></div>
            <div className="meta-row"><span>Territory</span><strong>{user?.territory || "—"}</strong></div>
          </div>
        </section>

        <section className="card" aria-labelledby="pw-title">
          <div className="card-head ruled"><h2 className="card-title" id="pw-title"><KeyRound aria-hidden="true" /> Change password</h2></div>
          <form className="card-pad form-stack" onSubmit={submit}>
            <div className="field">
              <label className="label" htmlFor="pw-cur">Current password</label>
              <input id="pw-cur" className="input" type="password" required autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
            </div>
            <div className="field">
              <label className="label" htmlFor="pw-new">New password</label>
              <input id="pw-new" className="input" type="password" required minLength={8} autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
              <p className="hint" style={{ margin: "4px 0 0" }}>At least 8 characters with a letter and a number.</p>
            </div>
            <div className="field">
              <label className="label" htmlFor="pw-conf">Confirm new password</label>
              <input id="pw-conf" className="input" type="password" required autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
            </div>
            {(localErr || change.isError) && <div className="alert alert-error" role="alert"><span>{localErr || errMsg(change.error)}</span></div>}
            <div><button type="submit" className="btn btn-primary" disabled={change.isPending}>{change.isPending && <Loader2 className="spin" aria-hidden="true" />} Update password</button></div>
          </form>
        </section>
      </div>
    </div>
  );
}
