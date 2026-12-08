import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarCheck,
  CalendarOff,
  ChevronRight,
  ClipboardList,
  Fingerprint,
  KeyRound,
  MapPin,
  Receipt,
  TrendingUp,
  User as UserIcon,
  Users as UsersIcon,
  Wallet,
} from "lucide-react";
import api from "../../api/client.js";
import KpiCard from "../../components/KpiCard.jsx";
import StatusChip from "../../components/StatusChip.jsx";
import { Avatar, EmptyState, PageHeader, TableEmpty } from "../../components/ui.jsx";
import { errMsg, fmtDate, fmtMoney, fmtTime } from "../../utils/format.js";
import { useToast } from "../../components/Toast.jsx";

const roleBadge = { Admin: "badge-ok", Manager: "badge-warn", MR: "badge-muted" };

const TABS = [
  { key: "visits", label: "Visits", icon: ClipboardList },
  { key: "expenses", label: "Expenses", icon: Receipt },
  { key: "attendance", label: "Attendance", icon: Fingerprint },
  { key: "leaves", label: "Leaves", icon: CalendarOff },
];

function worked(inT, outT) {
  if (!inT || !outT) return "—";
  const mins = Math.max(0, Math.round((new Date(outT) - new Date(inT)) / 60000));
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
}

function PasswordValue({ value }) {
  const [visible, setVisible] = useState(false);
  if (!value) return <span className="muted" style={{ fontWeight: 400 }}>Not recorded yet. Shows after the user's next login, or set a new password below.</span>;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <span style={{ fontFamily: "monospace", userSelect: "all" }}>{visible ? value : "••••••••"}</span>
      <button type="button" className="btn btn-sm btn-neutral" onClick={() => setVisible((v) => !v)}>{visible ? "Hide" : "Show"}</button>
    </span>
  );
}

function ResetPassword({ userId, name }) {
  const [pw, setPw] = useState("");
  const [shown, setShown] = useState("");
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (password) => api.put(`/users/${userId}`, { password }),
    onSuccess: (_, password) => { setShown(password); setPw(""); queryClient.invalidateQueries({ queryKey: ["user-detail", userId] }); },
  });
  function generate() {
    const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let out = "";
    do {
      const bytes = crypto.getRandomValues(new Uint8Array(10));
      out = Array.from(bytes, (b) => chars[b % chars.length]).join("");
    } while (!/[A-Za-z]/.test(out) || !/\d/.test(out));
    setPw(out);
  }
  return (
    <section className="card" aria-labelledby="user-pw-title">
      <div className="card-head ruled">
        <h2 className="card-title" id="user-pw-title"><KeyRound aria-hidden="true" /> Password</h2>
      </div>
      <div className="card-pad stack" style={{ gap: 10 }}>
        <p className="hint">Passwords are stored encrypted, so the current one cannot be viewed. Set a new one for {name} and share it with them.</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input className="input" style={{ flex: 1, minWidth: 160 }} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (min 8, letters and numbers)" aria-label="New password" />
          <button type="button" className="btn btn-neutral" onClick={generate}>Generate</button>
          <button type="button" className="btn btn-primary" disabled={pw.length < 8 || save.isPending} onClick={() => save.mutate(pw)}>Set password</button>
        </div>
        {save.isError && <div className="alert alert-error" role="alert"><span>{errMsg(save.error)}</span></div>}
        {shown && (
          <div className="alert alert-info">
            <span>New password for {name}: <strong style={{ fontFamily: "monospace", userSelect: "all" }}>{shown}</strong> (shown once, copy it now)</span>
          </div>
        )}
      </div>
    </section>
  );
}

