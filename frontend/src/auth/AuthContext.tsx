import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { authApi } from '../api/endpoints';
import { describeError, getDevUser, setDevUser } from '../api/http';
import type { AuthMeResponse, DevUserOption } from '../api/types';

interface AuthContextValue {
  loading: boolean;
  error: string | null;
  devUsers: DevUserOption[];
  me: AuthMeResponse | null;
  /** 身份切换或手动刷新后递增，页面据此重新拉取数据。 */
  version: number;
  switchUser: (employeeNo: string) => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [devUsers, setDevUsers] = useState<DevUserOption[]>([]);
  const [me, setMe] = useState<AuthMeResponse | null>(null);
  const [version, setVersion] = useState(0);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const users = await authApi.devUsers();
      setDevUsers(users);
      if (users.length > 0) {
        const saved = getDevUser();
        const matched = users.find((u) => u.employeeNo === saved) ?? users.find((u) => u.employeeNo === 'ADMIN') ?? users[0];
        setDevUser(matched.employeeNo);
      }
      const profile = await authApi.me();
      setMe(profile);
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

  const value = useMemo<AuthContextValue>(
    () => ({ loading, error, devUsers, me, version, switchUser, refresh: bootstrap }),
    [loading, error, devUsers, me, version, switchUser, bootstrap],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth 必须在 AuthProvider 内使用');
  return ctx;
}