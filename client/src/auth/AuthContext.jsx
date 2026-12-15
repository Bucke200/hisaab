/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getMe,
  login as loginRequest,
  logout as logoutRequest,
  register as registerRequest,
} from '../api/auth.js';
import { setUnauthorizedHandler } from '../api/client.js';

const AuthContext = createContext(undefined);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    let active = true;
    getMe()
      .then((nextUser) => {
        if (!active) return;
        setUser(nextUser);
        setStatus('authenticated');
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setStatus('anonymous');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUnauthorized = useCallback(() => {
    queryClient.clear();
    setUser(null);
    setStatus('anonymous');
    setSessionExpired(true);
  }, [queryClient]);

  useEffect(
    () => setUnauthorizedHandler(handleUnauthorized),
    [handleUnauthorized],
  );

  const login = useCallback(async (credentials) => {
    const nextUser = await loginRequest(credentials);
    setUser(nextUser);
    setStatus('authenticated');
    setSessionExpired(false);
    return nextUser;
  }, []);

  const register = useCallback(async (details) => {
    const nextUser = await registerRequest(details);
    setUser(nextUser);
    setStatus('authenticated');
    setSessionExpired(false);
    return nextUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } catch {
      // The local session still ends even if the server cannot be reached.
    } finally {
      setUser(null);
      setStatus('anonymous');
      setSessionExpired(false);
    }
  }, []);

  const clearSessionExpired = useCallback(() => setSessionExpired(false), []);

  const value = useMemo(
    () => ({
      user,
      status,
      login,
      register,
      logout,
      sessionExpired,
      clearSessionExpired,
    }),
    [
      user,
      status,
      login,
      register,
      logout,
      sessionExpired,
      clearSessionExpired,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
