import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Mail, Lock, Eye, EyeOff, AlertTriangle, ShieldCheck, Users, Briefcase } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import Logo from "../components/Logo.jsx";
import Modal from "../components/Modal.jsx";
import api from "../api/client.js";
import { errMsg } from "../utils/format.js";

/* ---- Illustration helpers (decorative only) ---------------------------- */

/** Smooth closed blob for the faint contour lines. */
function blobPath(cx, cy, r, seed) {
  const n = 9;
  const pts = Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    const wob = 1 + 0.13 * Math.sin(a * 2 + seed) + 0.08 * Math.cos(a * 3 + seed * 1.7);
    return [cx + Math.cos(a) * r * wob, cy + Math.sin(a) * r * wob * 0.82];
  });
  let d = "";
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    if (i === 0) d += `M${p1[0].toFixed(1)} ${p1[1].toFixed(1)}`;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + "Z";
}

/** Catmull-Rom spline through points. */
function splinePath(pts) {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(i + 2, pts.length - 1)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0]} ${p2[1]}`;
  }
  return d;
}

const STOPS = [
  { name: "Gulberg", x: 96, y: 292, visited: true, cls: "p1", left: true },
  { name: "Model Town", x: 222, y: 214, visited: true, cls: "p2" },
  { name: "DHA", x: 350, y: 262, visited: true, cls: "p3" },
  { name: "Johar Town", x: 470, y: 128, visited: false, cls: "p4" },
];

function RouteIllustration() {
  const full = splinePath([[28, 338], ...STOPS.map((s) => [s.x, s.y]), [536, 78]]);
  const done = splinePath([[28, 338], ...STOPS.slice(0, 3).map((s) => [s.x, s.y])]);

  return (
    <svg className="login-illus-svg" viewBox="0 0 560 380" role="img" aria-label="A field route connecting four visits across Lahore">
      {/* planned route */}
      <path d={full} fill="none" stroke="rgba(255,255,255,.38)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 9" />
      {/* completed part of the route */}
      <path className="route-path" d={done} pathLength="1" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />

      {STOPS.map((s) => {
        const w = s.name.length * 7.6 + 26;
        return (
          <g key={s.name} transform={`translate(${s.x} ${s.y})`}>
            <g className={`pin ${s.cls}`}>
              <path
                d="M0 0C0 0-14-15-14-24a14 14 0 0 1 28 0C14-15 0 0 0 0Z"
                fill={s.visited ? "#fff" : "#087F5B"}
                stroke="#fff"
                strokeWidth="2.5"
              />
              {s.visited ? (
                <path d="M-5.5-24.500 -1.500-20.500 6-28.500" fill="none" stroke="#087F5B" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <circle cx="0" cy="-24" r="5" fill="#fff" />
              )}
              <rect x={s.left ? -22 - w : 22} y="-40" width={w} height="30" rx="9" fill="rgba(255,255,255,.14)" stroke="rgba(255,255,255,.34)" />
              <text x={s.left ? -9 - w : 35} y="-20" fill="#fff" fontSize="14" fontWeight="600" fontFamily="Inter, system-ui, sans-serif">
                {s.name}
              </text>
            </g>
          </g>
        );
      })}

      {/* a single capsule: the only literal pharma cue */}
      <g transform="translate(436 292) rotate(-32)" opacity=".9">
        <rect x="-44" y="-15" width="88" height="30" rx="15" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="2" />
        <path d="M0-15H29A15 15 0 0 1 29 15H0Z" fill="rgba(255,255,255,.22)" />
        <line x1="0" y1="-15" x2="0" y2="15" stroke="rgba(255,255,255,.55)" strokeWidth="2" />
      </g>
    </svg>
  );
}

function Backdrop() {
  const rings = useMemo(() => [60, 120, 180, 240, 300, 360].map((r, i) => blobPath(760, 250, r, 1.1 + i * 0.15)), []);
  return (
    <svg className="layer" viewBox="0 0 800 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <path d="M0 640C180 600 360 700 800 560V1000H0Z" fill="#066B4C" />
      <path d="M0 780C220 740 440 840 800 740V1000H0Z" fill="#055A40" opacity=".7" />
      <g fill="none" stroke="#fff" strokeOpacity=".085" strokeWidth="1.5">
        {rings.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
    </svg>
  );
}

/* ---- Page ---------------------------------------------------------------- */

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const user = await login(email, password);
      if (user.role === "MR") navigate("/mr");
      else if (user.role === "Manager") navigate("/manager");
      else navigate("/admin");
    } catch (err) {
      setError(err.response?.data?.message || "Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(role) {
    const map = {
      Admin: "admin@fieldforce.com",
      Manager: "manager@fieldforce.com",
      MR: "mr1@fieldforce.com",
    };
    setEmail(map[role]);
    setPassword("password123");
  }

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotMsg, setForgotMsg] = useState("");
  const [forgotBusy, setForgotBusy] = useState(false);

  async function sendForgot(e) {
    e.preventDefault();
    setForgotBusy(true);
    try {
      const res = await api.post("/auth/forgot", { email: forgotEmail });
      setForgotMsg(res.data.message);
    } catch (err) {
      setForgotMsg(errMsg(err));
    } finally {
      setForgotBusy(false);
    }
  }

  const demos = [
    { role: "Admin", Icon: ShieldCheck, note: "Company view" },
    { role: "Manager", Icon: Users, note: "Team view" },
    { role: "MR", Icon: Briefcase, note: "Field view" },
  ];

  return (
    <div className="login">
      <section className="login-art" aria-label="About FieldForce">
        <Backdrop />
        <div className="login-brand">
          <Logo size={44} tone="light" />
          <span>FieldForce</span>
        </div>

        <div className="login-illus">
          <RouteIllustration />
        </div>

        <div className="login-hero">
          <h2>Every visit planned, logged and accounted for.</h2>
          <p>Tour plans, call reports, attendance and expenses for your whole pharma field team, together in one place.</p>
          <div className="login-foot">Driving Excellence in Healthcare</div>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-box">
          <div className="brand-mobile">
            <Logo size={38} />
            <span className="brand-name">FieldForce</span>
          </div>

          <h1>Welcome back</h1>
          <p className="lead">Sign in to your FieldForce account to plan visits, log calls and keep your team moving.</p>

          <form onSubmit={handleSubmit} noValidate={false}>
            <div className="field">
              <label className="label" htmlFor="email">
                Email address
              </label>
              <div className="input-group">
                <Mail className="lead" aria-hidden="true" />
                <input
                  id="email"
                  className="input"
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@fieldforce.com"
                />
              </div>
            </div>

            <div className="field">
              <label className="label" htmlFor="password">
                Password
              </label>
              <div className="input-group">
                <Lock className="lead" aria-hidden="true" />
                <input
                  id="password"
                  className="input"
                  style={{ paddingRight: 48 }}
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  className="trail"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </div>

            <div style={{ textAlign: "right", margin: "-4px 0 12px" }}>
              <button type="button" onClick={() => { setForgotOpen(true); setForgotMsg(""); setForgotEmail(email); }} style={{ fontSize: 13, fontWeight: 600, color: "var(--green-700)", textDecoration: "underline" }}>
                Forgot password?
              </button>
            </div>

            {error && (
              <div className="alert alert-error" role="alert">
                <AlertTriangle aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" disabled={loading} className="btn btn-primary btn-lg btn-block" aria-busy={loading}>
              {loading && <Loader2 className="spin" aria-hidden="true" />}
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="login-divider">Demo accounts</div>
          <div className="demo-grid">
            {demos.map(({ role, Icon, note }) => (
              <button key={role} type="button" className="demo-btn" onClick={() => fillDemo(role)}>
                <Icon aria-hidden="true" />
                <span>
                  {role}
                  <br />
                  <small>{note}</small>
                </span>
              </button>
            ))}
          </div>
          <p className="login-note">Selecting one fills in the email and the shared demo password.</p>
        </div>
      </section>
      <Modal open={forgotOpen} onClose={() => setForgotOpen(false)} title="Forgot password" icon={Lock}>
        <form onSubmit={sendForgot} className="form-stack">
          <p className="hint">Enter your account email. The administrator will be notified and will set a new password for you.</p>
          <div className="field">
            <label className="label" htmlFor="forgot-email">Email address</label>
            <input id="forgot-email" className="input" type="email" required value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} />
          </div>
          {forgotMsg && <div className="alert" role="status"><span>{forgotMsg}</span></div>}
          <div className="modal-foot" style={{ marginTop: 4 }}>
            <button type="button" className="btn btn-neutral" onClick={() => setForgotOpen(false)}>Close</button>
            <button type="submit" disabled={forgotBusy} className="btn btn-primary">{forgotBusy ? "Sending…" : "Request reset"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
