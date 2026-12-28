import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { authApi } from '../api/endpoints';
import { clearDevUser, describeError, getDevUser, setDevUser } from '../api/http';
import type { AuthMeResponse, DevUserOption } from '../api/types';

const SIGNED_OUT_KEY = 'manager.signedOut';

interface AuthContextValue {
  loading: boolean;
  error: string | null;
  devUsers: DevUserOption[];
  me: AuthMeResponse | null;
  signedOut: boolean;
  /** 身份切换或手动刷新后递增，页面据此重新拉取数据。 */
  version: number;
  switchUser: (employeeNo: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [devUsers, setDevUsers] = useState<DevUserOption[]>([]);
  const [me, setMe] = useState<AuthMeResponse | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [version, setVersion] = useState(0);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const users = await authApi.devUsers();
      setDevUsers(users);
      if (localStorage.getItem(SIGNED_OUT_KEY) === '1') {
        setMe(null);
        setSignedOut(true);
        return;
      }
      if (users.length > 0) {
        const saved = getDevUser();
        const matched = users.find((u) => u.employeeNo === saved) ?? users.find((u) => u.employeeNo === 'ADMIN') ?? users[0];
        setDevUser(matched.employeeNo);
      }
      const profile = await authApi.me();
      setMe(profile);
      setSignedOut(false);
      setVersion((v) => v + 1);
    } catch (err) {
      setMe(null);
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const switchUser = useCallback(async (employeeNo: string) => {
    localStorage.removeItem(SIGNED_OUT_KEY);
    setSignedOut(false);
    setDevUser(employeeNo);
    setLoading(true);
    try {
      const profile = await authApi.me();
      setMe(profile);
      setError(null);
      setVersion((v) => v + 1);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.setItem(SIGNED_OUT_KEY, '1');
    clearDevUser();
    setMe(null);
    setError(null);
    setSignedOut(true);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ loading, error, devUsers, me, signedOut, version, switchUser, logout, refresh: bootstrap }),
    [loading, error, devUsers, me, signedOut, version, switchUser, logout, bootstrap],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth 必须在 AuthProvider 内使用');
  return ctx;
}