function Reassign({ user, onSaved }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: managers = [] } = useQuery({ queryKey: ["managers"], queryFn: async () => (await api.get("/users/managers/list")).data });
  const [manager, setManager] = useState(user.manager?._id || "");
  const [territory, setTerritory] = useState(user.territory || "");
  const save = useMutation({
    mutationFn: () => api.put(`/users/${user._id}`, { territory, ...(user.role === "MR" ? { manager: manager || null } : {}) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-detail", user._id] });
      queryClient.invalidateQueries({ queryKey: ["all-users"] });
      toast.success("Assignment updated.");
      onSaved?.();
    },
  });
  return (
    <section className="card" aria-labelledby="user-assign-title">
      <div className="card-head ruled">
        <h2 className="card-title" id="user-assign-title"><MapPin aria-hidden="true" /> Reassign</h2>
      </div>
      <div className="card-pad stack" style={{ gap: 10 }}>
        <div className="field">
          <label className="label" htmlFor="ra-terr">Territory</label>
          <input id="ra-terr" className="input" value={territory} onChange={(e) => setTerritory(e.target.value)} placeholder="e.g. Gulberg, DHA" />
        </div>
        {user.role === "MR" && (
          <div className="field">
            <label className="label" htmlFor="ra-mgr">Reporting manager</label>
            <select id="ra-mgr" className="select" value={manager} onChange={(e) => setManager(e.target.value)}>
              <option value="">No manager</option>
              {managers.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}
            </select>
          </div>
        )}
        {save.isError && <div className="alert alert-error" role="alert"><span>{errMsg(save.error)}</span></div>}
        <div><button type="button" className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>Save assignment</button></div>
      </div>
    </section>
  );
}

