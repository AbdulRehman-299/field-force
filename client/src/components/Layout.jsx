import React, { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Home, Search, Bell, ChevronDown, LogOut, ClipboardCheck, Wallet, CalendarOff, CalendarCheck, CheckCircle2, Map, X, UserCircle } from "lucide-react";
import api from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import Logo from "./Logo.jsx";
import { Avatar } from "./ui.jsx";
import { useToast } from "./Toast.jsx";
import { flushQueue, pendingCount } from "../utils/offlineQueue.js";

/** Closes a popover on outside click or Escape. */
function useDismiss(open, close) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    function onDown(e) {
      if (ref.current && !ref.current.contains(e.target)) close();
    }
    function onKey(e) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

/** Reminders derived from data the portal already loads. Nothing is stored or invented. */
function useNotifications(role) {
  const isManager = role === "Manager";
  const isMR = role === "MR";

  const { data: plans = [] } = useQuery({ queryKey: ["tourplans"], queryFn: async () => (await api.get("/tourplans")).data, enabled: isManager });
  const { data: expenses = [] } = useQuery({ queryKey: ["expenses"], queryFn: async () => (await api.get("/expenses")).data, enabled: isManager });
  const { data: leaves = [] } = useQuery({ queryKey: ["leaves"], queryFn: async () => (await api.get("/leaves")).data, enabled: isManager });
  const { data: managerLogs = [] } = useQuery({ queryKey: ["calllogs"], queryFn: async () => (await api.get("/calllogs")).data, enabled: isManager });
  const { data: attToday } = useQuery({ queryKey: ["attendance-overview", "bell"], queryFn: async () => (await api.get("/attendance/overview")).data, enabled: isManager, refetchInterval: 120000 });
  const { data: stored } = useQuery({ queryKey: ["notifications"], queryFn: async () => (await api.get("/notifications")).data, refetchInterval: 60000 });
  const { data: mr } = useQuery({ queryKey: ["dashboard-mr"], queryFn: async () => (await api.get("/dashboard/mr")).data, enabled: isMR });

  return useMemo(() => {
    const items = [];
    if (isManager) {
      const p = plans.filter((x) => x.status === "Pending").length;
      const e = expenses.filter((x) => x.status === "Pending").length;
      const l = leaves.filter((x) => x.status === "Pending").length;
      const f = managerLogs.filter((x) => x.verification === "Flagged");
      if (f.length) items.push({ id: "f", Icon: ClipboardCheck, title: `${f.length} flagged visit${f.length > 1 ? "s" : ""} to review`, text: f.slice(0, 2).map((x) => `${x.user?.name} at ${x.contact?.name}`).join(", ") + (f.length > 2 ? "…" : ""), to: "/manager/visits", n: f.length });
      const np = attToday?.totals?.notPunched || 0;
      const fl = (attToday?.rows || []).filter((r) => r.flagged && r.status !== "Missed" && r.status !== "Not punched in");
      if (np) items.push({ id: "np", Icon: CalendarCheck, title: `${np} team member${np > 1 ? "s have" : " has"} not punched in today`, text: "Deadline " + (attToday?.lateAfter || "09:00"), to: "/manager/attendance", n: np });
      if (fl.length) items.push({ id: "fl", Icon: CalendarCheck, title: `${fl.length} late or wrong-location punch-in${fl.length > 1 ? "s" : ""} today`, text: fl.slice(0, 2).map((x) => x.user.name).join(", "), to: "/manager/attendance", n: fl.length });
      if (p) items.push({ id: "p", Icon: ClipboardCheck, title: `${p} tour plan${p > 1 ? "s" : ""} to review`, text: "Waiting for your approval", to: "/manager/approvals", n: p });
      if (e) items.push({ id: "e", Icon: Wallet, title: `${e} expense claim${e > 1 ? "s" : ""} to review`, text: "Waiting for your approval", to: "/manager/approvals", n: e });
      if (l) items.push({ id: "l", Icon: CalendarOff, title: `${l} leave request${l > 1 ? "s" : ""} to review`, text: "Waiting for your approval", to: "/manager/approvals", n: l });
    }
    if (isMR && mr) {
      if (!mr.attendanceToday?.punchIn) items.push({ id: "a", Icon: CalendarCheck, title: "You haven't punched in today", text: "Mark your attendance to start the day", to: "/mr/attendance", n: 1 });
      if (mr.pendingExpenses > 0) items.push({ id: "x", Icon: Wallet, title: `${mr.pendingExpenses} expense claim${mr.pendingExpenses > 1 ? "s" : ""} pending`, text: "Awaiting manager approval", to: "/mr/expenses", n: mr.pendingExpenses });
      if (!mr.activePlan) items.push({ id: "t", Icon: Map, title: "No approved tour plan", text: "Create a plan and submit it for approval", to: "/mr/plan", n: 1 });
    }
    // Stored notifications (created by the server on approvals, flags, resets, etc.)
    for (const n of stored?.items || []) {
      if (n.read) continue;
      items.push({ id: `s:${n._id}`, serverId: n._id, Icon: Bell, title: n.title, text: n.text, to: n.link || "/", n: 1 });
    }
    return items;
  }, [isManager, isMR, plans, expenses, leaves, mr, managerLogs, stored, attToday]);
}

