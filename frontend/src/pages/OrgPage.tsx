import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Checkbox,
  Descriptions,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { identityApi } from '../api/endpoints';
import { describeError } from '../api/http';
import type {
  DepartmentResponse,
  EmployeeResponse,
  ExternalAccountResponse,
  ExternalProvider,
  PlatformRole,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { PROVIDER_META, PlatformRoleTags, formatDateTime } from '../ui/meta';

const PROVIDERS: ExternalProvider[] = ['WECOM', 'DINGTALK', 'FEISHU', 'KEYCLOAK_UPSTREAM', 'HR', 'LDAP', 'DISCOURSE'];

type Dialog =
  | { kind: 'createEmployee' }
  | { kind: 'editEmployee'; employee: EmployeeResponse }
  | { kind: 'roles'; employee: EmployeeResponse }
  | { kind: 'disable'; employee: EmployeeResponse }
  | { kind: 'createDepartment' }
  | { kind: 'editDepartment'; department: DepartmentResponse }
  | null;

export default function OrgPage() {
  const { message } = App.useApp();
  const { me, version } = useAuth();
  const isOrgAdmin = me?.platformRoles?.includes('ORG_ADMIN') ?? false;
  const isPlatformAdmin = me?.platformRoles?.includes('PLATFORM_ADMIN') ?? false;

  const [activeTab, setActiveTab] = useState('employees');

  // ---------------- 员工
  const [employees, setEmployees] = useState<EmployeeResponse[]>([]);
  const [empTotal, setEmpTotal] = useState(0);
  const [empPage, setEmpPage] = useState(0);
  const [empSize, setEmpSize] = useState(10);
  const [keyword, setKeyword] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [deptFilter, setDeptFilter] = useState<number | undefined>();
  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'DISABLED' | undefined>();
  const [empLoading, setEmpLoading] = useState(false);
  const [empError, setEmpError] = useState<string | null>(null);

  // ---------------- 部门
  const [departments, setDepartments] = useState<DepartmentResponse[]>([]);
  const [deptError, setDeptError] = useState<string | null>(null);

  // ---------------- 弹窗与抽屉
  const [dialog, setDialog] = useState<Dialog>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();
  const [externalEmployee, setExternalEmployee] = useState<EmployeeResponse | null>(null);
  const [accounts, setAccounts] = useState<ExternalAccountResponse[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [bindForm] = Form.useForm();

  const loadDepartments = useCallback(async () => {
    try {
      setDeptError(null);
      setDepartments(await identityApi.departments());
    } catch (err) {
      setDeptError(describeError(err));
    }
  }, []);

  const loadEmployees = useCallback(async () => {
    setEmpLoading(true);
    setEmpError(null);
    try {
      const result = await identityApi.employees({
        keyword: keyword || undefined,
        departmentId: deptFilter,
        status: statusFilter,
        page: empPage,
        size: empSize,
      });
      setEmployees(result.items);
      setEmpTotal(result.total);
    } catch (err) {
      setEmpError(describeError(err));
    } finally {
      setEmpLoading(false);
    }
  }, [keyword, deptFilter, statusFilter, empPage, empSize]);

  useEffect(() => {
    void loadDepartments();
  }, [loadDepartments, version]);

  useEffect(() => {
    void loadEmployees();
  }, [loadEmployees, version]);

  const deptName = useMemo(() => new Map(departments.map((d) => [d.id, d.name])), [departments]);

  const loadAccounts = useCallback(async (employeeId: number) => {
    setAccountsLoading(true);
    try {
      setAccounts(await identityApi.externalAccounts(employeeId));
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setAccountsLoading(false);
    }
  }, [message]);

  const openExternal = (employee: EmployeeResponse) => {
    setExternalEmployee(employee);
    setAccounts([]);
    void loadAccounts(employee.id);
  };

  // 抽屉内容带有 destroyOnHidden：每次打开都是全新表单，无需在打开前重置
  const openDialog = (next: Dialog) => {
    setDialog(next);
  };

  // 弹窗 Form 在打开时才挂载，等 dialog 状态更新后再回填
  useEffect(() => {
    if (!dialog) return;
    form.resetFields();
    if (dialog.kind === 'editEmployee') {
      form.setFieldsValue({
        name: dialog.employee.name,
        email: dialog.employee.email,
        title: dialog.employee.title,
        departmentId: dialog.employee.departmentId,
      });
    }
    if (dialog.kind === 'roles') {
      form.setFieldsValue({ platformRoles: dialog.employee.platformRoles });
    }
    if (dialog.kind === 'editDepartment') {
      form.setFieldsValue({ name: dialog.department.name, parentId: dialog.department.parentId });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog]);

  const submitDialog = async () => {
    if (!dialog) return;
    try {
      const values = await form.validateFields();
      setSaving(true);
      switch (dialog.kind) {
        case 'createEmployee':
          await identityApi.createEmployee({
            employeeNo: values.employeeNo,
            name: values.name,
            email: values.email || undefined,
            title: values.title || undefined,
            departmentId: values.departmentId,
          });
          message.success('员工已创建');
          break;
        case 'editEmployee':
          await identityApi.updateEmployee(dialog.employee.id, {
            name: values.name,
            email: values.email || undefined,
            title: values.title || undefined,
            departmentId: values.departmentId,
          });
          message.success('员工资料已更新');
          break;
        case 'roles':
          await identityApi.updatePlatformRoles(dialog.employee.id, (values.platformRoles ?? []) as PlatformRole[]);
          message.success('平台角色已更新');
          break;
        case 'disable':
          await identityApi.disableEmployee(dialog.employee.id, values.reason || undefined);
          message.success('员工已停用');
          break;
        case 'createDepartment':
          await identityApi.createDepartment({ code: values.code, name: values.name, parentId: values.parentId ?? null });
          message.success('部门已创建');
          break;
        case 'editDepartment':
          await identityApi.updateDepartment(dialog.department.id, { name: values.name, parentId: values.parentId ?? null });
          message.success('部门已更新');
          break;
      }
      setDialog(null);
      await Promise.all([loadEmployees(), loadDepartments()]);
    } catch (err) {
      if (err && typeof err === 'object' && 'errorFields' in err) return;
      message.error(describeError(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleEmployee = async (employee: EmployeeResponse) => {
    try {
      if (employee.status === 'ACTIVE') {
        openDialog({ kind: 'disable', employee });
        return;
      }
      await identityApi.enableEmployee(employee.id);
      message.success(`已启用 ${employee.name}`);
      await loadEmployees();
    } catch (err) {
      message.error(describeError(err));
    }
  };

  const deactivateDepartment = async (department: DepartmentResponse) => {
    try {
      await identityApi.deactivateDepartment(department.id);
      message.success(`已停用部门 ${department.name}`);
      await loadDepartments();
    } catch (err) {
      message.error(describeError(err));
    }
  };

  const bindAccount = async () => {
    if (!externalEmployee) return;
    try {
      const values = await bindForm.validateFields();
      await identityApi.bindExternalAccount(externalEmployee.id, {
        provider: values.provider,
        tenantId: values.tenantId,
        externalUserId: values.externalUserId,
        displayName: values.displayName || undefined,
      });
      message.success('外部账号已绑定');
      bindForm.resetFields();
      await loadAccounts(externalEmployee.id);
    } catch (err) {
      if (err && typeof err === 'object' && 'errorFields' in err) return;
      message.error(describeError(err));
    }
  };

  const unbindAccount = async (account: ExternalAccountResponse) => {
    try {
      await identityApi.unbindExternalAccount(account.id);
      message.success('外部账号已解绑');
      if (externalEmployee) await loadAccounts(externalEmployee.id);
    } catch (err) {
      message.error(describeError(err));
    }
  };

  const employeeTab = (
    <>
      <div className="toolbar">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="搜索姓名 / 员工号 / 邮箱"
          style={{ width: 220 }}
          value={keywordInput}
          onChange={(e) => setKeywordInput(e.target.value)}
          onPressEnter={() => {
            setKeyword(keywordInput.trim());
            setEmpPage(0);
          }}
          onBlur={() => {
            if (keywordInput.trim() !== keyword) {
              setKeyword(keywordInput.trim());
              setEmpPage(0);
            }
          }}
        />
        <Select
          allowClear
          placeholder="全部部门"
          style={{ width: 160 }}
          value={deptFilter}
          onChange={(value) => {
            setDeptFilter(value);
            setEmpPage(0);
          }}
          options={departments.map((d) => ({ value: d.id, label: d.name }))}
        />
        <Select
          allowClear
          placeholder="全部状态"
          style={{ width: 120 }}
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value);
            setEmpPage(0);
          }}
          options={[
            { value: 'ACTIVE', label: '在职' },
            { value: 'DISABLED', label: '已停用' },
          ]}
        />
        <div className="spacer" />
        <Button icon={<ReloadOutlined />} onClick={() => void loadEmployees()} />
        {isOrgAdmin && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openDialog({ kind: 'createEmployee' })}>
            新建员工
          </Button>
        )}
      </div>
      {empError && <Alert type="error" showIcon title="加载员工失败" description={empError} style={{ marginBottom: 12 }} />}
      <Table<EmployeeResponse>
        rowKey="id"
        loading={empLoading}
        dataSource={employees}
        scroll={{ x: 1060 }}
        pagination={{
          current: empPage + 1,
          pageSize: empSize,
          total: empTotal,
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 50],
          showTotal: (total) => `共 ${total} 名员工`,
          onChange: (nextPage, nextSize) => {
            setEmpPage(nextSize !== empSize ? 0 : nextPage - 1);
            setEmpSize(nextSize);
          },
        }}
        columns={[
          { title: '员工号', dataIndex: 'employeeNo', width: 96, render: (v: string) => <span className="mono">{v}</span> },
          {
            title: '姓名',
            dataIndex: 'name',
            width: 98,
            render: (v: string, record) => (
              <span>
                {isOrgAdmin || isPlatformAdmin || record.id === me?.employeeId ? (
                  <Link to={`/topology?employeeId=${record.id}`} data-tip="查看员工工作流拓扑">{v}</Link>
                ) : v}
                {record.id === me?.employeeId && (
                  <Tag color="blue" style={{ marginLeft: 6 }}>
                    我
                  </Tag>
                )}
              </span>
            ),
          },
          { title: '岗位', dataIndex: 'title', width: 112, render: (v: string | null) => v ?? '—' },
          {
            title: '部门',
            dataIndex: 'departmentName',
            width: 104,
            render: (v: string | null, record) => v ?? deptName.get(record.departmentId ?? -1) ?? '—',
          },
          {
            title: '平台角色',
            dataIndex: 'platformRoles',
            width: 148,
            render: (roles: PlatformRole[]) => <PlatformRoleTags roles={roles} />,
          },
          {
            title: '状态',
            dataIndex: 'status',
            width: 76,
            render: (status: string) =>
              status === 'ACTIVE' ? <Tag color="green">在职</Tag> : <Tag color="default">已停用</Tag>,
          },
          {
            title: '入职建档',
            dataIndex: 'createdAt',
            width: 150,
            render: (v: string) => <span className="muted" style={{ whiteSpace: 'nowrap' }}>{formatDateTime(v)}</span>,
          },
          {
            title: '操作',
            width: 286,
            render: (_: unknown, record) => (
              <Space size={0} wrap={false}>
                <Button size="small" type="link" onClick={() => openExternal(record)}>
                  外部账号
                </Button>
                {isOrgAdmin && (
                  <Button size="small" type="link" onClick={() => openDialog({ kind: 'editEmployee', employee: record })}>
                    编辑
                  </Button>
                )}
                {isPlatformAdmin && (
                  <Button size="small" type="link" onClick={() => openDialog({ kind: 'roles', employee: record })}>
                    平台角色
                  </Button>
                )}
                {isOrgAdmin && (
                  <Button
                    size="small"
                    type="link"
                    danger={record.status === 'ACTIVE'}
                    disabled={record.id === me?.employeeId}
                    onClick={() => void toggleEmployee(record)}
                  >
                    {record.status === 'ACTIVE' ? '停用' : '启用'}
                  </Button>
                )}
              </Space>
            ),
          },
        ]}
      />
    </>
  );

  const departmentTab = (
    <>
      <div className="toolbar">
        <div className="muted" style={{ fontSize: 12.5 }}>
          组织目录（仅组织管理员可维护）；部门下仍有在职员工或启用子部门时不可停用。
        </div>
        <div className="spacer" />
        <Button icon={<ReloadOutlined />} onClick={() => void loadDepartments()} />
        {isOrgAdmin && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openDialog({ kind: 'createDepartment' })}>
            新建部门
          </Button>
        )}
      </div>
      {deptError && <Alert type="error" showIcon title="加载部门失败" description={deptError} style={{ marginBottom: 12 }} />}
      <Table<DepartmentResponse>
        rowKey="id"
        pagination={false}
        dataSource={departments}
        columns={[
          { title: '部门编码', dataIndex: 'code', width: 120, render: (v: string) => <span className="mono">{v}</span> },
          { title: '部门名称', dataIndex: 'name' },
          {
            title: '上级部门',
            dataIndex: 'parentId',
            width: 140,
            render: (v: number | null) => (v ? deptName.get(v) ?? `#${v}` : <span className="muted">—（根）</span>),
          },
          { title: '员工数', dataIndex: 'employeeCount', width: 84, align: 'right' },
          {
            title: '状态',
            dataIndex: 'active',
            width: 84,
            render: (active: boolean) => (active ? <Tag color="green">启用</Tag> : <Tag>已停用</Tag>),
          },
          {
            title: '创建时间',
            dataIndex: 'createdAt',
            width: 140,
            render: (v: string) => <span className="muted">{formatDateTime(v)}</span>,
          },
          ...(isOrgAdmin
            ? [
                {
                  title: '操作',
                  width: 140,
                  render: (_: unknown, record: DepartmentResponse) => (
                    <Space size={4}>
                      <Button
                        size="small"
                        type="link"
                        disabled={!record.active}
                        onClick={() => openDialog({ kind: 'editDepartment', department: record })}
                      >
                        编辑
                      </Button>
                      {record.active && (
                        <Popconfirm
                          title={`停用部门 ${record.name}？`}
                          description="部门下仍有在职员工或启用子部门时无法停用。"
                          onConfirm={() => void deactivateDepartment(record)}
                        >
                          <Button size="small" type="link" danger>
                            停用
                          </Button>
                        </Popconfirm>
                      )}
                    </Space>
                  ),
                },
              ]
            : []),
        ]}
      />
    </>
  );

  const dialogTitle = !dialog
    ? ''
    : dialog.kind === 'createEmployee'
      ? '新建员工'
      : dialog.kind === 'editEmployee'
        ? `编辑员工 · ${dialog.employee.name}`
        : dialog.kind === 'roles'
          ? `平台角色 · ${dialog.employee.name}`
          : dialog.kind === 'disable'
            ? `停用员工 · ${dialog.employee.name}`
            : dialog.kind === 'createDepartment'
              ? '新建部门'
              : `编辑部门 · ${dialog.department.name}`;

  return (
    <div className="glass-table-card">
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'employees', label: '员工目录', children: employeeTab },
          { key: 'departments', label: '部门结构', children: departmentTab },
        ]}
      />

      <Modal
        open={dialog !== null}
        title={dialogTitle}
        onCancel={() => setDialog(null)}
        onOk={() => void submitDialog()}
        confirmLoading={saving}
        okText="确认"
        cancelText="取消"
        okButtonProps={{ danger: dialog?.kind === 'disable' }}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" style={{ marginTop: 8 }}>
          {dialog?.kind === 'createEmployee' && (
            <>
              <Form.Item
                name="employeeNo"
                label="员工号"
                rules={[
                  { required: true, message: '请输入员工号' },
                  { pattern: /^[A-Za-z0-9_-]{2,32}$/, message: '2-32 位字母、数字、下划线或连字符' },
                ]}
                extra="创建后统一转为大写；开发模式下即 X-Dev-User 请求头的取值"
              >
                <Input placeholder="如 ZHANGSAN" />
              </Form.Item>
              <Form.Item name="name" label="姓名" rules={[{ required: true, message: '请输入姓名' }]}>
                <Input maxLength={80} />
              </Form.Item>
              <Form.Item name="email" label="邮箱" rules={[{ type: 'email', message: '邮箱格式不正确' }]}>
                <Input maxLength={160} />
              </Form.Item>
              <Form.Item name="title" label="岗位">
                <Input maxLength={100} />
              </Form.Item>
              <Form.Item name="departmentId" label="所属部门" rules={[{ required: true, message: '请选择部门' }]}>
                <Select
                  placeholder="选择启用中的部门"
                  options={departments.filter((d) => d.active).map((d) => ({ value: d.id, label: d.name }))}
                />
              </Form.Item>
            </>
          )}

          {dialog?.kind === 'editEmployee' && (
            <>
              <Form.Item name="name" label="姓名" rules={[{ required: true, message: '请输入姓名' }]}>
                <Input maxLength={80} />
              </Form.Item>
              <Form.Item name="email" label="邮箱" rules={[{ type: 'email', message: '邮箱格式不正确' }]}>
                <Input maxLength={160} />
              </Form.Item>
              <Form.Item name="title" label="岗位">
                <Input maxLength={100} />
              </Form.Item>
              <Form.Item name="departmentId" label="所属部门" rules={[{ required: true, message: '请选择部门' }]}>
                <Select
                  placeholder="选择启用中的部门"
                  options={departments.filter((d) => d.active).map((d) => ({ value: d.id, label: d.name }))}
                />
              </Form.Item>
            </>
          )}

          {dialog?.kind === 'roles' && (
            <Form.Item name="platformRoles" label="平台角色（与项目内角色分离）">
              <Checkbox.Group
                style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                options={[
                  { value: 'PLATFORM_ADMIN', label: '平台管理员：全局身份接入、系统配置、审计查询与 Outbox 运维' },
                  { value: 'ORG_ADMIN', label: '组织管理员：组织目录、员工账号、项目创建与人员授权' },
                ]}
              />
            </Form.Item>
          )}

          {dialog?.kind === 'disable' && (
            <>
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 12 }}
                title="停用后该员工无法登录，也不会出现在项目成员候选中；历史数据与审计保留。"
              />
              <Form.Item name="reason" label="停用原因（可选）">
                <Input.TextArea rows={3} maxLength={500} />
              </Form.Item>
            </>
          )}

          {dialog?.kind === 'createDepartment' && (
            <>
              <Form.Item
                name="code"
                label="部门编码"
                rules={[
                  { required: true, message: '请输入部门编码' },
                  { pattern: /^[A-Za-z0-9_-]{2,32}$/, message: '2-32 位字母、数字、下划线或连字符' },
                ]}
              >
                <Input placeholder="如 INFRA" />
              </Form.Item>
              <Form.Item name="name" label="部门名称" rules={[{ required: true, message: '请输入部门名称' }]}>
                <Input maxLength={100} />
              </Form.Item>
              <Form.Item name="parentId" label="上级部门">
                <Select
                  allowClear
                  placeholder="不选则为根部门"
                  options={departments.filter((d) => d.active).map((d) => ({ value: d.id, label: d.name }))}
                />
              </Form.Item>
            </>
          )}

          {dialog?.kind === 'editDepartment' && (
            <>
              <Form.Item name="name" label="部门名称" rules={[{ required: true, message: '请输入部门名称' }]}>
                <Input maxLength={100} />
              </Form.Item>
              <Form.Item name="parentId" label="上级部门">
                <Select
                  allowClear
                  placeholder="不选则为根部门"
                  options={departments
                    .filter((d) => d.active && d.id !== dialog.department.id)
                    .map((d) => ({ value: d.id, label: d.name }))}
                />
              </Form.Item>
            </>
          )}
        </Form>
      </Modal>

      <Drawer
        open={externalEmployee !== null}
        onClose={() => setExternalEmployee(null)}
        size={560}
        title={externalEmployee ? `外部账号映射 · ${externalEmployee.name}（${externalEmployee.employeeNo}）` : '外部账号映射'}
        destroyOnHidden
      >
        {externalEmployee && (
          <>
            <Descriptions column={2} size="small" bordered style={{ marginBottom: 14 }}>
              <Descriptions.Item label="部门">{externalEmployee.departmentName ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="岗位">{externalEmployee.title ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="邮箱" span={2}>{externalEmployee.email ?? '—'}</Descriptions.Item>
            </Descriptions>

            <div className="detail-section-title" style={{ marginTop: 0 }}>
              已绑定账号（{accounts.length}）
            </div>
            <Table<ExternalAccountResponse>
              rowKey="id"
              size="small"
              loading={accountsLoading}
              pagination={false}
              dataSource={accounts}
              locale={{ emptyText: '暂未绑定任何外部账号' }}
              columns={[
                { title: '身份提供方', dataIndex: 'provider', width: 110, render: (v: ExternalProvider) => <Tag color="blue">{PROVIDER_META[v] ?? v}</Tag> },
                { title: '租户 / 企业 ID', dataIndex: 'tenantId', render: (v: string) => <span className="mono">{v}</span> },
                { title: '外部用户 ID', dataIndex: 'externalUserId', render: (v: string) => <span className="mono">{v}</span> },
                { title: '显示名', dataIndex: 'displayName', render: (v: string | null) => v ?? '—' },
                ...(isOrgAdmin
                  ? [
                      {
                        title: '操作',
                        width: 64,
                        render: (_: unknown, record: ExternalAccountResponse) => (
                          <Popconfirm title="解绑该外部账号？" onConfirm={() => void unbindAccount(record)}>
                            <Button size="small" type="link" danger>
                              解绑
                            </Button>
                          </Popconfirm>
                        ),
                      },
                    ]
                  : []),
              ]}
            />

            {isOrgAdmin ? (
              <>
                <div className="detail-section-title">绑定新账号</div>
                <Form form={bindForm} layout="vertical">
                  <Space size={12} style={{ display: 'flex' }}>
                    <Form.Item name="provider" label="身份提供方" rules={[{ required: true, message: '请选择' }]} style={{ flex: 1 }}>
                      <Select options={PROVIDERS.map((p) => ({ value: p, label: `${PROVIDER_META[p]}（${p}）` }))} />
                    </Form.Item>
                    <Form.Item name="tenantId" label="租户 / 企业 ID" rules={[{ required: true, message: '请输入租户 ID' }]} style={{ flex: 1 }}>
                      <Input maxLength={64} />
                    </Form.Item>
                  </Space>
                  <Space size={12} style={{ display: 'flex' }}>
                    <Form.Item name="externalUserId" label="外部用户 ID" rules={[{ required: true, message: '请输入外部用户 ID' }]} style={{ flex: 1 }}>
                      <Input maxLength={128} />
                    </Form.Item>
                    <Form.Item name="displayName" label="显示名（可选）" style={{ flex: 1 }}>
                      <Input maxLength={120} />
                    </Form.Item>
                  </Space>
                  <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 10 }}>
                    同一提供方 + 租户 + 外部用户 ID 只能映射到一名员工，禁止重复映射或仅凭邮箱自动合并。
                  </Typography.Text>
                  <Button type="primary" onClick={() => void bindAccount()}>
                    绑定账号
                  </Button>
                </Form>
              </>
            ) : (
              <Alert
                type="info"
                showIcon
                style={{ marginTop: 14 }}
                title="仅组织管理员可维护外部账号映射"
              />
            )}
          </>
        )}
      </Drawer>
    </div>
  );
}
