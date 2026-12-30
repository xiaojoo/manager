import { Button, Result, Spin } from 'antd';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import AppLayout from './components/AppLayout';
import AccountPage from './pages/AccountPage';
import AuditPage from './pages/AuditPage';
import OrgPage from './pages/OrgPage';
import OverviewPage from './pages/OverviewPage';
import ProjectsPage from './pages/ProjectsPage';
import RequirementsPage from './pages/RequirementsPage';
import TaskHallPage from './pages/TaskHallPage';
import EmployeeWorkflowTopologyPage from './pages/EmployeeWorkflowTopologyPage';

export default function App() {
  const { loading, error, me, signedOut, devUsers, loginAs, refresh } = useAuth();

  if (!me) {
    if (signedOut && !loading) {
      return (
        <div className="login-shell">
          <div className="login-card">
            <div className="login-brand">
              <span className="login-mark">企</span>
              <div>
                <div className="login-brand-t">企业管理平台</div>
                <div className="login-brand-s">Enterprise Workspace</div>
              </div>
            </div>
            <div className="login-heading">选择员工身份登录</div>
            <div className="login-desc">已退出登录，请选择一名演示员工重新进入平台。</div>
            <div className="login-users">
              {devUsers.length === 0 ? (
                <div className="login-empty">暂无可登录员工，请确认后端服务已启动。</div>
              ) : (
                devUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className="login-user"
                    data-login-user={u.employeeNo}
                    onClick={() => void loginAs(u.employeeNo)}
                  >
                    <span className="login-av">{u.name.slice(0, 1)}</span>
                    <span className="login-info">
                      <span className="login-name-row">
                        <b>{u.name}</b>
                        <small>{u.employeeNo}</small>
                      </span>
                      <span className="login-sub">{u.title ?? '员工'} · {u.departmentName ?? '未分配部门'}</span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="login-shell">
        {loading ? (
          <Spin size="large" description="正在加载身份信息…" />
        ) : (
          <Result
            status="warning"
            title="无法确定当前身份"
            subTitle={error ?? '请确认后端服务已启动，或通过 Keycloak 完成登录。'}
            extra={
              <Button type="primary" onClick={() => void refresh()}>
                重试
              </Button>
            }
          />
        )}
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/topology" element={<EmployeeWorkflowTopologyPage key={me.employeeId} />} />
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/overview" replace />} />
        <Route path="/overview" element={<OverviewPage />} />
        <Route path="/requirements" element={<RequirementsPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/task-hall" element={<TaskHallPage />} />
        <Route path="/org" element={<OrgPage />} />
        <Route path="/audit" element={<AuditPage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="*" element={<Navigate to="/overview" replace />} />
      </Route>
    </Routes>
  );
}
