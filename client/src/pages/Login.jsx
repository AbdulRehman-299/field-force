import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Mail, Lock, Eye, EyeOff, AlertTriangle, ShieldCheck, Users, Briefcase, ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import Logo from "../components/Logo.jsx";
import Modal from "../components/Modal.jsx";
import api from "../api/client.js";
import { errMsg } from "../utils/format.js";

/* ---- Animated background scene (decorative only) ------------------------ */

const NODES = [
  { name: "Cantt", x: 380, y: 250, d: "0s" },
  { name: "Wapda Town", x: 700, y: 210, d: "0.6s" },
  { name: "Gulberg", x: 260, y: 640, d: "1.2s" },
  { name: "Model Town", x: 520, y: 430, d: "1.8s" },
  { name: "DHA", x: 820, y: 560, d: "0.9s" },
  { name: "Johar Town", x: 1090, y: 330, d: "1.5s" },
  { name: "Iqbal Town", x: 1230, y: 720, d: "2.1s" },
  { name: "Bahria Town", x: 1360, y: 520, d: "0.3s" },
];

const ROUTES = [
  { d: "M260 640 C360 520 420 470 520 430 S720 600 820 560 S1000 330 1090 330 S1290 560 1360 520", dur: 16, begin: 0 },
  { d: "M380 250 C500 180 600 160 700 210 S980 380 1090 330", dur: 12, begin: -4 },
  { d: "M820 560 C950 700 1100 760 1230 720 S1330 600 1360 520", dur: 13, begin: -7 },
  { d: "M260 640 C200 500 250 330 380 250", dur: 9, begin: -2 },
  { d: "M520 430 C560 340 620 260 700 210", dur: 8, begin: -5 },
];

const FLOATERS = Array.from({ length: 18 }, (_, i) => ({
  type: ["cross", "pill", "ring"][i % 3],
  left: (i * 37 + 9) % 97,
  size: 12 + ((i * 13) % 22),
  dur: 24 + ((i * 7) % 20),
  delay: -((i * 5) % 30),
}));

function LoginScene() {
  const reduce = useMemo(() => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, []);
  return (
    <div className="scene" aria-hidden="true">
      <div className="scene-orbs">
        <i className="aurora a1" />
        <i className="aurora a2" />
        <i className="aurora a3" />
      </div>
      <div className="scene-grid" />
      <svg className="scene-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
        {ROUTES.map((r, i) => (
          <g key={i}>
            <path d={r.d} className="route-glow" />
            <path d={r.d} className="route-flow" />
            {!reduce && (
              <circle r="5.5" className="route-dot">
                <animateMotion dur={`${r.dur}s`} begin={`${r.begin}s`} repeatCount="indefinite" path={r.d} />
              </circle>
            )}
          </g>
        ))}
        {NODES.map((n) => (
          <g key={n.name} transform={`translate(${n.x} ${n.y})`}>
            <circle className="node-ring" r="16" style={{ animationDelay: n.d }} />
            <circle className="node-ring r2" r="16" style={{ animationDelay: n.d }} />
            <circle className="node-core" r="6" />
            <text className="node-label" x="18" y="5">{n.name}</text>
          </g>
        ))}
      </svg>
      <div className="scene-floaters">
        {FLOATERS.map((f, i) => (
          <i key={i} className={`fl ${f.type}`} style={{ "--l": `${f.left}%`, "--s": `${f.size}px`, "--dur": `${f.dur}s`, "--delay": `${f.delay}s` }} />
        ))}
      </div>
      <div className="scene-vignette" />
    </div>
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
      Admin: "fa24-bcs-132@cuilahore.edu.pk",
      Manager: "fa24-bcs-003@cuilahore.edu.pk",
      MR: "abdulrehmanatta8181@gmail.com",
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

  const rootRef = useRef(null);
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return undefined;
    let raf = 0;
    function onMove(e) {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const x = e.clientX / window.innerWidth - 0.5;
        const y = e.clientY / window.innerHeight - 0.5;
        el.style.setProperty("--px", `${(x * -28).toFixed(1)}px`);
        el.style.setProperty("--py", `${(y * -20).toFixed(1)}px`);
        el.style.setProperty("--qx", `${(x * 18).toFixed(1)}px`);
        el.style.setProperty("--qy", `${(y * 12).toFixed(1)}px`);
      });
    }
    window.addEventListener("pointermove", onMove);
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="login2" ref={rootRef}>
      <LoginScene />

      <main className="login2-center">
        <div className="login2-brand">
          <Logo size={46} tone="light" />
          <span>FieldForce</span>
        </div>

        <div className="login2-card">
          <div className="login2-badge" aria-hidden="true"><ShieldCheck /></div>
          <h1>Welcome back</h1>
          <p className="login2-lead">Sign in to plan visits, log calls and keep your whole team moving.</p>

          <form onSubmit={handleSubmit} noValidate={false}>
            <div className="field">
              <label className="label" htmlFor="email">Email address</label>
              <div className="input-group">
                <Mail className="lead" aria-hidden="true" />
                <input id="email" className="input" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@fieldforce.com" />
              </div>
            </div>

            <div className="field">
              <label className="label" htmlFor="password">Password</label>
              <div className="input-group">
                <Lock className="lead" aria-hidden="true" />
                <input id="password" className="input" style={{ paddingRight: 48 }} type={showPassword ? "text" : "password"} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" />
                <button type="button" className="trail" onClick={() => setShowPassword((s) => !s)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}>
                  {showPassword ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </div>

            <div className="login2-forgot">
              <button type="button" onClick={() => { setForgotOpen(true); setForgotMsg(""); setForgotEmail(email); }}>Forgot password?</button>
            </div>

            {error && (
              <div className="alert alert-error" role="alert">
                <AlertTriangle aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" disabled={loading} className="btn btn-primary btn-lg btn-block" aria-busy={loading}>
              {loading ? <Loader2 className="spin" aria-hidden="true" /> : null}
              {loading ? "Signing in…" : "Sign in"}
              {!loading && <ArrowRight aria-hidden="true" />}
            </button>
          </form>

          <div className="login-divider">Try a demo account</div>
          <div className="demo-grid">
            {demos.map(({ role, Icon, note }) => (
              <button key={role} type="button" className="demo-btn" title={note} onClick={() => fillDemo(role)}>
                <Icon aria-hidden="true" />
                <span>{role}</span>
              </button>
            ))}
          </div>
          <p className="login-note">Selecting one fills in the email and the shared demo password.</p>
        </div>

        <p className="login2-foot">Driving Excellence in Healthcare</p>
      </main>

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
