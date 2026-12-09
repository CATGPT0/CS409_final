import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as authApi from '../api/auth.js';

const AuthContext = createContext(null);

/**
 * const { user, loading, login, register, logout, refresh, setUser } = useAuth();
 * `user` is the SPEC §11.1 user DTO, or null when logged out. `loading` is true until /auth/me answers.
 */
export function AuthProvider({ children }) {
  const [user, updateUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const activeCheck = useRef(null);
  const sessionChanges = useRef(0);

  const cancelCheck = useCallback(() => {
    activeCheck.current?.abort();
    activeCheck.current = null;
  }, []);

  const setUser = useCallback((nextUser) => {
    cancelCheck();
    updateUser(nextUser);
  }, [cancelCheck]);

  const checkSession = useCallback(async ({ keepOnNetworkError = false } = {}) => {
    if (sessionChanges.current > 0) return null;
    cancelCheck();
    const controller = new AbortController();
    activeCheck.current = controller;
    try {
      const { user: u } = await authApi.me({ signal: controller.signal, notifyUnauthorized: false });
      if (activeCheck.current !== controller) return null;
      updateUser((prev) => (JSON.stringify(prev) === JSON.stringify(u) ? prev : u));
      return u;
    } catch (error) {
      if (activeCheck.current === controller && (error.status === 401 || !keepOnNetworkError)) {
        updateUser(null);
      }
      return null;
    } finally {
      if (activeCheck.current === controller) activeCheck.current = null;
    }
  }, [cancelCheck]);

  const refresh = useCallback(() => checkSession(), [checkSession]);

  useEffect(() => {
    let mounted = true;
    refresh().finally(() => {
      if (mounted) setLoading(false);
    });
    return () => {
      mounted = false;
      cancelCheck();
    };
  }, [cancelCheck, refresh]);

  // Any 401 from the API (expired or cleared session) logs the user out locally.
  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('api:unauthorized', onUnauthorized);
    return () => window.removeEventListener('api:unauthorized', onUnauthorized);
  }, [setUser]);

  // The session cookie is shared by every tab of this browser: logging in as someone else in another tab
  // (or logging out there) changes who this tab acts as, but this tab wouldn't know. Ask the server again
  // whenever the tab comes back into view, so the header and pages always match the account the API uses.
  // A new focus invalidates any previous check immediately, then coalesces nearby browser events.
  const loggedIn = Boolean(user);
  useEffect(() => {
    if (!loggedIn) return undefined;
    let scheduledCheck;
    const check = () => {
      clearTimeout(scheduledCheck);
      cancelCheck();
      if (document.visibilityState === 'hidden') return;
      scheduledCheck = setTimeout(() => checkSession({ keepOnNetworkError: true }), 0);
    };
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearTimeout(scheduledCheck);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [cancelCheck, checkSession, loggedIn]);

  const changeSession = useCallback(async (change) => {
    sessionChanges.current += 1;
    cancelCheck();
    try {
      return await change();
    } finally {
      sessionChanges.current -= 1;
    }
  }, [cancelCheck]);

  const login = useCallback((email, password) => changeSession(async () => {
    const { user: u } = await authApi.login(email, password);
    setUser(u);
    return u;
  }), [changeSession, setUser]);

  /** Creates the account and logs in (unverified until the emailed link is opened). */
  const register = useCallback((fields) => changeSession(async () => {
    const { user: u } = await authApi.register(fields);
    setUser(u);
    return u;
  }), [changeSession, setUser]);

  const logout = useCallback(() => changeSession(async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
    }
  }), [changeSession, setUser]);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, refresh, setUser }),
    [user, loading, login, register, logout, refresh, setUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
