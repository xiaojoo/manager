import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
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
import {
  ApartmentOutlined,
  BankOutlined,
  BranchesOutlined,
  BuildOutlined,
  BulbOutlined,
  ClusterOutlined,
  CodeOutlined,
  DeleteOutlined,
  DeploymentUnitOutlined,
  DownOutlined,
  EditOutlined,
  ExperimentOutlined,
  GlobalOutlined,
  NodeIndexOutlined,
  PlusOutlined,
  ProjectOutlined,
  ReloadOutlined,
  RocketOutlined,
  SearchOutlined,
  ShopOutlined,
  SolutionOutlined,
  StopOutlined,
  TeamOutlined,
  ToolOutlined,
  UserAddOutlined,
  UsergroupAddOutlined,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { identityApi } from '../api/endpoints';
import { describeError } from '../api/http';
import type {
  DepartmentResponse,
  EmployeeResponse,
  ExternalAccountResponse,
  ExternalProvider,
  PlatformRole,
  ProjectGroupResponse,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { PROVIDER_META, PlatformRoleTags, formatDateTime } from '../ui/meta';
import PermissionConfigPanel from '../components/PermissionConfigPanel';

const PROVIDERS: ExternalProvider[] = ['WECOM', 'DINGTALK', 'FEISHU', 'KEYCLOAK_UPSTREAM', 'HR', 'LDAP', 'DISCOURSE'];

type Dialog =
  | { kind: 'createEmployee' }
  | { kind: 'editEmployee'; employee: EmployeeResponse }
  | { kind: 'roles'; employee: EmployeeResponse }
  | { kind: 'disable'; employee: EmployeeResponse }
  | { kind: 'createDepartment'; parentId?: number | null }
  | { kind: 'editDepartment'; department: DepartmentResponse }
  | { kind: 'createProjectGroup'; parentId?: number | null }
  | { kind: 'editProjectGroup'; group: ProjectGroupResponse }
  | null;

interface OrgTreeNode<T> {
  item: T;
  children: OrgTreeNode<T>[];
}

interface OrgTreeViewProps<T> {
  nodes: OrgTreeNode<T>[];
  getId: (item: T) => number;
  collapsedIds: Set<number>;
  onToggle: (id: number) => void;
  renderNode: (
    item: T,
    opts: { hasChildren: boolean; collapsed: boolean; toggle: () => void },
  ) => ReactNode;
}

function OrgTreeView<T>({ nodes, getId, collapsedIds, onToggle, renderNode }: OrgTreeViewProps<T>) {
  if (nodes.length === 0) return null;
  return (
    <div className="org-tree-children">
      {nodes.map((node) => {
        const id = getId(node.item);
        const hasChildren = node.children.length > 0;
        const collapsed = collapsedIds.has(id);
        return (
          <div className="org-tree-node-wrap" key={id}>
            {renderNode(node.item, { hasChildren, collapsed, toggle: () => onToggle(id) })}
            {hasChildren && !collapsed && (
              <OrgTreeView
                nodes={node.children}
                getId={getId}
                collapsedIds={collapsedIds}
                onToggle={onToggle}
                renderNode={renderNode}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** 叶子节点图标色调：不同叶子节点使用不同颜色，便于区分 */
const LEAF_TONES = ['tone-blue', 'tone-green', 'tone-violet', 'tone-amber', 'tone-rose', 'tone-cyan'];
function leafTone(id: number): string {
  return LEAF_TONES[Math.abs(id) % LEAF_TONES.length];
}

/** 节点图标轮换：不同部门 / 项目组使用不同图标，避免整棵树图标千篇一律 */
const DEPT_ICONS = [
  BankOutlined,
  BuildOutlined,
  ClusterOutlined,
  ShopOutlined,
  GlobalOutlined,
  DeploymentUnitOutlined,
  ExperimentOutlined,
  NodeIndexOutlined,
];
const GROUP_ICONS = [
  UsergroupAddOutlined,
  ProjectOutlined,
  RocketOutlined,
  BulbOutlined,
  ToolOutlined,
  CodeOutlined,
  BranchesOutlined,
  SolutionOutlined,
];
function pickNodeIcon(icons: typeof DEPT_ICONS, id: number): ReactNode {
  const Icon = icons[Math.abs(id) % icons.length];
  return <Icon />;
}

/** 组织树连线：竖向 S 曲线，与工作流拓扑图一致 */
function orgCurve(x1: number, y1: number, x2: number, y2: number): string {
  const my = (y1 + y2) / 2;
  return `M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}`;
}

interface OrgTreeDiagramProps {
  tone: 'dept' | 'group';
  icon: ReactNode;
  title: string;
  subtitle: string;
  active: boolean;
  children: ReactNode;
}

/**
 * 组织树画布：卡片沿用工作流拓扑图样式，连线用 SVG 绘制虚线 + 流动圆点，
 * 位置根据实际布局测量，折叠/展开或窗口尺寸变化时自动重绘。
 */
function OrgTreeDiagram({ tone, icon, title, subtitle, active, children }: OrgTreeDiagramProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [links, setLinks] = useState<string[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  // 根卡片与下方节点卡片保持同宽同高
  const [rootSize, setRootSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    if (!active) return undefined;
    const box = boxRef.current;
    if (!box) return undefined;
    let raf = 0;
    let lastSig = '';

    const draw = () => {
      raf = 0;
      const cr = box.getBoundingClientRect();
      if (cr.width < 1 || cr.height < 1) return;
      const ox = cr.left + box.clientLeft - box.scrollLeft;
      const oy = cr.top + box.clientTop - box.scrollTop;
      const rootEl = box.querySelector<HTMLElement>('.org-tree-root-node');
      // 以第一张节点卡片为基准，让根卡片宽高与其一致
      const firstCard = box.querySelector<HTMLElement>('.org-tree-card');
      if (firstCard) {
        const fr = firstCard.getBoundingClientRect();
        const rw = Math.round(fr.width);
        const rh = Math.round(fr.height);
        if (rw > 0 && rh > 0) {
          setRootSize((prev) => (prev.w === rw && prev.h === rh ? prev : { w: rw, h: rh }));
        }
      }
      const next: string[] = [];

      const edge = (el: HTMLElement) => {
        const r = el.getBoundingClientRect();
        return { cx: r.left + r.width / 2 - ox, top: r.top - oy, bottom: r.bottom - oy };
      };

      const walk = (parent: HTMLElement, container: HTMLElement) => {
        const p = edge(parent);
        Array.from(container.children).forEach((child) => {
          if (!(child instanceof HTMLElement) || !child.classList.contains('org-tree-node-wrap')) return;
          const card = Array.from(child.children).find(
            (c): c is HTMLElement => c instanceof HTMLElement && c.classList.contains('org-tree-card'),
          );
          if (!card) return;
          const c = edge(card);
          next.push(orgCurve(p.cx, p.bottom, c.cx, c.top));
          const sub = Array.from(child.children).find(
            (n): n is HTMLElement => n instanceof HTMLElement && n.classList.contains('org-tree-children'),
          );
          if (sub) walk(card, sub);
        });
      };

      const top = box.querySelector<HTMLElement>('.org-tree-body > .org-tree-children');
      if (rootEl && top) walk(rootEl, top);

      // SVG 与滚动容器同尺寸，避免自身撑出滚动区域（只作为连线覆盖层）
      const w = box.clientWidth;
      const h = box.clientHeight;
      if (w < 1 || h < 1) return;
      const sig = `${w}x${h}|${next.join('|')}`;
      if (sig === lastSig) return;
      lastSig = sig;
      setSize({ w, h });
      setLinks(next);
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };
    schedule();
    const ro = new ResizeObserver(schedule);
    ro.observe(box);
    const mo = new MutationObserver(schedule);
    mo.observe(box, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [active]);

  return (
    <div className="org-tree-panel org-tree-canvas" ref={boxRef}>
      {size.w > 0 && (
        <svg
          className="org-tree-lines"
          width={size.w}
          height={size.h}
          viewBox={`0 0 ${size.w} ${size.h}`}
          aria-hidden="true"
        >
          {links.map((d, index) => (
            <Fragment key={index}>
              <path className="org-wire" d={d} />
              <circle className="org-wdot" r="2.6" fill={index % 2 === 0 ? '#2f6fed' : '#5f8fe8'}>
                <animateMotion dur={index % 2 === 0 ? '3.6s' : '4.4s'} repeatCount="indefinite" path={d} />
              </circle>
            </Fragment>
          ))}
        </svg>
      )}
      <div className="org-tree-root">
        <div
          className={`org-tree-root-node${tone === 'group' ? ' org-tree-root-group' : ''}`}
          style={rootSize.w > 0 ? { width: rootSize.w, height: rootSize.h } : undefined}
        >
          <span className="org-tree-root-icon">{icon}</span>
          <div className="org-tree-root-text">
            <b>{title}</b>
            <span>{subtitle}</span>
          </div>
        </div>
      </div>
      <div className="org-tree-body">{children}</div>
    </div>
  );
}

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

  // ---------------- 项目组
  const canManageGroups = isOrgAdmin || isPlatformAdmin;
  const [projectGroups, setProjectGroups] = useState<ProjectGroupResponse[]>([]);
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [groupMemberDrawerOpen, setGroupMemberDrawerOpen] = useState(false);
  const [groupSearchInput, setGroupSearchInput] = useState('');
  const [groupSearchKeyword, setGroupSearchKeyword] = useState('');
  const [groupSearchResults, setGroupSearchResults] = useState<EmployeeResponse[]>([]);
  const [groupSearchDeptId, setGroupSearchDeptId] = useState<number | undefined>();
  const [groupHasSearched, setGroupHasSearched] = useState(false);
  const [groupSearchLoading, setGroupSearchLoading] = useState(false);
  const [addingEmployeeId, setAddingEmployeeId] = useState<number | null>(null);
  const [departmentDrawer, setDepartmentDrawer] = useState<DepartmentResponse | null>(null);
  const [deptEmployees, setDeptEmployees] = useState<EmployeeResponse[]>([]);
  const [deptEmployeesTotal, setDeptEmployeesTotal] = useState(0);
  const [deptEmployeesLoading, setDeptEmployeesLoading] = useState(false);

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

  const loadProjectGroups = useCallback(async () => {
    try {
      setGroupsError(null);
      const groups = await identityApi.projectGroups();
      setProjectGroups(groups);
      setSelectedGroupId((prev) => (prev != null && groups.some((g) => g.id === prev) ? prev : null));
    } catch (err) {
      setGroupsError(describeError(err));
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
    void loadProjectGroups();
  }, [loadDepartments, loadProjectGroups, version]);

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
    if (dialog.kind === 'createDepartment') {
      form.setFieldsValue({ parentId: dialog.parentId ?? null });
    }
    if (dialog.kind === 'editProjectGroup') {
      form.setFieldsValue({ name: dialog.group.name, parentId: dialog.group.parentId });
    }
    if (dialog.kind === 'createProjectGroup') {
      form.setFieldsValue({ parentId: dialog.parentId ?? null });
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
        case 'createProjectGroup':
          await identityApi.createProjectGroup({ name: values.name, parentId: values.parentId ?? null });
          message.success('项目组已创建');
          break;
        case 'editProjectGroup':
          await identityApi.updateProjectGroup(dialog.group.id, { name: values.name, parentId: values.parentId ?? null });
          message.success('项目组已更新');
          break;
      }
      setDialog(null);
      await Promise.all([loadEmployees(), loadDepartments(), loadProjectGroups()]);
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

  const loadGroupSearchResults = useCallback(async (keyword: string, departmentId?: number) => {
    setGroupHasSearched(true);
    setGroupSearchLoading(true);
    try {
      const page = await identityApi.employees({
        keyword: keyword || undefined,
        departmentId: departmentId ?? undefined,
        status: 'ACTIVE',
        page: 0,
        size: 100,
      });
      setGroupSearchResults(page.items);
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setGroupSearchLoading(false);
    }
  }, [message]);

  const openGroupDrawer = (group: ProjectGroupResponse) => {
    setSelectedGroupId(group.id);
    setGroupSearchInput('');
    setGroupSearchKeyword('');
    setGroupSearchDeptId(undefined);
    setGroupHasSearched(false);
    setGroupSearchResults([]);
    setGroupMemberDrawerOpen(true);
  };

  const addGroupMember = async (employeeId: number) => {
    if (selectedGroupId == null) return;
    setAddingEmployeeId(employeeId);
    try {
      await identityApi.addProjectGroupMember(selectedGroupId, employeeId);
      message.success('已加入项目组');
      await loadProjectGroups();
      await loadGroupSearchResults(groupSearchKeyword, groupSearchDeptId);
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setAddingEmployeeId(null);
    }
  };

  const removeGroupMember = async (employeeId: number) => {
    if (selectedGroupId == null) return;
    try {
      await identityApi.removeProjectGroupMember(selectedGroupId, employeeId);
      message.success('已移出项目组');
      await loadProjectGroups();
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

  const deptTreeData = useMemo(() => {
    const byParent = new Map<number | null, DepartmentResponse[]>();
    departments.forEach((d) => {
      const key = d.parentId ?? null;
      const list = byParent.get(key) ?? [];
      list.push(d);
      byParent.set(key, list);
    });
    const build = (parentId: number | null): OrgTreeNode<DepartmentResponse>[] =>
      (byParent.get(parentId) ?? []).map((d) => ({ item: d, children: build(d.id) }));
    return build(null);
  }, [departments]);

  const selectedGroup = projectGroups.find((g) => g.id === selectedGroupId) ?? null;

  const groupTreeData = useMemo(() => {
    const byParent = new Map<number | null, ProjectGroupResponse[]>();
    projectGroups.forEach((g) => {
      const key = g.parentId ?? null;
      const list = byParent.get(key) ?? [];
      list.push(g);
      byParent.set(key, list);
    });
    const build = (parentId: number | null): OrgTreeNode<ProjectGroupResponse>[] =>
      (byParent.get(parentId) ?? []).map((g) => ({ item: g, children: build(g.id) }));
    return build(null);
  }, [projectGroups]);

  const [deptCollapsed, setDeptCollapsed] = useState<Set<number>>(new Set());
  const [groupCollapsed, setGroupCollapsed] = useState<Set<number>>(new Set());

  const toggleDept = (id: number) => {
    setDeptCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleGroup = (id: number) => {
    setGroupCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openDepartmentDrawer = async (department: DepartmentResponse) => {
    setDepartmentDrawer(department);
    setDeptEmployees([]);
    setDeptEmployeesTotal(0);
    setDeptEmployeesLoading(true);
    try {
      const page = await identityApi.employees({ departmentId: department.id, page: 0, size: 100 });
      setDeptEmployees(page.items);
      setDeptEmployeesTotal(page.total);
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setDeptEmployeesLoading(false);
    }
  };

  const renderDeptCard = (
    d: DepartmentResponse,
    opts: { hasChildren: boolean; collapsed: boolean; toggle: () => void },
  ) => (
    <div
      className={`org-tree-card org-tree-card-dept${d.active ? '' : ' inactive'}`}
      role="button"
      tabIndex={0}
      onClick={() => void openDepartmentDrawer(d)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          void openDepartmentDrawer(d);
        }
      }}
    >
      <div className="org-tree-card-top">
        <span className={`org-tree-icon${opts.hasChildren ? '' : ` ${leafTone(d.id)}`}`}>{pickNodeIcon(DEPT_ICONS, d.id)}</span>
        <div className="org-tree-card-title">
          <b>{d.name}</b>
          <span className="mono">{d.code}</span>
        </div>
        {opts.hasChildren && (
          <button
            type="button"
            className={`org-tree-caret${opts.collapsed ? ' collapsed' : ''}`}
            aria-label={opts.collapsed ? '展开下级部门' : '折叠下级部门'}
            aria-expanded={!opts.collapsed}
            onClick={(e) => { e.stopPropagation(); opts.toggle(); }}
          >
            <DownOutlined />
          </button>
        )}
      </div>
      <div className="org-tree-card-meta">
        <span className={`org-pill${d.active ? '' : ' off'}`}>{d.active ? '启用' : '已停用'}</span>
        <span>{d.employeeCount} 人</span>
      </div>
      {isOrgAdmin && (
        <div className="org-tree-card-actions" onClick={(e) => e.stopPropagation()}>
          <Button
            size="small"
            type="link"
            icon={<EditOutlined />}
            disabled={!d.active}
            onClick={() => openDialog({ kind: 'editDepartment', department: d })}
          >
            编辑
          </Button>
          {d.active && (
            <Button
              size="small"
              type="link"
              icon={<PlusOutlined />}
              onClick={() => openDialog({ kind: 'createDepartment', parentId: d.id })}
            >
              新增子部门
            </Button>
          )}
          {d.active && (
            <Popconfirm
              title={`停用部门 ${d.name}？`}
              description="部门下仍有在职员工或启用子部门时无法停用。"
              onConfirm={() => void deactivateDepartment(d)}
            >
              <Button size="small" type="link" danger icon={<StopOutlined />}>停用</Button>
            </Popconfirm>
          )}
        </div>
      )}
    </div>
  );

  const renderGroupCard = (
    g: ProjectGroupResponse,
    opts: { hasChildren: boolean; collapsed: boolean; toggle: () => void },
  ) => (
    <div
      className={`org-tree-card org-tree-card-group${selectedGroupId === g.id ? ' active' : ''}`}
      role="button"
      tabIndex={0}
      onClick={() => openGroupDrawer(g)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openGroupDrawer(g);
        }
      }}
    >
      <div className="org-tree-card-top">
        <span className={`org-tree-icon${opts.hasChildren ? ' org-tree-icon-group' : ` ${leafTone(g.id)}`}`}>{pickNodeIcon(GROUP_ICONS, g.id)}</span>
        <div className="org-tree-card-title">
          <b>{g.name}</b>
          <span>{g.memberCount} 名成员</span>
        </div>
        {opts.hasChildren && (
          <button
            type="button"
            className={`org-tree-caret${opts.collapsed ? ' collapsed' : ''}`}
            aria-label={opts.collapsed ? '展开下级项目组' : '折叠下级项目组'}
            aria-expanded={!opts.collapsed}
            onClick={(e) => { e.stopPropagation(); opts.toggle(); }}
          >
            <DownOutlined />
          </button>
        )}
      </div>
      {canManageGroups && (
        <div className="org-tree-card-actions">
          <Button
            size="small"
            type="link"
            icon={<EditOutlined />}
            onClick={(e) => { e.stopPropagation(); openDialog({ kind: 'editProjectGroup', group: g }); }}
          >
            编辑
          </Button>
          <Button
            size="small"
            type="link"
            icon={<PlusOutlined />}
            onClick={(e) => { e.stopPropagation(); openDialog({ kind: 'createProjectGroup', parentId: g.id }); }}
          >
            新增子组
          </Button>
        </div>
      )}
    </div>
  );

  const departmentTab = (
    <>
      <div className="toolbar">
        <div className="muted" style={{ fontSize: 12.5 }}>
          部门机构（拓扑树形结构，仅组织管理员可维护）；部门下仍有在职员工或启用子部门时不可停用。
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
      {deptTreeData.length === 0 ? (
        <div className="muted" style={{ padding: '16px 0' }}>暂无部门</div>
      ) : (
        <OrgTreeDiagram
          tone="dept"
          icon={<ApartmentOutlined />}
          title="部门机构"
          subtitle={`共 ${departments.length} 个部门`}
          active={activeTab === 'departments'}
        >
          <OrgTreeView
            nodes={deptTreeData}
            getId={(d) => d.id}
            collapsedIds={deptCollapsed}
            onToggle={toggleDept}
            renderNode={renderDeptCard}
          />
        </OrgTreeDiagram>
      )}
    </>
  );

  const projectGroupTab = (
    <>
      <div className="toolbar">
        <div className="muted" style={{ fontSize: 12.5 }}>
          项目组（拓扑树形结构）；可将员工加入项目组，新建项目时可选择归属项目组。
        </div>
        <div className="spacer" />
        <Button icon={<ReloadOutlined />} onClick={() => void loadProjectGroups()} />
        {canManageGroups && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openDialog({ kind: 'createProjectGroup' })}>
            新建项目组
          </Button>
        )}
      </div>
      {groupsError && <Alert type="error" showIcon title="加载项目组失败" description={groupsError} style={{ marginBottom: 12 }} />}
      {groupTreeData.length === 0 ? (
        <div className="org-tree-panel org-tree-canvas">
          <div className="muted" style={{ padding: '16px 0' }}>暂无项目组，点击右上角新建</div>
        </div>
      ) : (
        <OrgTreeDiagram
          tone="group"
          icon={<TeamOutlined />}
          title="项目组"
          subtitle={`共 ${projectGroups.length} 个项目组`}
          active={activeTab === 'projectGroups'}
        >
          <OrgTreeView
            nodes={groupTreeData}
            getId={(g) => g.id}
            collapsedIds={groupCollapsed}
            onToggle={toggleGroup}
            renderNode={renderGroupCard}
          />
        </OrgTreeDiagram>
      )}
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
              : dialog.kind === 'editDepartment'
                ? `编辑部门 · ${dialog.department.name}`
                : dialog.kind === 'createProjectGroup'
                  ? '新建项目组'
                  : `编辑项目组 · ${dialog.group.name}`;

  return (
    <div className="glass-table-card">
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'employees', label: '员工目录', children: employeeTab },
          { key: 'departments', label: '部门机构', children: departmentTab },
          { key: 'projectGroups', label: '项目组', children: projectGroupTab },
          ...(isOrgAdmin || isPlatformAdmin
            ? [{ key: 'permissions', label: '权限配置', children: <PermissionConfigPanel /> }]
            : []),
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
          {dialog?.kind === 'createProjectGroup' && (
            <>
              <Form.Item name="name" label="项目组名称" rules={[{ required: true, message: '请输入项目组名称' }]}>
                <Input maxLength={100} />
              </Form.Item>
              <Form.Item name="parentId" label="上级项目组">
                <Select
                  allowClear
                  placeholder="不选则为根项目组"
                  options={projectGroups.map((g) => ({ value: g.id, label: g.name }))}
                />
              </Form.Item>
            </>
          )}

          {dialog?.kind === 'editProjectGroup' && (
            <>
              <Form.Item name="name" label="项目组名称" rules={[{ required: true, message: '请输入项目组名称' }]}>
                <Input maxLength={100} />
              </Form.Item>
              <Form.Item name="parentId" label="上级项目组">
                <Select
                  allowClear
                  placeholder="不选则为根项目组"
                  options={projectGroups
                    .filter((g) => g.id !== dialog.group.id)
                    .map((g) => ({ value: g.id, label: g.name }))}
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

      <Drawer
        open={groupMemberDrawerOpen}
        onClose={() => {
          setGroupMemberDrawerOpen(false);
          setSelectedGroupId(null);
        }}
        size={520}
        title={selectedGroup ? `项目组 · ${selectedGroup.name}` : '项目组'}
        destroyOnHidden
      >
        {selectedGroup && (
          <>
            <Descriptions column={2} size="small" bordered style={{ marginBottom: 14 }}>
              <Descriptions.Item label="项目组名称">{selectedGroup.name}</Descriptions.Item>
              <Descriptions.Item label="成员数量">{selectedGroup.memberCount} 人</Descriptions.Item>
              <Descriptions.Item label="上级项目组" span={2}>
                {selectedGroup.parentId ? projectGroups.find((g) => g.id === selectedGroup.parentId)?.name ?? `#${selectedGroup.parentId}` : '—（根项目组）'}
              </Descriptions.Item>
            </Descriptions>
            <div className="detail-section-title" style={{ marginTop: 0 }}>当前成员</div>
            {selectedGroup.members.length === 0 ? (
              <div className="muted" style={{ fontSize: 12.5, padding: '4px 0 10px' }}>暂无成员</div>
            ) : (
              <div className="org-group-members" style={{ marginBottom: 16 }}>
                {selectedGroup.members.map((m) => (
                  <div key={m.employeeId} className="org-group-member">
                    <span className="org-group-avatar">{m.name.slice(0, 1)}</span>
                    <div className="org-group-member-info">
                      <b>{m.name}</b>
                      <span className="muted">{m.employeeNo}{m.title ? ` · ${m.title}` : ''}</span>
                    </div>
                    {canManageGroups && (
                      <Button size="small" type="link" danger icon={<DeleteOutlined />} onClick={() => void removeGroupMember(m.employeeId)}>
                        移除
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="detail-section-title">添加人员</div>
            <div className="org-group-add org-group-search">
              <Input
                allowClear
                prefix={<SearchOutlined />}
                placeholder="搜索姓名 / 员工号 / 邮箱"
                value={groupSearchInput}
                onChange={(e) => setGroupSearchInput(e.target.value)}
                onPressEnter={() => {
                  const kw = groupSearchInput.trim();
                  setGroupSearchKeyword(kw);
                  void loadGroupSearchResults(kw, groupSearchDeptId);
                }}
              />
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="按部门搜索"
                style={{ width: 170, flex: 'none' }}
                value={groupSearchDeptId}
                onChange={(value?: number) => {
                  setGroupSearchDeptId(value);
                  void loadGroupSearchResults(groupSearchInput.trim(), value);
                }}
                options={departments.map((d) => ({ value: d.id, label: d.name }))}
              />
              <Button
                type="primary"
                icon={<SearchOutlined />}
                onClick={() => {
                  const kw = groupSearchInput.trim();
                  setGroupSearchKeyword(kw);
                  void loadGroupSearchResults(kw, groupSearchDeptId);
                }}
              >
                搜索
              </Button>
            </div>
            {groupHasSearched ? (
              <Table<EmployeeResponse>
                rowKey="id"
                size="small"
                loading={groupSearchLoading}
                dataSource={groupSearchResults}
                pagination={false}
                locale={{ emptyText: '未找到匹配的在职员工' }}
                columns={[
                  { title: '员工号', dataIndex: 'employeeNo', width: 96, render: (v: string) => <span className="mono">{v}</span> },
                  { title: '姓名', dataIndex: 'name', width: 86 },
                  { title: '岗位', dataIndex: 'title', render: (v: string | null) => v ?? '—' },
                  {
                    title: '操作',
                    width: 82,
                    render: (_: unknown, record) => {
                      const inGroup = selectedGroup.members.some((m) => m.employeeId === record.id);
                      return inGroup ? (
                        <Tag color="green">已加入</Tag>
                      ) : (
                        <Button
                          size="small"
                          type="link"
                          icon={<UserAddOutlined />}
                          loading={addingEmployeeId === record.id}
                          onClick={() => void addGroupMember(record.id)}
                        >
                          添加
                        </Button>
                      );
                    },
                  },
                ]}
              />
            ) : (
              <div className="muted" style={{ fontSize: 12.5, padding: '6px 0' }}>
                请输入姓名 / 员工号 / 邮箱，或选择部门后点击「搜索」；也可直接选择部门查看该部门全部人员
              </div>
            )}
          </>
        )}
      </Drawer>
      <Drawer
        open={departmentDrawer !== null}
        onClose={() => setDepartmentDrawer(null)}
        size={560}
        title={departmentDrawer ? `部门人员 · ${departmentDrawer.name}` : '部门人员'}
        destroyOnHidden
      >
        {departmentDrawer && (
          <>
            <Descriptions column={2} size="small" bordered style={{ marginBottom: 14 }}>
              <Descriptions.Item label="部门编码">{departmentDrawer.code}</Descriptions.Item>
              <Descriptions.Item label="状态">{departmentDrawer.active ? '启用' : '已停用'}</Descriptions.Item>
              <Descriptions.Item label="上级部门">
                {departmentDrawer.parentId ? deptName.get(departmentDrawer.parentId) ?? `#${departmentDrawer.parentId}` : '—（根）'}
              </Descriptions.Item>
              <Descriptions.Item label="人员数量">{deptEmployeesTotal} 人</Descriptions.Item>
            </Descriptions>
            <div className="toolbar" style={{ marginBottom: 10 }}>
              <span className="muted">该部门下的员工（含已停用）</span>
              <div className="spacer" />
              <Button
                size="small"
                icon={<TeamOutlined />}
                onClick={() => {
                  setActiveTab('employees');
                  setDeptFilter(departmentDrawer.id);
                  setEmpPage(0);
                  setDepartmentDrawer(null);
                }}
              >
                在员工目录中查看
              </Button>
            </div>
            <Table<EmployeeResponse>
              rowKey="id"
              size="small"
              loading={deptEmployeesLoading}
              dataSource={deptEmployees}
              pagination={false}
              locale={{ emptyText: '该部门暂无员工' }}
              columns={[
                { title: '员工号', dataIndex: 'employeeNo', width: 96, render: (v: string) => <span className="mono">{v}</span> },
                { title: '姓名', dataIndex: 'name', width: 92 },
                { title: '岗位', dataIndex: 'title', render: (v: string | null) => v ?? '—' },
                {
                  title: '状态',
                  dataIndex: 'status',
                  width: 74,
                  render: (s: string) => (s === 'ACTIVE' ? <Tag color="green">在职</Tag> : <Tag>已停用</Tag>),
                },
              ]}
            />
          </>
        )}
      </Drawer>
    </div>
  );
}