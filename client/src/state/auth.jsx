import { createContext, useContext, useState, useCallback, useEffect, useMemo } from "react";
import API from "../lib/api.js";

const AuthContext = createContext(null);

export const roleOf = (u) => (u && u.role) || (u && u.gender === "Female" ? "bride" : "groom");
// Landing route after sign-in, per role.
export const homeRouteForRole = (u) =>
  roleOf(u) === "admin" ? "/admin" : roleOf(u) === "matchmaker" ? "/matchmaker" : "/matches";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  // Restore session on mount.
  useEffect(() => {
    (async () => {
      if (API.token) {
        try { const { user } = await API.me(); setUser(user); }
        catch (e) { API.logout(); }
      }
      setReady(true);
    })();
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await API.login({ email, password });
    if (res.requiresVerification) return res; // caller opens verify
    API.setToken(res.token);
    setUser(res.user);
    return res;
  }, []);

  const finishAuth = useCallback((token, u) => {
    if (token) API.setToken(token);
    setUser(u);
  }, []);

  const logout = useCallback(() => { API.logout(); setUser(null); }, []);

  const value = useMemo(
    () => ({ user, setUser, ready, login, logout, finishAuth, role: user ? roleOf(user) : null }),
    [user, ready, login, logout, finishAuth]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
