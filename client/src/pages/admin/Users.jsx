import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, UserX, Search, Loader2, UserPlus, AlertTriangle, Users as UsersIcon, ChevronRight, User, Mail, Lock, Hash, MapPin, ShieldCheck, Briefcase } from "lucide-react";
import api from "../../api/client.js";
import Modal from "../../components/Modal.jsx";
import ConfirmDialog from "../../components/ConfirmDialog.jsx";
import { Avatar, PageHeader, TableEmpty, RowSkeleton } from "../../components/ui.jsx";
import { useToast } from "../../components/Toast.jsx";
import { errMsg } from "../../utils/format.js";
import Pager, { usePaged } from "../../components/Pager.jsx";

const blank = () => ({ name: "", email: "", password: "", role: "MR", manager: "", territory: "", employeeCode: "" });
const roleBadge = { Admin: "badge-ok", Manager: "badge-warn", MR: "badge-muted" };
const ROLE_CARDS = [
  { v: "MR", Icon: Briefcase, note: "Field rep" },
  { v: "Manager", Icon: UsersIcon, note: "Leads a team" },
  { v: "Admin", Icon: ShieldCheck, note: "Full access" },
];

export default function Users() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(blank());
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [toDeactivate, setToDeactivate] = useState(null);

  const { data: users = [], isLoading } = useQuery({ queryKey: ["all-users"], queryFn: async () => (await api.get("/users")).data });
  const { data: managers = [] } = useQuery({ queryKey: ["managers"], queryFn: async () => (await api.get("/users/managers/list")).data });

  const createUser = useMutation({
    mutationFn: (payload) => api.post("/users", payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-users"] });
      queryClient.invalidateQueries({ queryKey: ["managers"] });
      setModalOpen(false);
      setForm(blank());
    },
  });

  const deactivate = useMutation({
    mutationFn: (id) => api.delete(`/users/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["all-users"] }),
  });

  function submit(e) {
    e.preventDefault();
    createUser.mutate(
      { ...form, manager: form.role === "MR" ? form.manager || null : null },
      { onSuccess: () => toast.success(`${form.name} was added.`) }
    );
  }

  function confirmDeactivate() {
    const u = toDeactivate;
    deactivate.mutate(u._id, {
      onSuccess: () => { toast.success(`${u.name} was deactivated.`); setToDeactivate(null); },
      onError: (e) => { toast.error(errMsg(e)); setToDeactivate(null); },
    });
  }

  const filteredAll = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(
      (u) =>
        (roleFilter === "All" || u.role === roleFilter) &&
        (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || (u.employeeCode || "").toLowerCase().includes(q))
    );
  }, [users, search, roleFilter]);
  const paged = usePaged(filteredAll, 10);
  const filtered = paged.slice;

  return (
    <div className="page">
      <PageHeader title="Users" subtitle="Manage accounts and reporting hierarchy.">
        <button type="button" onClick={() => { createUser.reset(); setModalOpen(true); }} className="btn btn-primary">
          <Plus aria-hidden="true" /> New user
        </button>
      </PageHeader>

      <section className="card">
        <div className="toolbar">
          <div className="input-group search grow">
            <Search className="lead" aria-hidden="true" />
            <input type="search" className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, email or code…" aria-label="Search users" />
          </div>
          <select className="select" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter by role">
            <option value="All">All roles</option>
            <option value="Admin">Admin</option>
            <option value="Manager">Manager</option>
            <option value="MR">Medical rep</option>
          </select>
          <span className="spacer">{filteredAll.length} of {users.length} users</span>
        </div>

        <div className="table-wrap">
          <table className="table stack-sm">
            <thead>
              <tr><th>Name</th><th>Role</th><th>Manager</th><th>Territory</th><th className="r">Action</th></tr>
            </thead>
            <tbody>
              {isLoading && <RowSkeleton colSpan={5} />}
              {filtered.map((u) => (
                <tr
                  key={u._id}
                  onClick={() => navigate(`/admin/users/${u._id}`)}
                  style={{ ...(u.isActive === false ? { opacity: 0.6 } : {}), cursor: "pointer" }}
                >
                  <td data-label="Name" className="lead-cell">
                    <div className="who">
                      <Avatar name={u.name} />
                      <div style={{ minWidth: 0 }}>
                        <div className="who-name">{u.name}</div>
                        <div className="who-sub">{u.email}</div>
                      </div>
                    </div>
                  </td>
                  <td data-label="Role">
                    <span className={`badge badge-sq ${roleBadge[u.role] || "badge-muted"}`}>{u.role}</span>
                    {u.isActive === false && <span className="badge badge-sq badge-bad" style={{ marginLeft: 6 }}>Inactive</span>}
                  </td>
                  <td data-label="Manager">{u.manager?.name || "—"}</td>
                  <td data-label="Territory">{u.territory || "—"}</td>
                  <td className="r act">
                    <div className="row-actions">
                      <Link
                        to={`/admin/users/${u._id}`}
                        onClick={(ev) => ev.stopPropagation()}
                        className="btn btn-neutral btn-sm"
                      >
                        View <ChevronRight aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setToDeactivate(u);
                        }}
                        className="btn btn-icon btn-danger-soft"
                        aria-label={`Deactivate ${u.name}`}
                        title="Deactivate user"
                      >
                        <UserX aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!isLoading && filteredAll.length === 0 && (
                <TableEmpty colSpan={5} icon={UsersIcon} title="No users found" text={users.length ? "Try a different search or role filter." : "Create the first account to get started."} />
              )}
            </tbody>
          </table>
        </div>
        <Pager {...paged} />
      </section>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create user" icon={UserPlus}>
        <form onSubmit={submit} className="form-stack">
          <p className="form-intro">Create a sign-in account. The person can log in with this email and password straight away.</p>

          <div className="form-section">Account details</div>
          <div className="form-grid">
            <div className="field">
              <label className="label" htmlFor="u-name">Full name</label>
              <div className="input-group">
                <User className="lead" aria-hidden="true" />
                <input id="u-name" className="input" required placeholder="e.g. Ayesha Khan" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
            </div>
            <div className="field">
              <label className="label" htmlFor="u-code">Employee code <span className="opt">(optional)</span></label>
              <div className="input-group">
                <Hash className="lead" aria-hidden="true" />
                <input id="u-code" className="input" placeholder="e.g. FF-014" value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} />
              </div>
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="u-email">Email</label>
            <div className="input-group">
              <Mail className="lead" aria-hidden="true" />
              <input id="u-email" className="input" type="email" required placeholder="name@company.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="u-pass">Password</label>
            <div className="input-group">
              <Lock className="lead" aria-hidden="true" />
              <input id="u-pass" className="input" type="password" required minLength={8} placeholder="At least 8 characters, letters and numbers" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
          </div>

          <div className="form-section">Role and area</div>
          <div className="role-pick" role="radiogroup" aria-label="Role">
            {ROLE_CARDS.map(({ v, Icon, note }) => (
              <button key={v} type="button" role="radio" aria-checked={form.role === v} className={`role-card ${form.role === v ? "on" : ""}`} onClick={() => setForm({ ...form, role: v })}>
                <Icon aria-hidden="true" />
                <strong>{v}</strong>
                <span>{note}</span>
              </button>
            ))}
          </div>
          <div className="form-grid">
            <div className="field">
              <label className="label" htmlFor="u-terr">Territory <span className="opt">(optional)</span></label>
              <div className="input-group">
                <MapPin className="lead" aria-hidden="true" />
                <input id="u-terr" className="input" placeholder="e.g. Gulberg, DHA" value={form.territory} onChange={(e) => setForm({ ...form, territory: e.target.value })} />
              </div>
            </div>
            {form.role === "MR" && (
              <div className="field">
                <label className="label" htmlFor="u-mgr">Assign manager</label>
                <select id="u-mgr" className="select" value={form.manager} onChange={(e) => setForm({ ...form, manager: e.target.value })}>
                  <option value="">None</option>
                  {managers.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}
                </select>
              </div>
            )}
          </div>
          {createUser.isError && <div className="alert alert-error" role="alert"><AlertTriangle aria-hidden="true" /><span>{errMsg(createUser.error)}</span></div>}
          <div className="modal-foot" style={{ marginTop: 4 }}>
            <button type="button" className="btn btn-neutral" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" disabled={createUser.isPending} className="btn btn-primary">
              {createUser.isPending && <Loader2 className="spin" aria-hidden="true" />}
              {createUser.isPending ? "Creating…" : "Create user"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!toDeactivate}
        title="Deactivate this user?"
        message={toDeactivate ? `${toDeactivate.name} will lose access to FieldForce. Their past records are kept.` : ""}
        confirmLabel="Deactivate"
        loading={deactivate.isPending}
        onConfirm={confirmDeactivate}
        onClose={() => setToDeactivate(null)}
      />
    </div>
  );
}
