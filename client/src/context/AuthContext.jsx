import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as authApi from '../api/auth.js';

const AuthContext = createContext(null);

/**
 * const { user, loading, login, register, logout, refresh, setUser } = useAuth();
 * `user` is the SPEC §11.1 user DTO, or null when logged out. `loading` is true until /auth/me answers.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const { user: u } = await authApi.me();
      setUser(u);
      return u;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  // Any 401 from the API (expired or cleared session) logs the user out locally.
  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('api:unauthorized', onUnauthorized);
    return () => window.removeEventListener('api:unauthorized', onUnauthorized);
  }, []);

  // The session cookie is shared by every tab of this browser: logging in as someone else in another tab
  // (or logging out there) changes who this tab acts as, but this tab wouldn't know. Ask the server again
  // whenever the tab comes back into view, so the header and pages always match the account the API uses.
  // Also picks up an email verified in another tab or on the phone.
  // Only a 401 logs out locally (via api:unauthorized); a network blip keeps the current user.
  const loggedIn = Boolean(user);
  useEffect(() => {
    if (!loggedIn) return undefined;
    let checking = false;
    const check = async () => {
      if (checking || document.visibilityState === 'hidden') return;
      checking = true;
      try {
        const { user: u } = await authApi.me();
        // Same account and fields: keep the old object so nothing re-renders.
        setUser((prev) => (JSON.stringify(prev) === JSON.stringify(u) ? prev : u));
      } catch {
        // 401 is handled by the api:unauthorized listener above; ignore anything else
      } finally {
        checking = false;
      }
    };
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [loggedIn]);

  const login = useCallback(async (email, password) => {
    const { user: u } = await authApi.login(email, password);
    setUser(u);
    return u;
  }, []);

  /** Creates the account and logs in (unverified until the emailed link is opened). */
  const register = useCallback(async (fields) => {
    const { user: u } = await authApi.register(fields);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, refresh, setUser }),
    [user, loading, login, register, logout, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