export default function UserDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState("visits");

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["user-detail", id],
    queryFn: async () => (await api.get(`/users/${id}`)).data,
  });

  if (isLoading) {
    return (
      <div className="page">
        <PageHeader title="User Details" subtitle="Loading representative profile and activity…">
          <Link to="/admin/users" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Users
          </Link>
        </PageHeader>
        <div className="card card-pad stack">
          <span className="skeleton" style={{ width: "40%", height: 22 }} />
          <span className="skeleton" style={{ width: "75%", height: 16 }} />
          <span className="skeleton" style={{ width: "60%", height: 16 }} />
        </div>
      </div>
    );
  }

  if (isError || !data?.user) {
    return (
      <div className="page">
        <PageHeader title="User Details">
          <Link to="/admin/users" className="btn btn-neutral">
            <ArrowLeft aria-hidden="true" /> Back to Users
          </Link>
        </PageHeader>
        <div className="card">
          <EmptyState
            icon={UserIcon}
            title="User not found"
            text={isError ? errMsg(error) : "This user profile could not be loaded."}
          >
            <Link to="/admin/users" className="btn btn-primary">
              Return to Users
            </Link>
          </EmptyState>
        </div>
      </div>
    );
  }

  const { user, team = [], visits = [], expenses = [], attendance = [], leaves = [] } = data;
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const approvedExpenses = expenses
    .filter((e) => e.status === "Approved")
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const counts = {
    visits: visits.length,
    expenses: expenses.length,
    attendance: attendance.length,
    leaves: leaves.length,
  };

  return (
    <div className="page">
      <PageHeader
        title={user.name}
        subtitle={[user.role, user.employeeCode, user.territory ? `Area: ${user.territory}` : null]
          .filter(Boolean)
          .join(" • ")}
      >
        <span className={`badge badge-sq ${roleBadge[user.role] || "badge-muted"}`}>{user.role}</span>
        <StatusChip status={user.isActive === false ? "Inactive" : "Active"} />
        <Link to="/admin/users" className="btn btn-neutral">
          <ArrowLeft aria-hidden="true" /> Back to Users
        </Link>
      </PageHeader>

      <div className="grid grid-kpi">
        <KpiCard
          label="Total Visits"
          value={visits.length}
          sub={user.territory || "All territories"}
          Icon={TrendingUp}
        />
        <KpiCard
          label="Expense Claims"
          value={expenses.length}
          sub={`${fmtMoney(approvedExpenses)} approved of ${fmtMoney(totalExpenses)}`}
          Icon={Wallet}
        />
        <KpiCard
          label="Attendance Days"
          value={attendance.length}
          sub={attendance[0] ? `Last: ${fmtDate(attendance[0].date)}` : "No punch records"}
          Icon={CalendarCheck}
        />
        <KpiCard
          label="Leave Requests"
          value={leaves.length}
          sub={`${leaves.filter((l) => l.status === "Pending").length} pending`}
          Icon={CalendarOff}
        />
      </div>

      <div className={team.length > 0 ? "grid grid-even" : ""}>
        <section className="card" aria-labelledby="user-profile-title">
          <div className="card-head ruled">
            <h2 className="card-title" id="user-profile-title">
              <UserIcon aria-hidden="true" /> Profile & Assigned Area
            </h2>
          </div>
          <div className="card-pad">
            <div className="who" style={{ marginBottom: 16 }}>
              <Avatar name={user.name} size="lg" />
              <div style={{ minWidth: 0 }}>
                <div className="who-name" style={{ fontSize: 16.5 }}>{user.name}</div>
                <div className="who-sub">{user.email}</div>
              </div>
            </div>
            <div className="meta-row">
              <span>Role</span>
              <strong>{user.role}</strong>
            </div>
            <div className="meta-row">
              <span>Employee code</span>
              <strong>{user.employeeCode || "—"}</strong>
            </div>
            <div className="meta-row">
              <span>Assigned area / territory</span>
              <strong>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <MapPin style={{ width: 15, height: 15, color: "var(--green-700)" }} aria-hidden="true" />
                  {user.territory || "Not assigned"}
                </span>
              </strong>
            </div>
            <div className="meta-row">
              <span>Current password</span>
              <strong><PasswordValue value={data?.currentPassword} /></strong>
            </div>
            <div className="meta-row">
              <span>Reporting manager</span>
              <strong>{user.manager?.name || "—"}</strong>
            </div>
            <div className="meta-row">
              <span>Account created</span>
              <strong>{fmtDate(user.createdAt)}</strong>
            </div>
          </div>
        </section>

        <ResetPassword userId={user._id} name={user.name} />
        {user.role !== "Admin" && <Reassign key={`${user.manager?._id}-${user.territory}`} user={user} />}

        {team.length > 0 && (
          <section className="card" aria-labelledby="user-team-title">
            <div className="card-head ruled">
              <h2 className="card-title" id="user-team-title">
                <UsersIcon aria-hidden="true" /> Assigned Representatives ({team.length})
              </h2>
            </div>
            <div className="table-wrap">
              <table className="table stack-sm">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Area</th>
                    <th className="r">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {team.map((mr) => (
                    <tr
                      key={mr._id}
                      onClick={() => navigate(`/admin/users/${mr._id}`)}
                      style={{ cursor: "pointer" }}
                    >
                      <td data-label="Name" className="lead-cell">
                        <div className="who">
                          <Avatar name={mr.name} size="sm" />
                          <div>
                            <div className="who-name">{mr.name}</div>
                            <div className="who-sub">{mr.employeeCode || mr.email}</div>
                          </div>
                        </div>
                      </td>
                      <td data-label="Area">{mr.territory || "—"}</td>
                      <td className="r act">
                        <Link
                          to={`/admin/users/${mr._id}`}
                          onClick={(ev) => ev.stopPropagation()}
                          className="btn btn-neutral btn-sm"
                        >
                          View <ChevronRight aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      <section className="card">
        <div className="tabs" role="tablist" aria-label="User activity" style={{ padding: "0 12px" }}>
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className="tab"
              onClick={() => setTab(t.key)}
            >
              <t.icon aria-hidden="true" /> {t.label} <span className="count">{counts[t.key]}</span>
            </button>
          ))}
        </div>

        {tab === "visits" && (
          <div className="table-wrap" role="tabpanel">
            <table className="table stack-sm">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Contact</th>
                  <th>Area / Territory</th>
                  <th>Products</th>
                  <th>Notes</th>
                  <th className="r">Details</th>
                </tr>
              </thead>
              <tbody>
                {visits.map((v) => (
                  <tr
                    key={v._id}
                    onClick={() => navigate(`/admin/reports/logs/${v._id}`)}
                    style={{ cursor: "pointer" }}
                  >
                    <td data-label="Date" className="nowrap">
                      <div className="strong num">{fmtDate(v.visitDate)}</div>
                      <div className="who-sub num">{fmtTime(v.visitDate)}</div>
                    </td>
                    <td data-label="Contact" className="lead-cell">
                      <div className="strong">{v.contact?.name || "Unknown Contact"}</div>
                      <div className="who-sub">
                        {[v.contact?.type, v.contact?.specialty].filter(Boolean).join(" • ") || "—"}
                      </div>
                    </td>
                    <td data-label="Area">
                      {v.contact?.territory ? (
                        <span className="badge badge-sq badge-ok">{v.contact.territory}</span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td data-label="Products" className="muted" style={{ maxWidth: 220 }}>
                      {v.productsDiscussed?.map((p) => p.name).filter(Boolean).join(", ") || "—"}
                    </td>
                    <td data-label="Notes" className="muted" style={{ maxWidth: 240 }}>
                      <span
                        style={{
                          display: "block",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {v.notes || "—"}
                      </span>
                    </td>
                    <td className="r act">
                      <Link
                        to={`/admin/reports/logs/${v._id}`}
                        onClick={(ev) => ev.stopPropagation()}
                        className="btn btn-neutral btn-sm"
                      >
                        View <ChevronRight aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
                {visits.length === 0 && (
                  <TableEmpty
                    colSpan={6}
                    icon={ClipboardList}
                    title="No visits logged"
                    text="This user has not logged any doctor or chemist visits yet."
                  />
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "expenses" && (
          <div className="table-wrap" role="tabpanel">
            <table className="table stack-sm">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th className="r">Details</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <tr
                    key={e._id}
                    onClick={() => navigate(`/admin/reports/expenses/${e._id}`)}
                    style={{ cursor: "pointer" }}
                  >
                    <td data-label="Date" className="strong num nowrap">{fmtDate(e.date)}</td>
                    <td data-label="Category" className="strong">{e.category}</td>
                    <td data-label="Description" className="muted" style={{ maxWidth: 280 }}>
                      {e.description || "—"}
                    </td>
                    <td data-label="Amount" className="strong num nowrap">{fmtMoney(e.amount)}</td>
                    <td data-label="Status"><StatusChip status={e.status} /></td>
                    <td className="r act">
                      <Link
                        to={`/admin/reports/expenses/${e._id}`}
                        onClick={(ev) => ev.stopPropagation()}
                        className="btn btn-neutral btn-sm"
                      >
                        View <ChevronRight aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
                {expenses.length === 0 && (
                  <TableEmpty
                    colSpan={6}
                    icon={Receipt}
                    title="No expense claims"
                    text="This user has not submitted any expense claims yet."
                  />
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "attendance" && (
          <div className="table-wrap" role="tabpanel">
            <table className="table stack-sm">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Punch in</th>
                  <th>Punch out</th>
                  <th>Hours worked</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {attendance.map((a) => (
                  <tr key={a._id}>
                    <td data-label="Date" className="strong num nowrap">{fmtDate(a.date)}</td>
                    <td data-label="Punch in" className="num">{a.punchIn ? fmtTime(a.punchIn) : "—"}</td>
                    <td data-label="Punch out" className="num">{a.punchOut ? fmtTime(a.punchOut) : "—"}</td>
                    <td data-label="Hours worked" className="num">{worked(a.punchIn, a.punchOut)}</td>
                    <td data-label="Status">
                      {!a.punchIn ? (
                        <span className="badge badge-muted">Not punched in</span>
                      ) : a.punchOut ? (
                        <span className="badge badge-ok">Day complete</span>
                      ) : (
                        <span className="badge badge-ok">Active</span>
                      )}
                    </td>
                  </tr>
                ))}
                {attendance.length === 0 && (
                  <TableEmpty
                    colSpan={5}
                    icon={Fingerprint}
                    title="No attendance records"
                    text="Daily punch-in and punch-out records will appear here."
                  />
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "leaves" && (
          <div className="table-wrap" role="tabpanel">
            <table className="table stack-sm">
              <thead>
                <tr>
                  <th>From</th>
                  <th>To</th>
                  <th>Reason</th>
                  <th>Manager comment</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {leaves.map((l) => (
                  <tr key={l._id}>
                    <td data-label="From" className="strong num nowrap">{fmtDate(l.fromDate)}</td>
                    <td data-label="To" className="num nowrap">{fmtDate(l.toDate)}</td>
                    <td data-label="Reason" className="muted" style={{ maxWidth: 260 }}>{l.reason || "—"}</td>
                    <td data-label="Manager comment" className="muted" style={{ maxWidth: 240 }}>
                      {l.managerComment || "—"}
                    </td>
                    <td data-label="Status"><StatusChip status={l.status} /></td>
                  </tr>
                ))}
                {leaves.length === 0 && (
                  <TableEmpty
                    colSpan={5}
                    icon={CalendarOff}
                    title="No leave requests"
                    text="Leave requests submitted by this user will appear here."
                  />
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
