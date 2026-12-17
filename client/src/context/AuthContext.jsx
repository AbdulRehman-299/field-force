import React, { createContext, useContext, useEffect, useState } from "react";
import api from "../api/client.js";

const AuthContext = createContext(null);

// If the site was closed / left for more than this long, the next visit asks for sign-in again.
const AWAY_LIMIT_MS = 5 * 60 * 1000;
const SEEN_KEY = "ff_last_seen";

function clearSession() {
  try {
    localStorage.removeItem("ff_token");
    localStorage.removeItem("ff_user");
    localStorage.removeItem(SEEN_KEY);
  } catch { /* storage unavailable */ }
}

function readStoredUser() {
  try {
    const stored = localStorage.getItem("ff_user");
    if (!stored || !localStorage.getItem("ff_token")) return null;
    const seen = Number(localStorage.getItem(SEEN_KEY) || 0);
    // No "last seen" mark (older sessions) or away too long: sign out.
    if (!seen || Date.now() - seen > AWAY_LIMIT_MS) { clearSession(); return null; }
    return JSON.parse(stored);
  } catch {
    clearSession();
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);

  // Keep a "last seen" mark while the site is open so a quick refresh stays signed in.
  useEffect(() => {
    if (!user) return undefined;
    const mark = () => { try { localStorage.setItem(SEEN_KEY, String(Date.now())); } catch { /* ignore */ } };
    mark();
    const timer = setInterval(mark, 15000);
    const onVisible = () => {
      if (document.visibilityState !== "visible") { mark(); return; }
      const seen = Number(localStorage.getItem(SEEN_KEY) || 0);
      if (seen && Date.now() - seen > AWAY_LIMIT_MS) { clearSession(); setUser(null); } else mark();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pagehide", mark);
    window.addEventListener("beforeunload", mark);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pagehide", mark);
      window.removeEventListener("beforeunload", mark);
    };
  }, [user]);

  async function login(email, password) {
    const { data } = await api.post("/auth/login", { email, password });
    localStorage.setItem("ff_token", data.token);
    localStorage.setItem("ff_user", JSON.stringify(data.user));
    localStorage.setItem(SEEN_KEY, String(Date.now()));
    setUser(data.user);
    return data.user;
  }

  function logout() {
    clearSession();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
