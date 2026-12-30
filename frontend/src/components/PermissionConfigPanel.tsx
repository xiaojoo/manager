import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, App, Button, Checkbox, Spin } from 'antd';
import {
  ReloadOutlined,
  SafetyCertificateOutlined,
  SaveOutlined,
  UndoOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { permissionApi } from '../api/endpoints';
import { describeError } from '../api/http';
import type { PermissionConfigResponse, PermissionPoint, PlatformRole } from '../api/types';
import { useAuth } from '../auth/AuthContext';

interface SelectedSubject {
  kind: 'default' | 'job' | 'role';
  title: string | null;
  role: PlatformRole | null;
  label: string;
  sub: string;
  codes: string[];
}

/** 岗位与平台角色权限点配置面板（渲染在「成员与权限」页的「权限配置」标签下）。 */
export default function PermissionConfigPanel() {
  const { message } = App.useApp();
  const { me } = useAuth();
  const isPlatformAdmin = me?.platformRoles?.includes('PLATFORM_ADMIN') ?? false;
  const isOrgAdmin = me?.platformRoles?.includes('ORG_ADMIN') ?? false;

  const [config, setConfig] = useState<PermissionConfigResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [selection, setSelection] = useState('default');
  const [draft, setDraft] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    permissionApi
      .config()
      .then((data) => {
        if (!alive) return;
        setConfig(data);
        setSelection((prev) => resolveSelection(prev, data));
      })
      .catch((err) => {
        if (alive) setError(describeError(err));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reloadTick]);

  const selected = useMemo<SelectedSubject | null>(() => {
    if (!config) return null;
    if (selection.startsWith('role:')) {
      const role = selection.slice(5);
      const item = config.roles.find((r) => r.role === role);
      if (!item) return fallbackSelected(config);
      return {
        kind: 'role',
        title: null,
        role: item.role,
        label: item.label,
        sub: '平台角色权限 · 拥有该角色的员工共享此权限点集合',
        codes: item.permissionCodes,
      };
    }
    if (selection.startsWith('job:')) {
      const title = selection.slice(4);
      const job = config.jobs.find((j) => j.title === title);
      if (!job) return fallbackSelected(config);
      return {
        kind: 'job',
        title: job.title,
        role: null,
        label: job.title,
        sub: `岗位权限 · 当前有 ${job.employeeCount} 名员工担任该岗位`,
        codes: job.permissionCodes,
      };
    }
    return fallbackSelected(config);
  }, [config, selection]);

  useEffect(() => {
    setDraft(new Set(selected?.codes ?? []));
  }, [selected]);

  const categories = useMemo(() => {
    const groups = new Map<string, PermissionPoint[]>();
    (config?.points ?? []).forEach((point) => {
      const list = groups.get(point.category) ?? [];
      list.push(point);
      groups.set(point.category, list);
    });
    return Array.from(groups.entries()).map(([name, points]) => ({ name, points }));
  }, [config]);

  const canEdit = selected
    ? selected.kind === 'role' ? isPlatformAdmin : (isPlatformAdmin || isOrgAdmin)
    : false;
  const dirty = useMemo(() => {
    if (!selected) return false;
    if (draft.size !== selected.codes.length) return true;
    return selected.codes.some((code) => !draft.has(code));
  }, [draft, selected]);

  const toggleCode = useCallback((code: string, checked: boolean) => {
    setDraft((prev) => {
      const next = new Set(prev);
      if (checked) next.add(code);
      else next.delete(code);
      return next;
    });
  }, []);

  const toggleCategory = useCallback((points: PermissionPoint[], checked: boolean) => {
    setDraft((prev) => {
      const next = new Set(prev);
      points.forEach((point) => {
        if (checked) next.add(point.code);
        else next.delete(point.code);
      });
      return next;
    });
  }, []);

  const handleSave = async () => {
    if (!selected || !config) return;
    setSaving(true);
    try {
      const codes = Array.from(draft);
      const next = selected.kind === 'role' && selected.role
        ? await permissionApi.saveRole(selected.role, codes)
        : await permissionApi.saveJob(selected.title, codes);
      setConfig(next);
      message.success(selected.kind === 'role' ? '平台角色权限配置已保存' : '岗位权限配置已保存');
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !config) {
    return (
      <div className="perm-config-loading">
        <Spin />
      </div>
    );
  }
  if (error && !config) {
    return (
      <Alert
        type="error"
        showIcon
        title="加载权限配置失败"
        description={error}
        action={<Button size="small" onClick={() => setReloadTick((v) => v + 1)}>重试</Button>}
      />
    );
  }
  if (!config || !selected) return null;

  return (
    <div className="perm-config">
      <div className="perm-config-head">
        <div>
          <b>岗位与平台角色权限点配置</b>
          <span>按岗位与平台角色勾选已开通的权限点；保存后，工作流拓扑「岗位与权限」视图会同步展示最新配置。</span>
        </div>
        <Button icon={<ReloadOutlined />} loading={loading} onClick={() => setReloadTick((v) => v + 1)}>
          刷新
        </Button>
      </div>

      {error && (
        <Alert type="warning" showIcon title="刷新配置失败" description={error} style={{ marginBottom: 12 }} />
      )}

      <div className="perm-config-body">
        <aside className="perm-subjects">
          <div className="perm-subject-group">
            <div className="perm-subject-group-title">
              <span className="org-tree-icon"><UserOutlined /></span>
              <div>
                <b>岗位</b>
                <span>共 {config.jobs.length + 1} 项</span>
              </div>
            </div>
            <button
              type="button"
              className={`perm-subject${selection === 'default' ? ' active' : ''}`}
              onClick={() => setSelection('default')}
            >
              <div>
                <b>默认岗位</b>
                <span>未匹配岗位时兜底</span>
              </div>
              <em>{config.defaultJobPermissionCodes.length} 项</em>
            </button>
            {config.jobs.map((job) => {
              const key = `job:${job.title}`;
              return (
                <button
                  key={key}
                  type="button"
                  className={`perm-subject${selection === key ? ' active' : ''}`}
                  onClick={() => setSelection(key)}
                >
                  <div>
                    <b>{job.title}</b>
                    <span>{job.employeeCount} 名员工</span>
                  </div>
                  <em>{job.permissionCodes.length} 项</em>
                </button>
              );
            })}
          </div>

          <div className="perm-subject-group">
            <div className="perm-subject-group-title">
              <span className="org-tree-icon org-tree-icon-group"><SafetyCertificateOutlined /></span>
              <div>
                <b>平台角色</b>
                <span>共 {config.roles.length} 项</span>
              </div>
            </div>
            {config.roles.map((role) => {
              const key = `role:${role.role}`;
              return (
                <button
                  key={key}
                  type="button"
                  className={`perm-subject${selection === key ? ' active' : ''}`}
                  onClick={() => setSelection(key)}
                >
                  <div>
                    <b>{role.label}</b>
                    <span>{role.role}</span>
                  </div>
                  <em>{role.permissionCodes.length} 项</em>
                </button>
              );
            })}
          </div>
        </aside>

        <section className="perm-detail">
          <div className="perm-detail-head">
            <div className="perm-detail-title">
              <span className={`perm-kind-chip ${selected.kind === 'role' ? 'role' : 'job'}`}>
                {selected.kind === 'role' ? '平台角色' : '岗位'}
              </span>
              <div>
                <b>{selected.label}</b>
                <span>{selected.sub}</span>
              </div>
            </div>
            <div className="perm-detail-count">
              已开通 <b>{draft.size}</b> / {config.points.length} 项权限点
            </div>
          </div>

          {!canEdit && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 12 }}
              title={selected.kind === 'role' ? '仅平台管理员可修改平台角色权限' : '仅平台管理员或组织管理员可修改岗位权限'}
            />
          )}

          <div className={`perm-cats${!canEdit ? ' readonly' : ''}`}>
            {categories.map((category) => {
              const checkedCount = category.points.filter((p) => draft.has(p.code)).length;
              const allOn = checkedCount === category.points.length;
              return (
                <div className="perm-cat" key={category.name}>
                  <div className="perm-cat-head">
                    <div>
                      <b>{category.name}</b>
                      <span>{checkedCount} / {category.points.length}</span>
                    </div>
                    <Checkbox
                      checked={allOn}
                      indeterminate={checkedCount > 0 && !allOn}
                      disabled={!canEdit}
                      onChange={(e) => toggleCategory(category.points, e.target.checked)}
                    >
                      全选
                    </Checkbox>
                  </div>
                  <div className="perm-point-list">
                    {category.points.map((point) => (
                      <label
                        key={point.code}
                        className={`perm-point${draft.has(point.code) ? ' on' : ''}${!canEdit ? ' disabled' : ''}`}
                      >
                        <Checkbox
                          checked={draft.has(point.code)}
                          disabled={!canEdit}
                          onChange={(e) => toggleCode(point.code, e.target.checked)}
                        />
                        <span className="perm-point-text">
                          <b>{point.name}</b>
                          <span data-tip={point.description ?? undefined}>{point.code}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="perm-detail-foot">
            <span className="perm-foot-hint">
              {dirty ? '配置已修改，尚未保存' : '当前配置已是最新'}
            </span>
            <div className="perm-foot-actions">
              <Button
                icon={<UndoOutlined />}
                disabled={!dirty || saving}
                onClick={() => setDraft(new Set(selected.codes))}
              >
                重置
              </Button>
              <Button
                type="primary"
                icon={<SaveOutlined />}
                loading={saving}
                disabled={!canEdit || !dirty}
                onClick={() => void handleSave()}
              >
                保存配置
              </Button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function fallbackSelected(config: PermissionConfigResponse): SelectedSubject {
  return {
    kind: 'default',
    title: null,
    role: null,
    label: '默认岗位',
    sub: '员工岗位为空或未匹配到下列岗位时使用的兜底权限',
    codes: config.defaultJobPermissionCodes,
  };
}

function resolveSelection(prev: string, config: PermissionConfigResponse): string {
  if (prev === 'default') return prev;
  if (prev.startsWith('job:')) {
    const title = prev.slice(4);
    return config.jobs.some((job) => job.title === title) ? prev : 'default';
  }
  if (prev.startsWith('role:')) {
    const role = prev.slice(5);
    return config.roles.some((item) => item.role === role) ? prev : 'default';
  }
  return 'default';
}
