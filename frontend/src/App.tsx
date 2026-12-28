import { Button, Result, Spin } from 'antd';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import AppLayout from './components/AppLayout';
import AuditPage from './pages/AuditPage';
import OrgPage from './pages/OrgPage';
import OverviewPage from './pages/OverviewPage';
import ProjectsPage from './pages/ProjectsPage';
import RequirementsPage from './pages/RequirementsPage';
import EmployeeWorkflowTopologyPage from './pages/EmployeeWorkflowTopologyPage';

export default function App() {
  const { loading, error, me, refresh } = useAuth();

  if (!me) {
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
        <Route path="/org" element={<OrgPage />} />
        <Route path="/audit" element={<AuditPage />} />
        <Route path="*" element={<Navigate to="/overview" replace />} />
      </Route>
    </Routes>
  );
}
