import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Avatar, Button, Empty, Skeleton, Tag } from 'antd';
import {
  CheckCircleOutlined,
  IdcardOutlined,
  LinkOutlined,
  LogoutOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { identityApi, permissionApi, projectApi } from '../api/endpoints';
import { describeError } from '../api/http';
import type {
  EmployeeResponse,
  ExternalAccountResponse,
  PermissionConfigResponse,
  ProjectGroupResponse,
  ProjectResponse,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import {
  PROVIDER_META,
  PlatformRoleTags,
  ProjectRoleTag,
  formatDateTime,
} from '../ui/meta';

const AUTH_MODE_LABEL: Record<string, string> = {
  DEV: '开发身份（X-Dev-User）',
  DEV_USER: '开发身份（X-Dev-User）',
  KEYCLOAK: 'Keycloak 单点登录',
  OIDC: 'OIDC 单点登录',
};

export default function AccountPage() {
  const { me, logout, version } = useAuth();
  const [employee, setEmployee] = useState<EmployeeResponse | null>(null);
  const [accounts, setAccounts] = useState<ExternalAccountResponse[]>([]);
  const [perm, setPerm] = useState<PermissionConfigResponse | null>(null);
  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [groups, setGroups] = useState<ProjectGroupResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const employeeId = me?.employeeId;

  const load = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    setError(null);
    try {
      const [emp, acc, cfg, proj, grp] = await Promise.all([
        identityApi.employee(employeeId),
        identityApi.externalAccounts(employeeId),
        permissionApi.config(),
        projectApi.list(),
        identityApi.projectGroups(),
      ]);
      setEmployee(emp);
      setAccounts(acc);
      setPerm(cfg);
      setProjects(proj);
      setGroups(grp);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    void load();
  }, [load, version]);

  /** 我参与的项目（含项目角色） */
  const myProjects = useMemo(
    () => projects.filter((p) => p.myRole),
    [projects],
  );

  /** 我所在的项目组 */
  const myGroups = useMemo(
    () => (employeeId ? groups.filter((g) => g.members.some((m) => m.employeeId === employeeId)) : []),
    [groups, employeeId],
  );

  /** 岗位 + 平台角色合并后的有效权限点 */
  const permissionGroups = useMemo(() => {
    if (!perm || !me) return [];
    const job = perm.jobs.find((j) => j.title === (me.title ?? ''));
    const jobCodes = job ? job.permissionCodes : perm.defaultJobPermissionCodes;
    const roleCodes = (me.platformRoles ?? []).flatMap(
      (role) => perm.roles.find((r) => r.role === role)?.permissionCodes ?? [],
    );
    const effective = new Set([...jobCodes, ...roleCodes]);
    const cats = new Map<string, typeof perm.points>();
    [...perm.points]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .filter((p) => effective.has(p.code))
      .forEach((p) => {
        const list = cats.get(p.category) ?? [];
        list.push(p);
        cats.set(p.category, list);
      });
    return Array.from(cats.entries()).map(([category, points]) => ({ category, points }));
  }, [perm, me]);

  const permissionSource = useMemo(() => {
    if (!perm || !me) return '';
    const job = perm.jobs.find((j) => j.title === (me.title ?? ''));
    return job ? `岗位「${job.title}」` : '默认岗位';
  }, [perm, me]);

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        title="加载账号信息失败"
        description={error}
        action={<Button onClick={() => void load()}>重试</Button>}
      />
    );
  }

  const displayAvatar = (me?.name ?? '?').slice(0, 1);
  const totalPoints = permissionGroups.reduce((sum, g) => sum + g.points.length, 0);

  return (
    <div className="stack acct-page">
      {/* 头部身份卡 */}
      <div className="glass-card acct-hero">
        <div className="acct-hero-main">
          <Avatar size={68} className="acct-avatar">
            {displayAvatar}
          </Avatar>
          <div className="acct-hero-info">
            <div className="acct-name-row">
              <span className="acct-name">{me?.name ?? '—'}</span>
              <span className="acct-no">{me?.employeeNo ?? '—'}</span>
              {employee && (
                <Tag color={employee.status === 'ACTIVE' ? 'green' : 'default'}>
                  {employee.status === 'ACTIVE' ? '在职启用' : '已停用'}
                </Tag>
              )}
            </div>
            <div className="acct-sub">
              {me?.title ?? '未设置岗位'} · {me?.departmentName ?? '未分配部门'}
            </div>
            <div className="acct-hero-tags">
              <PlatformRoleTags roles={me?.platformRoles ?? []} />
            </div>
          </div>
        </div>
        <div className="acct-hero-actions">
          <Button danger icon={<LogoutOutlined />} onClick={() => logout()}>
            退出登录
          </Button>
        </div>
      </div>

      {loading && !employee ? (
        <div className="glass-card">
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      ) : (
        <div className="stack">
            {/* 基本信息 */}
            <div className="glass-card">
              <div className="card-head">
                <div>
                  <div className="card-title">
                    <IdcardOutlined /> 基本信息
                  </div>
                  <div className="card-sub">账号身份与组织归属</div>
                </div>
              </div>
              <div className="acct-rows">
                <div className="acct-row">
                  <span>姓名</span>
                  <b>{employee?.name ?? me?.name ?? '—'}</b>
                </div>
                <div className="acct-row">
                  <span>工号</span>
                  <b className="mono">{employee?.employeeNo ?? me?.employeeNo ?? '—'}</b>
                </div>
                <div className="acct-row">
                  <span>邮箱</span>
                  <b>{employee?.email || <span className="muted">未填写</span>}</b>
                </div>
                <div className="acct-row">
                  <span>岗位</span>
                  <b>{employee?.title ?? me?.title ?? <span className="muted">未设置</span>}</b>
                </div>
                <div className="acct-row">
                  <span>所属部门</span>
                  <b>{employee?.departmentName ?? me?.departmentName ?? '未分配部门'}</b>
                </div>
                <div className="acct-row">
                  <span>账号状态</span>
                  <b>
                    {employee ? (
                      <span className={`acct-status ${employee.status === 'ACTIVE' ? 'on' : 'off'}`}>
                        <CheckCircleOutlined /> {employee.status === 'ACTIVE' ? '在职启用' : '已停用'}
                      </span>
                    ) : (
                      '—'
                    )}
                  </b>
                </div>
                <div className="acct-row">
                  <span>创建时间</span>
                  <b>{formatDateTime(employee?.createdAt)}</b>
                </div>
                <div className="acct-row">
                  <span>认证方式</span>
                  <b>
                    {AUTH_MODE_LABEL[(me?.authMode ?? '').toUpperCase()] ?? me?.authMode ?? '—'}
                  </b>
                </div>
              </div>
            </div>

            {/* 岗位与平台权限 */}
            <div className="glass-card">
              <div className="card-head">
                <div>
                  <div className="card-title">
                    <SafetyCertificateOutlined /> 岗位与平台权限
                  </div>
                  <div className="card-sub">
                    {permissionSource || '岗位权限'}与平台角色权限合并后共 {totalPoints} 项
                  </div>
                </div>
                <Link to="/org" className="acct-link">
                  查看权限配置
                </Link>
              </div>
              <div className="acct-perm-source">
                <span>平台角色</span>
                <div>
                  <PlatformRoleTags roles={me?.platformRoles ?? []} />
                </div>
              </div>
              {permissionGroups.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂未配置权限点" />
              ) : (
                <div className="acct-perm-groups">
                  {permissionGroups.map((group) => (
                    <div className="acct-perm-group" key={group.category}>
                      <div className="acct-perm-cat">{group.category}</div>
                      <div className="acct-perm-points">
                        {group.points.map((point) => (
                          <span
                            key={point.code}
                            className="acct-perm-point"
                            data-tip={point.description ?? point.name}
                          >
                            {point.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 项目与项目组 */}
            <div className="glass-card">
              <div className="card-head">
                <div>
                  <div className="card-title">
                    <TeamOutlined /> 项目与项目组
                  </div>
                  <div className="card-sub">
                    参与 {myProjects.length} 个项目 · 加入 {myGroups.length} 个项目组
                  </div>
                </div>
              </div>
              {myProjects.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂未参与任何项目" />
              ) : (
                <div className="acct-projects">
                  {myProjects.map((project) => (
                    <Link key={project.id} to="/projects" className="acct-project">
                      <div className="acct-project-main">
                        <b>{project.name}</b>
                        <span className="mono muted">{project.code}</span>
                      </div>
                      <div className="acct-project-meta">
                        {project.projectGroupName && <span className="muted">{project.projectGroupName}</span>}
                        <ProjectRoleTag role={project.myRole} />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
              {myGroups.length > 0 && (
                <div className="acct-group-row">
                  <span className="muted">所在项目组</span>
                  <div>
                    {myGroups.map((g) => (
                      <Tag key={g.id}>{g.name}</Tag>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 外部账号绑定 */}
            <div className="glass-card">
              <div className="card-head">
                <div>
                  <div className="card-title">
                    <LinkOutlined /> 外部账号绑定
                  </div>
                  <div className="card-sub">与第三方身份提供方的关联</div>
                </div>
              </div>
              {accounts.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="未绑定外部账号" />
              ) : (
                <div className="acct-bindings">
                  {accounts.map((acc) => (
                    <div className="acct-binding" key={acc.id}>
                      <div className="acct-binding-head">
                        <Tag color="blue">{PROVIDER_META[acc.provider] ?? acc.provider}</Tag>
                        <b>{acc.displayName || acc.externalUserId}</b>
                      </div>
                      <div className="acct-binding-meta">
                        <span>租户 {acc.tenantId}</span>
                        <span className="mono">{acc.externalUserId}</span>
                      </div>
                      <div className="acct-binding-time">绑定于 {formatDateTime(acc.boundAt)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
        </div>
      )}
    </div>
  );
}
