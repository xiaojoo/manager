import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Descriptions,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Skeleton,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { identityApi, attachmentApi, projectApi } from '../api/endpoints';
import { describeError } from '../api/http';
import type {
  EmployeeResponse,
  ProjectDetailResponse,
  ProjectGroupResponse,
  ProjectMemberResponse,
  ProjectResponse,
  ProjectRole,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import AttachmentList from '../components/AttachmentList';
import AttachmentPicker from '../components/AttachmentPicker';
import { ProjectRoleTag, formatDateTime } from '../ui/meta';

const { TextArea } = Input;

const ROLE_OPTIONS: Array<{ value: ProjectRole; label: string }> = [
  { value: 'PROJECT_ADMIN', label: '项目管理员' },
  { value: 'PROJECT_MANAGER', label: '项目经理' },
  { value: 'ACCEPTOR', label: '验收人' },
  { value: 'EXECUTOR', label: '执行人' },
];

type Dialog =
  | { kind: 'create' }
  | { kind: 'edit' }
  | { kind: 'addMember' }
  | null;

export default function ProjectsPage() {
  const { message } = App.useApp();
  const { me, version } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProjectDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [dialogFiles, setDialogFiles] = useState<File[]>([]);
  const [employees, setEmployees] = useState<EmployeeResponse[]>([]);
  const [projectGroups, setProjectGroups] = useState<ProjectGroupResponse[]>([]);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [editOpeningId, setEditOpeningId] = useState<number | null>(null);
  const [form] = Form.useForm();

  const isOrgAdmin = me?.platformRoles?.includes('ORG_ADMIN') ?? false;

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setProjects(await projectApi.list());
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: number) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      setDetail(await projectApi.get(id));
    } catch (err) {
      setDetailError(describeError(err));
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const loadEmployees = useCallback(async () => {
    try {
      const page = await identityApi.employees({ status: 'ACTIVE', page: 0, size: 100 });
      setEmployees(page.items);
    } catch {
      setEmployees([]);
    }
  }, []);

  const loadProjectGroups = useCallback(async () => {
    try {
      setProjectGroups(await identityApi.projectGroups());
    } catch {
      setProjectGroups([]);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
    void loadEmployees();
    void loadProjectGroups();
  }, [loadProjects, loadEmployees, loadProjectGroups, version]);

  const openDetail = (id: number) => {
    setDetailId(id);
    setDetail(null);
    void loadDetail(id);
  };

  const openEdit = async (id: number) => {
    setEditOpeningId(id);
    try {
      const loaded = await projectApi.get(id);
      setDetail(loaded);
      setDialogFiles([]);
      setDialog({ kind: 'edit' });
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setEditOpeningId(null);
    }
  };

  const openDialog = async (next: Dialog) => {
    if (next) {
      setDialogFiles([]);
      if (employees.length === 0) await loadEmployees();
    }
    setDialog(next);
  };

  // 弹窗 Form 在打开时才挂载，等 dialog 状态更新后再回填
  useEffect(() => {
    if (!dialog) return;
    form.resetFields();
    setDialogFiles([]);
    if (dialog.kind === 'edit' && detail) {
      form.setFieldsValue({ name: detail.name, description: detail.description, projectGroupId: detail.projectGroupId });
    }
    if (dialog.kind === 'addMember') {
      form.setFieldsValue({ role: 'EXECUTOR' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog]);

  const uploadProjectFiles = async (files: File[]): Promise<number[]> => {
    const ids: number[] = [];
    for (const file of files) {
      const uploaded = await attachmentApi.upload(file, 'PROJECT');
      ids.push(uploaded.id);
    }
    return ids;
  };

  const submitDialog = async () => {
    if (!dialog) return;
    try {
      const values = await form.validateFields();
      setSaving(true);
      if (dialog.kind === 'create') {
        const attachmentIds = await uploadProjectFiles(dialogFiles);
        const created = await projectApi.create({
          code: values.code,
          name: values.name,
          description: values.description,
          projectGroupId: values.projectGroupId ?? null,
          initialAdminId: values.initialAdminId,
          attachmentIds,
        });
        message.success(`项目已创建：${created.name}`);
        setDialog(null);
        await loadProjects();
        openDetail(created.id);
      } else if (dialog.kind === 'edit' && detail) {
        const attachmentIds = await uploadProjectFiles(dialogFiles);
        const updated = await projectApi.update(detail.id, {
          name: values.name,
          description: values.description,
          projectGroupId: values.projectGroupId ?? null,
          attachmentIds,
        });
        setDetail(updated);
        message.success('项目信息已更新');
        setDialog(null);
        await loadProjects();
      } else if (dialog.kind === 'addMember' && detail) {
        await projectApi.addMember(detail.id, { employeeId: values.employeeId, role: values.role });
        message.success('成员已添加，相关通知与论坛同步事件已入队');
        setDialog(null);
        await loadDetail(detail.id);
        await loadProjects();
      }
    } catch (err) {
      if (err && typeof err === 'object' && 'errorFields' in err) return;
      message.error(describeError(err));
    } finally {
      setSaving(false);
    }
  };

  const changeRole = async (member: ProjectMemberResponse, role: ProjectRole) => {
    if (!detail) return;
    try {
      await projectApi.changeMemberRole(detail.id, member.employeeId, role);
      message.success(`已将 ${member.name} 调整为 ${ROLE_OPTIONS.find((r) => r.value === role)?.label}`);
      await loadDetail(detail.id);
    } catch (err) {
      message.error(describeError(err));
    }
  };

  const removeMember = async (member: ProjectMemberResponse) => {
    if (!detail) return;
    try {
      await projectApi.removeMember(detail.id, member.employeeId);
      message.success(`已移除成员 ${member.name}`);
      await loadDetail(detail.id);
      await loadProjects();
    } catch (err) {
      message.error(describeError(err));
    }
  };

  const activeMemberIds = new Set((detail?.members ?? []).filter((m) => m.active).map((m) => m.employeeId));
  const candidateEmployees = employees.filter((e) => !activeMemberIds.has(e.id));

  return (
    <div className="stack">
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <div>
          <div style={{ fontWeight: 600 }}>我可见的项目</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            共 {projects.length} 个项目 · 仅项目成员可查看项目内需求，治理管理员可维护项目信息
          </div>
        </div>
        <div className="spacer" />
        <Button icon={<ReloadOutlined />} onClick={() => void loadProjects()} />
        {isOrgAdmin && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => void openDialog({ kind: 'create' })}>
            新建项目
          </Button>
        )}
      </div>

      {error && <Alert type="error" showIcon title="加载项目失败" description={error} />}

      <div className="glass-table-card">
        <Table<ProjectResponse>
          rowKey="id"
          loading={loading}
          dataSource={projects}
          pagination={{
            current: page,
            pageSize,
            total: projects.length,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50],
            showTotal: (total) => `共 ${total} 条项目`,
            onChange: (nextPage, nextSize) => {
              setPage(nextSize !== pageSize ? 1 : nextPage);
              setPageSize(nextSize);
            },
          }}
          scroll={{ x: 1000 }}
          locale={{ emptyText: '暂无可见项目' }}
          columns={[
            {
              title: '项目',
              dataIndex: 'name',
              render: (_: unknown, record) => (
                <div>
                  <a className="clickable" onClick={() => openDetail(record.id)}>
                    {record.name}
                  </a>
                  <div className="muted mono">{record.code}</div>
                </div>
              ),
            },
            {
              title: '项目组',
              dataIndex: 'projectGroupName',
              width: 120,
              render: (value: string | null) => value || <span className="muted">—</span>,
            },
            {
              title: '我的角色',
              dataIndex: 'myRole',
              width: 120,
              render: (role: ProjectRole | null) => <ProjectRoleTag role={role} />,
            },
            { title: '成员数', dataIndex: 'memberCount', width: 80, align: 'right' },
            {
              title: '状态',
              dataIndex: 'status',
              width: 90,
              render: (status: string) => (status === 'ACTIVE' ? <Tag color="green">进行中</Tag> : <Tag>已归档</Tag>),
            },
            {
              title: '描述',
              dataIndex: 'description',
              ellipsis: true,
              render: (value: string | null) => value || <span className="muted">—</span>,
            },
            {
              title: '创建时间',
              dataIndex: 'createdAt',
              width: 150,
              render: (value: string) => <span className="muted" style={{ whiteSpace: 'nowrap' }}>{formatDateTime(value)}</span>,
            },
            {
              title: '编辑',
              width: 190,
              render: (_: unknown, record) => (
                <Space>
                  <Button
                    size="small"
                    loading={editOpeningId === record.id}
                    onClick={() => void openEdit(record.id)}
                  >
                    编辑
                  </Button>
                  <Button size="small" onClick={() => navigate(`/requirements?projectId=${record.id}`)}>
                    查看需求
                  </Button>
                </Space>
              ),
            },
          ]}
        />
      </div>

      <Drawer
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        size={780}
        title={
          detail ? (
            <div>
              <Space size={8}>
                <Typography.Title level={4} style={{ margin: 0, fontSize: 17 }}>
                  {detail.name}
                </Typography.Title>
                <span className="muted mono">{detail.code}</span>
                <ProjectRoleTag role={detail.myRole} />
                <Button
                  size="small"
                  type="primary"
                  onClick={() => navigate(`/requirements?projectId=${detail.id}`)}
                >
                  查看项目需求
                </Button>
              </Space>
            </div>
          ) : (
            '项目详情'
          )
        }
        destroyOnHidden
        extra={
          detail ? (
            <Space>
              {detail.canEditProject && (
                <Button size="small" onClick={() => void openDialog({ kind: 'edit' })}>
                  编辑项目
                </Button>
              )}
            </Space>
          ) : null
        }
      >
        {detailLoading && !detail ? (
          <Skeleton active paragraph={{ rows: 8 }} />
        ) : detailError ? (
          <Alert type="error" showIcon title="加载项目失败" description={detailError} />
        ) : detail ? (
          <>
            <Descriptions column={2} size="small" bordered>
              <Descriptions.Item label="项目编码">{detail.code}</Descriptions.Item>
              <Descriptions.Item label="状态">{detail.status === 'ACTIVE' ? '进行中' : '已归档'}</Descriptions.Item>
              <Descriptions.Item label="我的角色">
                <ProjectRoleTag role={detail.myRole} />
              </Descriptions.Item>
              <Descriptions.Item label="成员管理权限">{detail.canManageMembers ? '可管理' : '只读'}</Descriptions.Item>
              <Descriptions.Item label="所属项目组" span={2}>
                {detail.projectGroupName || <span className="muted">未归属项目组</span>}
              </Descriptions.Item>
              <Descriptions.Item label="创建时间">{formatDateTime(detail.createdAt)}</Descriptions.Item>
              <Descriptions.Item label="更新时间">{formatDateTime(detail.updatedAt)}</Descriptions.Item>
              <Descriptions.Item label="项目描述" span={2}>
                {detail.description || <span className="muted">—</span>}
              </Descriptions.Item>
            </Descriptions>

            <div className="detail-section-title" style={{ marginTop: 18 }}>
              项目附件（{(detail.attachments ?? []).length}）
            </div>
            <div style={{ marginBottom: 18 }}>
              <AttachmentList
                attachments={detail.attachments ?? []}
                compact
                emptyText="暂无项目附件"
              />
            </div>

            <div className="detail-section-title">
              项目成员（{detail.members.filter((m) => m.active).length} 人在职）
              {detail.canManageMembers && (
                <Button
                  size="small"
                  type="primary"
                  icon={<PlusOutlined />}
                  style={{ marginLeft: 'auto' }}
                  onClick={() => void openDialog({ kind: 'addMember' })}
                >
                  添加成员
                </Button>
              )}
            </div>
            <Table<ProjectMemberResponse>
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={detail.members}
              columns={[
                {
                  title: '姓名',
                  dataIndex: 'name',
                  render: (_: unknown, record) => (
                    <span>
                      {record.name}
                      {!record.active && (
                        <Tag style={{ marginLeft: 6 }} color="default">
                          已移除
                        </Tag>
                      )}
                    </span>
                  ),
                },
                { title: '员工号', dataIndex: 'employeeNo', width: 110, render: (v) => <span className="mono">{v ?? '—'}</span> },
                { title: '岗位', dataIndex: 'title', width: 120, render: (v) => v ?? '—' },
                {
                  title: '项目角色',
                  dataIndex: 'role',
                  width: 156,
                  render: (role: ProjectRole, record) =>
                    detail.canManageMembers && record.active ? (
                      <Select
                        size="small"
                        value={role}
                        style={{ width: 128 }}
                        options={ROLE_OPTIONS}
                        onChange={(value) => void changeRole(record, value)}
                      />
                    ) : (
                      <ProjectRoleTag role={role} />
                    ),
                },
                {
                  title: '加入时间',
                  dataIndex: 'joinedAt',
                  width: 132,
                  render: (v: string) => <span className="muted">{formatDateTime(v)}</span>,
                },
                ...(detail.canManageMembers
                  ? [
                      {
                        title: '操作',
                        width: 74,
                        render: (_: unknown, record: ProjectMemberResponse) =>
                          record.active ? (
                            <Popconfirm
                              title={`移除成员 ${record.name}？`}
                              description="移除为软删除，保留历史与审计；名下存在未完成需求时无法移除。"
                              onConfirm={() => void removeMember(record)}
                            >
                              <Button size="small" type="text" danger>
                                移除
                              </Button>
                            </Popconfirm>
                          ) : null,
                      },
                    ]
                  : []),
              ]}
            />
          </>
        ) : null}
      </Drawer>

      <Modal
        open={dialog !== null}
        title={dialog?.kind === 'create' ? '新建项目' : dialog?.kind === 'edit' ? '编辑项目 · 信息修改' : '添加项目成员'}
        onCancel={() => setDialog(null)}
        onOk={() => void submitDialog()}
        confirmLoading={saving}
        okText={dialog?.kind === 'edit' ? '保存修改' : '确认'}
        cancelText="取消"
        okButtonProps={{ disabled: dialog?.kind === 'edit' && !!detail && !detail.canEditProject }}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" style={{ marginTop: 8 }}>
          {dialog?.kind === 'create' && (
            <>
              <Form.Item
                name="code"
                label="项目编码"
                rules={[
                  { required: true, message: '请输入项目编码' },
                  { pattern: /^[A-Za-z0-9_-]{2,32}$/, message: '2-32 位字母、数字、下划线或连字符' },
                ]}
              >
                <Input placeholder="如 PORTAL（创建后不可修改）" />
              </Form.Item>
              <Form.Item name="name" label="项目名称" rules={[{ required: true, message: '请输入项目名称' }]}>
                <Input maxLength={160} />
              </Form.Item>
              <Form.Item name="description" label="项目描述">
                <TextArea rows={3} maxLength={2000} />
              </Form.Item>
              <Form.Item name="projectGroupId" label="所属项目组（可选）">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="可不选择；选择后项目归属该树形项目组"
                  options={projectGroups.map((g) => ({ value: g.id, label: `${g.name}（${g.memberCount} 人）` }))}
                />
              </Form.Item>
              <Form.Item name="initialAdminId" label="初始项目管理员" rules={[{ required: true, message: '请选择初始项目管理员' }]}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="从在职员工中选择（自动成为项目管理员）"
                  options={employees.map((e) => ({ value: e.id, label: `${e.name}（${e.employeeNo}）· ${e.title ?? e.departmentName ?? ''}` }))}
                />
              </Form.Item>
              <Form.Item label="项目资料（图片、文档）" style={{ marginBottom: 12 }}>
                <AttachmentPicker
                  files={dialogFiles}
                  onChange={setDialogFiles}
                  disabled={saving}
                  hint="支持点击或 Ctrl+V 粘贴，图片/PDF/TXT 可预览，单个 ≤20MB，最多 10 个"
                />
              </Form.Item>
            </>
          )}
          {dialog?.kind === 'edit' && (
            <>
              {detail && !detail.canEditProject && (
                <Alert
                  type="warning"
                  showIcon
                  title="当前身份无编辑权限"
                  description="仅项目管理员或治理管理员可修改项目信息。"
                  style={{ marginBottom: 12 }}
                />
              )}
              <Form.Item label="项目编码">
                <Input value={detail?.code ?? ''} disabled />
              </Form.Item>
              <Form.Item name="name" label="项目名称" rules={[{ required: true, message: '请输入项目名称' }]}>
                <Input maxLength={160} />
              </Form.Item>
              <Form.Item name="description" label="项目描述">
                <TextArea rows={3} maxLength={2000} />
              </Form.Item>
              <Form.Item name="projectGroupId" label="所属项目组（可选）">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="可不选择；选择后项目归属该树形项目组"
                  options={projectGroups.map((g) => ({ value: g.id, label: `${g.name}（${g.memberCount} 人）` }))}
                />
              </Form.Item>
              {(detail?.attachments ?? []).length > 0 && (
                <Form.Item label={`已上传项目附件（${detail?.attachments.length}）`}>
                  <AttachmentList attachments={detail?.attachments ?? []} compact />
                </Form.Item>
              )}
              <Form.Item label="新增项目资料（图片、文档）" style={{ marginBottom: 12 }}>
                <AttachmentPicker
                  files={dialogFiles}
                  onChange={setDialogFiles}
                  disabled={saving}
                  hint="支持点击或 Ctrl+V 粘贴，图片/PDF/TXT 可预览，单个 ≤20MB，最多 10 个"
                />
              </Form.Item>
            </>
          )}
          {dialog?.kind === 'addMember' && (
            <>
              <Form.Item name="employeeId" label="员工" rules={[{ required: true, message: '请选择员工' }]}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="选择在职员工"
                  options={candidateEmployees.map((e) => ({ value: e.id, label: `${e.name}（${e.employeeNo}）· ${e.title ?? ''}` }))}
                />
              </Form.Item>
              <Form.Item name="role" label="项目角色" rules={[{ required: true, message: '请选择项目角色' }]}>
                <Select options={ROLE_OPTIONS} />
              </Form.Item>
            </>
          )}
        </Form>
      </Modal>
    </div>
  );
}