export default function Layout({ navItems, portalLabel, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  // Replay offline-queued actions (punch-in, visits) when the connection is back.
  useEffect(() => {
    async function sync() {
      if (!pendingCount() || !navigator.onLine) return;
      const r = await flushQueue(api);
      if (r.sent) {
        toast.success(`${r.sent} offline action${r.sent > 1 ? "s" : ""} synced.`);
        queryClient.invalidateQueries();
      }
      if (r.dropped) toast.error(`${r.dropped} offline action${r.dropped > 1 ? "s were" : " was"} rejected by the server.`);
    }
    sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { pathname } = useLocation();

  const [bellOpen, setBellOpen] = useState(false);
  const { data: unreadData } = useQuery({ queryKey: ["chat-unread"], queryFn: async () => (await api.get("/chat/unread-count")).data, refetchInterval: 8000 });
  const unreadChat = unreadData?.total || 0;
  const [menuOpen, setMenuOpen] = useState(false);
  const [q, setQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  const dismissStorageKey = user?.id ? `ff_dismissed_notifs_${user.id}` : null;
  const [dismissedKeys, setDismissedKeys] = useState(() => {
    if (!dismissStorageKey) return [];
    try {
      const saved = sessionStorage.getItem(dismissStorageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!dismissStorageKey) {
      setDismissedKeys([]);
      return;
    }
    try {
      const saved = sessionStorage.getItem(dismissStorageKey);
      setDismissedKeys(saved ? JSON.parse(saved) : []);
    } catch {
      setDismissedKeys([]);
    }
  }, [dismissStorageKey]);

  const bellRef = useDismiss(bellOpen, () => setBellOpen(false));
  const menuRef = useDismiss(menuOpen, () => setMenuOpen(false));
  const searchRef = useDismiss(searchOpen, () => setSearchOpen(false));

  const rawNotifications = useNotifications(user?.role);
  const notifications = useMemo(
    () =>
      rawNotifications
        .map((n) => ({ ...n, sig: `${n.id}:${n.title}` }))
        .filter((n) => !dismissedKeys.includes(n.sig)),
    [rawNotifications, dismissedKeys]
  );
  const badgeCount = notifications.reduce((s, n) => s + n.n, 0);

  function markStoredRead(n) {
    if (!n.serverId) return;
    api.put(`/notifications/${n.serverId}/read`).then(() => queryClient.invalidateQueries({ queryKey: ["notifications"] })).catch(() => {});
  }

  function dismissNotification(sig) {
    const hit = notifications.find((n) => n.sig === sig);
    if (hit) markStoredRead(hit);
    setDismissedKeys((prev) => {
      const next = prev.includes(sig) ? prev : [...prev, sig];
      if (dismissStorageKey) {
        try {
          sessionStorage.setItem(dismissStorageKey, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  }

  function clearAllNotifications() {
    if (notifications.some((n) => n.serverId)) {
      api.put("/notifications/read-all").then(() => queryClient.invalidateQueries({ queryKey: ["notifications"] })).catch(() => {});
    }
    const allSigs = notifications.map((n) => n.sig);
    setDismissedKeys((prev) => {
      const next = Array.from(new Set([...prev, ...allSigs]));
      if (dismissStorageKey) {
        try {
          sessionStorage.setItem(dismissStorageKey, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  }

  useEffect(() => {
    setBellOpen(false);
    setMenuOpen(false);
    setSearchOpen(false);
    setQ("");
  }, [pathname]);

  function handleLogout() {
    logout();
    navigate("/login");
  }

  const roleWord = portalLabel.replace(" Portal", "");
  const current = navItems.find((i) => (i.end ? pathname === i.to : pathname.startsWith(i.to)));
  const pageLabel = current ? (current.end ? `${roleWord} ${current.label}` : current.label) : portalLabel;

  const matches = q.trim() ? navItems.filter((i) => i.label.toLowerCase().includes(q.trim().toLowerCase())) : [];

  function onSearchKey(e) {
    if (e.key === "Enter" && matches[0]) {
      navigate(matches[0].to);
    }
  }

  return (
    <div className="app">
      <aside className="sidebar" aria-label="Primary">
        <div className="brand">
          <Logo size={42} tone="light" />
          <div className="brand-text">
            <div className="brand-name">FieldForce</div>
            <div className="brand-portal">{portalLabel}</div>
          </div>
        </div>

        <nav className="nav">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} title={item.label} className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
              <item.icon aria-hidden="true" />
              <span>{item.label}</span>
              {item.to === "/messages" && unreadChat > 0 && <b className="nav-unread" aria-label={`${unreadChat} unread messages`}>{unreadChat > 99 ? "99+" : unreadChat}</b>}
            </NavLink>
          ))}
        </nav>

        <div className="side-user">
          <Avatar name={user?.name} />
          <div className="side-user-meta">
            <strong>{user?.name}</strong>
            <span>{user?.role}</span>
          </div>
          <button type="button" className="side-logout" onClick={handleLogout} aria-label="Sign out" title="Sign out">
            <LogOut aria-hidden="true" />
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="mobile-brand">
            <Logo size={30} />
          </div>
          <div className="crumbs">
            <Link to={navItems[0].to} aria-label="Go to portal home">
              <Home />
            </Link>
            <span className="sep">/</span>
            <span className="here">{pageLabel}</span>
          </div>

          <div className="topbar-search" ref={searchRef} role="search">
            <Search aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={onSearchKey}
              placeholder="Jump to a page…"
              aria-label="Jump to a page"
            />
            {searchOpen && q.trim() && (
              <div className="popover search-pop">
                {matches.length === 0 ? (
                  <div className="popover-empty">No pages match “{q.trim()}”.</div>
                ) : (
                  matches.map((i) => (
                    <button key={i.to} type="button" className="popover-item" onClick={() => navigate(i.to)}>
                      <span className="ico">
                        <i.icon />
                      </span>
                      <span>
                        {i.label}
                        <small>{portalLabel}</small>
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="topbar-right">
            <div className="popover-wrap" ref={bellRef}>
              <button
                type="button"
                className="icon-btn"
                aria-label={badgeCount ? `Notifications, ${badgeCount} need attention` : "Notifications"}
                aria-expanded={bellOpen}
                onClick={() => {
                  setBellOpen((o) => !o);
                  setMenuOpen(false);
                }}
              >
                <Bell />
                {badgeCount > 0 && <span className="badge-dot">{badgeCount > 99 ? "99+" : badgeCount}</span>}
              </button>
              {bellOpen && (
                <div className="popover">
                  <div className="popover-head" style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                    <div>
                      <strong>Notifications</strong>
                      <span>{badgeCount ? `${badgeCount} item${badgeCount > 1 ? "s" : ""} need your attention` : "Nothing needs your attention"}</span>
                    </div>
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={clearAllNotifications}
                        style={{ fontSize: 12, fontWeight: 600, color: "var(--green-700)", padding: "2px 6px", borderRadius: 6, flexShrink: 0 }}
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                  <div className="popover-sep" />
                  {notifications.length === 0 ? (
                    <div className="popover-empty">
                      <CheckCircle2 style={{ width: 28, height: 28, color: "var(--green-500)", display: "block", margin: "0 auto 8px" }} />
                      You're all caught up.
                    </div>
                  ) : (
                    <div className="popover-scroll">
                    {notifications.map((n) => (
                      <div key={n.sig} className="popover-item" style={{ padding: 0, gap: 0 }}>
                        <button
                          type="button"
                          onClick={() => { markStoredRead(n); navigate(n.to); }}
                          style={{ flex: 1, display: "flex", alignItems: "center", gap: 12, padding: "10px 6px 10px 12px", textAlign: "left", minWidth: 0 }}
                        >
                          <span className="ico">
                            <n.Icon />
                          </span>
                          <span style={{ minWidth: 0 }}>
                            {n.title}
                            <small>{n.text}</small>
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Dismiss ${n.title}`}
                          title="Dismiss"
                          onClick={() => dismissNotification(n.sig)}
                          style={{ flex: "none", width: 28, height: 28, marginRight: 6, borderRadius: 6, display: "grid", placeItems: "center", color: "var(--text-3)" }}
                        >
                          <X style={{ width: 15, height: 15 }} />
                        </button>
                      </div>
                    ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <span className="vr" aria-hidden="true" />

            <div className="popover-wrap" ref={menuRef}>
              <button
                type="button"
                className="profile-btn"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => {
                  setMenuOpen((o) => !o);
                  setBellOpen(false);
                }}
              >
                <Avatar name={user?.name} />
                <span className="profile-meta">
                  <strong>{user?.name}</strong>
                  <span>{user?.role}</span>
                </span>
                <ChevronDown aria-hidden="true" />
              </button>
              {menuOpen && (
                <div className="popover narrow" role="menu">
                  <div className="popover-head">
                    <strong>{user?.name}</strong>
                    <span>{user?.email}</span>
                    {(user?.employeeCode || user?.territory) && (
                      <span style={{ display: "block", marginTop: 2 }}>
                        {[user?.employeeCode, user?.territory].filter(Boolean).join(" • ")}
                      </span>
                    )}
                  </div>
                  <div className="popover-sep" />
                  <button type="button" className="popover-item" role="menuitem" onClick={() => navigate("/profile")}>
                    <UserCircle style={{ width: 18, height: 18 }} /> My profile
                  </button>
                  <button type="button" className="popover-item danger" role="menuitem" onClick={handleLogout}>
                    <LogOut style={{ width: 18, height: 18 }} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="content" key={pathname}>{children}</main>

        <footer className="footer">&copy; {new Date().getFullYear()} FieldForce Pharma Management System. All rights reserved.</footer>
      </div>

      <nav className="bottom-nav" aria-label="Primary">
        {navItems.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? "active" : "")}>
            <item.icon aria-hidden="true" />
            <span>{item.label}</span>
            {item.to === "/messages" && unreadChat > 0 && <b className="nav-unread dot" aria-label={`${unreadChat} unread messages`}>{unreadChat > 99 ? "99+" : unreadChat}</b>}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
