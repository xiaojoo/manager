import { useEffect, useState } from 'react';
import { Avatar, Button, Layout, Menu, Select } from 'antd';
import {
  AuditOutlined,
  ApartmentOutlined,
  DashboardOutlined,
  InboxOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MoonOutlined,
  ProjectOutlined,
  SunOutlined,
  TeamOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useTheme } from '../theme/ThemeContext';
import NotificationBell from './NotificationBell';
import { PlatformRoleTags } from '../ui/meta';

const { Sider, Header, Content } = Layout;

const NAV_ITEMS = [
  { key: '/overview', icon: <DashboardOutlined />, label: '平台总览' },
  { key: '/topology', icon: <ApartmentOutlined />, label: '工作流拓扑' },
  { key: '/requirements', icon: <InboxOutlined />, label: '需求收件箱' },
  { key: '/projects', icon: <ProjectOutlined />, label: '项目与任务' },
  { key: '/task-hall', icon: <ThunderboltOutlined />, label: '任务大厅' },
  { key: '/org', icon: <TeamOutlined />, label: '成员与权限' },
  { key: '/audit', icon: <AuditOutlined />, label: '审计与监控' },
];

const PAGE_META: Record<string, { title: string; sub: string }> = {
  '/overview': { title: '平台总览', sub: '需求吞吐、项目健康度与成员负载一屏掌握' },
  '/requirements': { title: '需求收件箱', sub: '分诊、执行、验收与反馈的完整流水线' },
  '/projects': { title: '项目与任务', sub: '项目成员、角色与授权管理' },
  '/task-hall': { title: '任务大厅', sub: '宗门悬赏 · 接榜历练 · 登临天骄榜' },
  '/org': { title: '成员与权限', sub: '组织目录、员工账号与外部身份映射' },
  '/audit': { title: '审计与监控', sub: '操作留痕、Outbox 事件与集成监控' },
};

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { me, devUsers, switchUser, loading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const dark = theme === 'dark';
  const path = '/' + (location.pathname.split('/')[1] || 'overview');
  const page = PAGE_META[path] ?? PAGE_META['/overview'];
  const [siderCollapsed, setSiderCollapsed] = useState(() => {
    try {
      return localStorage.getItem('manager.siderCollapsed') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('manager.siderCollapsed', siderCollapsed ? '1' : '0');
    } catch {
      /* 忽略本地存储不可用 */
    }
  }, [siderCollapsed]);

  return (
    <Layout className={`app-shell${dark ? ' theme-dark' : ''}`}>
      <Sider
        width={216}
        collapsedWidth={72}
        collapsed={siderCollapsed}
        trigger={null}
        collapsible
        className={`app-sider${siderCollapsed ? ' collapsed' : ''}`}
        theme={dark ? 'dark' : 'light'}
      >
        <div className="sider-head">
          <div className="brand">
            <div className="brand-mark">企</div>
            {!siderCollapsed && (
              <div className="brand-text">
                <div className="t">企业管理平台</div>
                <div className="s">Enterprise Workspace</div>
              </div>
            )}
          </div>
          <button
            type="button"
            className="sider-toggle"
            onClick={() => setSiderCollapsed((prev) => !prev)}
            aria-label={siderCollapsed ? '展开菜单' : '折叠菜单'}
            aria-expanded={!siderCollapsed}
            data-tip={siderCollapsed ? '展开菜单' : '折叠菜单'}
          >
            {siderCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
          </button>
        </div>
        <Menu
          mode="inline"
          inlineCollapsed={siderCollapsed}
          selectedKeys={[path]}
          items={NAV_ITEMS}
          onClick={({ key }) => navigate(key)}
        />
        {!siderCollapsed && (
          <div className="sider-foot">
            <div style={{ fontWeight: 600, color: 'var(--ink2)' }}>当前身份</div>
            <div style={{ marginTop: 4 }}>
              <PlatformRoleTags roles={me?.platformRoles ?? []} />
            </div>
            <div style={{ marginTop: 6 }}>开发模式 · X-Dev-User 模拟登录</div>
          </div>
        )}
      </Sider>
      <Layout style={{ background: 'transparent' }}>
        <Header className="app-header">
          <div>
            <div className="header-title">{page.title}</div>
            <div className="header-sub">{page.sub}</div>
          </div>
          <div className="header-right">
            <Button
              shape="circle"
              className="header-theme-toggle"
              icon={dark ? <SunOutlined /> : <MoonOutlined />}
              data-tip={dark ? '切换浅色背景' : '切换深色背景'}
              aria-label={dark ? '切换浅色背景' : '切换深色背景'}
              aria-pressed={dark}
              onClick={toggleTheme}
            />
            <NotificationBell />
            <div className="user-chip">
                <Avatar size={28} style={{ background: 'linear-gradient(135deg,#3c7bf2,#1d55c4)', fontSize: 12 }}>
                  {me?.name?.slice(0, 1) ?? '?'}
                </Avatar>
                <Select
                  variant="borderless"
                  style={{ width: 250 }}
                  value={me?.employeeNo}
                  loading={loading}
                  showSearch
                  optionFilterProp="label"
                  onChange={(value) => void switchUser(value)}
                  options={devUsers.map((u) => ({
                    value: u.employeeNo,
                    label: `${u.name} · ${u.employeeNo}${u.title ? ` · ${u.title}` : ''}`,
                  }))}
                />
              </div>
          </div>
        </Header>
        <Content className="app-content">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
