import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { authApi } from '../api/endpoints';
import { clearDevUser, clearViewUser, describeError, getDevUser, setDevUser, setViewUser } from '../api/http';
import type { AuthMeResponse, DevUserOption } from '../api/types';

const SIGNED_OUT_KEY = 'manager.signedOut';
const LOGIN_USER_KEY = 'manager.loginEmployeeNo';

interface AuthContextValue {
  loading: boolean;
  error: string | null;
  devUsers: DevUserOption[];
  me: AuthMeResponse | null;
  /** 登录账号（显式登录/退出后选择），与右上角筛选身份的切换相互独立。 */
  loginEmployeeNo: string | null;
  /** 右上角当前查看/筛选身份，刷新页面后回到登录账号。 */
  viewEmployeeNo: string | null;
  signedOut: boolean;
  /** 身份切换或手动刷新后递增，页面据此重新拉取数据。 */
  version: number;
  switchUser: (employeeNo: string) => Promise<void>;
  /** 登录页选择账号登录：同时更新登录账号与当前筛选身份。 */
  loginAs: (employeeNo: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [devUsers, setDevUsers] = useState<DevUserOption[]>([]);
  const [me, setMe] = useState<AuthMeResponse | null>(null);
  const [loginEmployeeNo, setLoginEmployeeNo] = useState<string | null>(
    () => localStorage.getItem(LOGIN_USER_KEY),
  );
  const [viewEmployeeNo, setViewEmployeeNo] = useState<string | null>(
    () => localStorage.getItem(LOGIN_USER_KEY),
  );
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
        const storedLogin = localStorage.getItem(LOGIN_USER_KEY);
        const saved = storedLogin || getDevUser();
        const matched = users.find((u) => u.employeeNo === saved) ?? users.find((u) => u.employeeNo === 'ADMIN') ?? users[0];
        setDevUser(matched.employeeNo);
        setViewUser(matched.employeeNo);
        localStorage.setItem(LOGIN_USER_KEY, matched.employeeNo);
        setLoginEmployeeNo(matched.employeeNo);
        setViewEmployeeNo(matched.employeeNo);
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

  /** 右上角筛选/查看身份：不改变登录账号，刷新页面后回到登录账号。 */
  const switchUser = useCallback(async (employeeNo: string) => {
    setViewUser(employeeNo);
    setViewEmployeeNo(employeeNo);
    setVersion((v) => v + 1);
  }, []);

  const loginAs = useCallback(async (employeeNo: string) => {
    localStorage.setItem(LOGIN_USER_KEY, employeeNo);
    setLoginEmployeeNo(employeeNo);
    setViewEmployeeNo(employeeNo);
    localStorage.removeItem(SIGNED_OUT_KEY);
    setSignedOut(false);
    setDevUser(employeeNo);
    setViewUser(employeeNo);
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
    localStorage.removeItem(LOGIN_USER_KEY);
    clearDevUser();
    clearViewUser();
    setLoginEmployeeNo(null);
    setViewEmployeeNo(null);
    setMe(null);
    setError(null);
    setSignedOut(true);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ loading, error, devUsers, me, loginEmployeeNo, viewEmployeeNo, signedOut, version, switchUser, loginAs, logout, refresh: bootstrap }),
    [loading, error, devUsers, me, loginEmployeeNo, viewEmployeeNo, signedOut, version, switchUser, loginAs, logout, bootstrap],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth 必须在 AuthProvider 内使用');
  return ctx;
}