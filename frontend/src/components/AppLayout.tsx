import { useEffect, useState } from 'react';
import { Avatar, Button, Layout, Menu, Popover, Select } from 'antd';
import {
  AuditOutlined,
  ApartmentOutlined,
  DashboardOutlined,
  InboxOutlined,
  LogoutOutlined,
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
  '/account': { title: '账号信息', sub: '个人资料、岗位权限与关联账号' },
};

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { me, devUsers, switchUser, loading, viewEmployeeNo, logout } = useAuth();
  const viewUser = devUsers.find((u) => u.employeeNo === viewEmployeeNo);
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
            data-tip-placement="right"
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
        {!siderCollapsed ? (
          <div className="sider-foot">
            <button
              type="button"
              className="sider-account-link"
              onClick={() => navigate('/account')}
              aria-label="查看账号信息"
            >
              登录账号：{me?.name ?? '—'}（{me?.employeeNo ?? '—'}）
            </button>
            <div style={{ marginTop: 4 }}>
              <PlatformRoleTags roles={me?.platformRoles ?? []} />
            </div>
            <Button
              danger
              size="small"
              block
              className="sider-logout-btn"
              icon={<LogoutOutlined />}
              onClick={() => logout()}
            >
              退出登录
            </Button>
          </div>
        ) : (
          <div className="sider-foot sider-foot-collapsed">
            <Popover
              placement="right"
              trigger="hover"
              mouseEnterDelay={0.08}
              mouseLeaveDelay={0.15}
              overlayClassName="sider-account-popover"
              content={(
                <div className="sider-account-pop">
                  <div className="sap-head">
                    <Avatar size={30} style={{ background: 'linear-gradient(135deg,#3c7bf2,#1d55c4)', fontSize: 12 }}>
                      {me?.name?.slice(0, 1) ?? '?'}
                    </Avatar>
                    <div>
                      <b>{me?.name ?? '—'}</b>
                      <span>{me?.employeeNo ?? '—'}{me?.title ? ` · ${me.title}` : ''}</span>
                    </div>
                  </div>
                  <div className="sap-row">
                    <span>所属部门</span>
                    <b>{me?.departmentName ?? '—'}</b>
                  </div>
                  <div className="sap-row">
                    <span>平台权限</span>
                    <div><PlatformRoleTags roles={me?.platformRoles ?? []} /></div>
                  </div>
                  <Button block size="small" onClick={() => navigate('/account')}>
                    账号信息
                  </Button>
                  <Button danger block size="small" icon={<LogoutOutlined />} onClick={() => logout()}>
                    退出登录
                  </Button>
                </div>
              )}
            >
              <button type="button" className="sider-avatar-btn" aria-label="账号信息">
                <Avatar size={34} style={{ background: 'linear-gradient(135deg,#3c7bf2,#1d55c4)', fontSize: 13 }}>
                  {me?.name?.slice(0, 1) ?? '?'}
                </Avatar>
              </button>
            </Popover>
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
                <button
                  type="button"
                  className="user-avatar-btn"
                  onClick={() => navigate('/account')}
                  aria-label="查看账号信息"
                  data-tip="账号信息"
                  data-tip-placement="bottom"
                >
                  <Avatar size={28} style={{ background: 'linear-gradient(135deg,#3c7bf2,#1d55c4)', fontSize: 12 }}>
                    {(viewUser?.name ?? me?.name)?.slice(0, 1) ?? '?'}
                  </Avatar>
                </button>
                <Select
                  variant="borderless"
                  style={{ width: 250 }}
                  value={viewEmployeeNo ?? me?.employeeNo}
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
