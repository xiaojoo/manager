import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AppstoreOutlined,
  ApartmentOutlined,
  BarChartOutlined,
  BellOutlined,
  CheckOutlined,
  CloseOutlined,
  CloudUploadOutlined,
  CodeOutlined,
  DatabaseOutlined,
  DownOutlined,
  ExperimentOutlined,
    FullscreenOutlined,
  FieldTimeOutlined,
  FileTextOutlined,
  InboxOutlined,
  LeftOutlined,
  LineChartOutlined,
  MessageOutlined,
  MoonOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ProjectOutlined,
  ReloadOutlined,
  RightOutlined,
  RollbackOutlined,
  SafetyCertificateOutlined,
  ScheduleOutlined,
  SearchOutlined,
  StopOutlined,
  SunOutlined,
  TeamOutlined,
  UserOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { authApi, evaluationApi, identityApi, notificationApi, permissionApi, projectApi, requirementApi, topologyApi } from '../api/endpoints';
import { describeError } from '../api/http';
import type {
  EmployeeResponse,
  EmployeeWorkflowTopologyResponse,
  EvaluationBundleResponse,
  NotificationResponse,
  PermissionConfigResponse,
  ProjectResponse,
  ProjectRole,
  RequirementSummaryResponse,
  WorkflowTaskNode,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useTheme } from '../theme/ThemeContext';
import { formatDateTime, PLATFORM_ROLE_META } from '../ui/meta';
import WorkflowNodeDrawer from './WorkflowNodeDrawer';
import {
  STAGE_HEIGHT,
  STAGE_WIDTH,
  buildDrillCanvas,
  buildHrCanvas,
  buildMilestones,
  buildSharedTaskCanvas,
  buildTaskCanvas,
  SHARED_STAGE_WIDTH,
  sharedCanvasHeightFor,
  sharedLaneCenterY,
  statusLabel,
  taskActivityDates,
} from './workflowCanvas';
import type { CanvasModel, CardSpec, DrillState, MilestoneTick, NodeTarget } from './workflowCanvas';
import '../styles/topology.css';

/* 身份拓扑横向树布局常量 */
const IDT_TASK_W = 150;
const IDT_TASK_H = 96;
const IDT_PERM_W = 132;
const IDT_PERM_H = 80;
const IDT_HUB_W = 220;
const IDT_HUB_H = 50;
const IDT_LEAF_GAP = 12;
const IDT_COL_GAP = 40;
const IDT_ROOT_BOTTOM = 74;
const IDT_HUB_TOP = 160;
const IDT_LEAF_TOP = 282;
const IDT_MIN_W = 900;
const IDT_BOTTOM_PAD = 30;
const IDT_MAX_LEAF_H = 160;
/* 申请任务：项目父级层（项目名称 / 项目团队） */
const IDT_PROJECT_TOP = 282;
const IDT_PROJECT_H = 56;
const IDT_PROJECT_MIN_W = 190;
const IDT_PROJECT_MAX_W = 300;
const IDT_PROJECT_GROUP_GAP = 26;
const IDT_TASK_TOP = IDT_PROJECT_TOP + IDT_PROJECT_H + 34;

/** 身份拓扑树状连线：竖向 S 曲线，两端竖直切线，与主画布曲线风格一致 */
function idtCurve(x1: number, y1: number, x2: number, y2: number): string {
  const my = (y1 + y2) / 2;
  return `M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}`;
}

const ROLE_PERMISSIONS: Record<string, string[]> = {
  PLATFORM_ADMIN: [
    '维护员工平台角色',
    '查看全部项目与需求（只读）',
    '查看任意员工工作流拓扑',
    '查询全站审计日志',
    '运维 Outbox 事件与人工重试',
    '查看组织目录与部门结构',
  ],
  ORG_ADMIN: [
    '新建 / 编辑 / 停用 / 启用人员',
    '维护部门机构与层级',
    '新建并发布项目、授权项目管理员',
    '维护项目组及成员',
    '维护员工外部账号映射',
    '查看全部项目与需求',
    '查看审计日志',
  ],
};

interface JobPermission {
  label: string;
  allowed: boolean;
}

/** 按岗位展示的权限拓扑：明确标出是否具备上传代码等关键功能权限 */
const JOB_PERMISSIONS: Record<string, JobPermission[]> = {
  产品经理: [
    { label: '提报需求', allowed: true },
    { label: '需求验收与反馈', allowed: true },
    { label: '查看所属项目组项目与需求', allowed: true },
    { label: '发表评论与上传交付材料', allowed: true },
    { label: '上传代码', allowed: false },
    { label: '提交验收结论', allowed: false },
  ],
  高级项目经理: [
    { label: '需求分诊与分派', allowed: true },
    { label: '新建并发布项目', allowed: true },
    { label: '维护项目成员与项目组', allowed: true },
    { label: '查看项目与需求', allowed: true },
    { label: '查看代码变更', allowed: true },
    { label: '上传代码', allowed: false },
  ],
  前端工程师: [
    { label: '领取并执行需求', allowed: true },
    { label: '上传代码', allowed: true },
    { label: '提交交付材料与验收', allowed: true },
    { label: '登记工时', allowed: true },
    { label: '发表评论', allowed: true },
    { label: '验收需求', allowed: false },
  ],
  后端工程师: [
    { label: '领取并执行需求', allowed: true },
    { label: '上传代码', allowed: true },
    { label: '提交交付材料与验收', allowed: true },
    { label: '登记工时', allowed: true },
    { label: '发表评论', allowed: true },
    { label: '验收需求', allowed: false },
  ],
  测试工程师: [
    { label: '查看代码变更', allowed: true },
    { label: '验收需求并提交结论', allowed: true },
    { label: '登记工时', allowed: true },
    { label: '发表评论', allowed: true },
    { label: '上传代码', allowed: false },
    { label: '领取开发需求', allowed: false },
  ],
  视觉设计师: [
    { label: '提报需求', allowed: true },
    { label: '上传设计稿等交付材料', allowed: true },
    { label: '发表评论', allowed: true },
    { label: '查看所属项目组项目', allowed: true },
    { label: '上传代码', allowed: false },
    { label: '提交验收结论', allowed: false },
  ],
  数据运营专员: [
    { label: '提报需求', allowed: true },
    { label: '查看所属项目组数据与需求', allowed: true },
    { label: '上传交付材料', allowed: true },
    { label: '发表评论', allowed: true },
    { label: '上传代码', allowed: false },
    { label: '提交验收结论', allowed: false },
  ],
  平台管理员: [
    { label: '维护员工平台角色', allowed: true },
    { label: '查看全部项目与需求', allowed: true },
    { label: '查看任意员工工作流拓扑', allowed: true },
    { label: '查询全站审计日志', allowed: true },
    { label: '上传代码', allowed: false },
  ],
  组织管理员: [
    { label: '维护人员与部门机构', allowed: true },
    { label: '新建并发布项目', allowed: true },
    { label: '维护项目组及成员', allowed: true },
    { label: '查看全部项目与需求', allowed: true },
    { label: '上传代码', allowed: false },
  ],
};

const DEFAULT_JOB_PERMISSIONS: JobPermission[] = [
  { label: '查看所属项目组项目与需求', allowed: true },
  { label: '提报需求', allowed: true },
  { label: '发表评论', allowed: true },
  { label: '上传交付材料', allowed: true },
  { label: '上传代码', allowed: false },
  { label: '提交验收结论', allowed: false },
];

const jobPermissionsOf = (title?: string | null): JobPermission[] =>
  (title && JOB_PERMISSIONS[title]) || DEFAULT_JOB_PERMISSIONS;

/** 身份拓扑卡片左侧图标：任务卡按状态区分图标与配色 */
function taskIconOf(status: string): { icon: ReactNode; tone: string } {
  switch (status) {
    case 'SUBMITTED':
      return { icon: <CheckOutlined />, tone: 'green' };
    case 'TRIAGE':
      return { icon: <ScheduleOutlined />, tone: 'amber' };
    case 'OPEN':
      return { icon: <FileTextOutlined />, tone: 'blue' };
    case 'IN_PROGRESS':
      return { icon: <PlayCircleOutlined />, tone: 'blue' };
    case 'IN_REVIEW':
      return { icon: <ExperimentOutlined />, tone: 'teal' };
    case 'REWORK':
      return { icon: <RollbackOutlined />, tone: 'pink' };
    case 'DONE':
      return { icon: <CheckOutlined />, tone: 'green' };
    case 'REJECTED':
      return { icon: <CloseOutlined />, tone: 'gray' };
    case 'ON_HOLD':
      return { icon: <PauseCircleOutlined />, tone: 'gray' };
    case 'CANCELLED':
      return { icon: <StopOutlined />, tone: 'gray' };
    case 'DRAFT':
      return { icon: <FileTextOutlined />, tone: 'gray' };
    default:
      return { icon: <FileTextOutlined />, tone: 'blue' };
  }
}

/** 身份拓扑卡片左侧图标：权限卡按权限语义区分图标，未开通统一置灰 */
function permIconOf(label: string, allowed: boolean): { icon: ReactNode; tone: string } {
  const gray = !allowed;
  if (label.includes('代码')) return { icon: <CodeOutlined />, tone: gray ? 'gray' : 'slate' };
  if (label.includes('验收')) return { icon: <SafetyCertificateOutlined />, tone: gray ? 'gray' : 'indigo' };
  if (label.includes('评论')) return { icon: <MessageOutlined />, tone: gray ? 'gray' : 'sky' };
  if (label.includes('上传') || label.includes('设计稿') || label.includes('交付材料')) {
    return { icon: <CloudUploadOutlined />, tone: gray ? 'gray' : 'blue' };
  }
  if (label.includes('提报需求')) return { icon: <BarChartOutlined />, tone: gray ? 'gray' : 'green' };
  if (label.includes('项目组') || label.includes('所属') || label.includes('目录') || label.includes('部门')) {
    return { icon: <TeamOutlined />, tone: gray ? 'gray' : 'purple' };
  }
  if (label.includes('工时')) return { icon: <FieldTimeOutlined />, tone: gray ? 'gray' : 'teal' };
  if (label.includes('分诊') || label.includes('分派') || label.includes('领取') || label.includes('执行')) {
    return { icon: <UserSwitchOutlined />, tone: gray ? 'gray' : 'blue' };
  }
  if (label.includes('角色') || label.includes('权限') || label.includes('审计') || label.includes('拓扑') || label.includes('运维')) {
    return { icon: <SafetyCertificateOutlined />, tone: gray ? 'gray' : 'green' };
  }
  if (label.includes('项目') || label.includes('发布') || label.includes('新建') || label.includes('维护')) {
    return { icon: <ProjectOutlined />, tone: gray ? 'gray' : 'indigo' };
  }
  return { icon: <FileTextOutlined />, tone: gray ? 'gray' : 'blue' };
}

function IdtIcon({ visual }: { visual: { icon: ReactNode; tone: string } }) {
  return <span className={`idt-node-icon ${visual.tone}`}>{visual.icon}</span>;
}

const ZONES = [
  { key: 'all', label: '全部' },
  { key: 'origin', label: '发起' },
  { key: 'execute', label: '执行' },
  { key: 'delivery', label: '验收' },
  { key: 'flow', label: '流程' },
] as const;
type ZoneKey = (typeof ZONES)[number]['key'];

interface ToastItem {
  id: number;
  text: string;
}

/** 画布中的一条任务拓扑：多选时每个已选任务各占一条并列泳道 */
interface CanvasLane {
  key: string;
  taskId: number | null;
  label: string;
  status?: string;
  left: number;
  model: CanvasModel;
}

interface DayTick {
  key: string;
  date: string;
  display: string;
  today: boolean;
  milestones: MilestoneTick[];
  dotColor: string;
}

/** 时间轴展示最近 14 天（含今天），点击或拖动选择日期区间作为真实筛选条件 */
const TICK_DAYS = 14;
/** 下钻时画布整体下移的像素，避免被顶部面包屑遮挡 */
const DRILL_SHIFT = 26;
/** 交付概览每页展示的任务条数（分页后不再限制任务总数） */
const DOCK_PAGE_SIZE = 5;
const stageShiftOf = (hasDrill: boolean) => (hasDrill ? DRILL_SHIFT : 0);
const stageDimsFor = (taskCount: number, multiSelected: boolean) => ({
  width: multiSelected && taskCount > 1 ? SHARED_STAGE_WIDTH : STAGE_WIDTH,
  height: multiSelected && taskCount > 1 ? sharedCanvasHeightFor(taskCount) : STAGE_HEIGHT,
});

type PriorityKey = 'urgent' | 'high' | 'normal';
const PRIORITIES: PriorityKey[] = ['urgent', 'high', 'normal'];
const PRIORITY_META: Record<PriorityKey, { label: string; color: string; cls: string }> = {
  urgent: { label: '紧急', color: '#ec5a8a', cls: 'h' },
  high: { label: '高优', color: '#f5a13d', cls: 'm' },
  normal: { label: '常规', color: '#2f7fe0', cls: 'l' },
};

const TASK_PRIORITY_RANK: Record<string, number> = { URGENT: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
const TASK_STATUS_RANK: Record<string, number> = {
  IN_PROGRESS: 5, REWORK: 4, IN_REVIEW: 3, OPEN: 2, SUBMITTED: 2, TRIAGE: 2, ON_HOLD: 1,
  DONE: 0, REJECTED: 0, CANCELLED: 0,
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const pillClass = (status: string) => {
  if (status === 'DONE') return 'ok';
  if (['IN_PROGRESS', 'IN_REVIEW', 'REWORK', 'ON_HOLD'].includes(status)) return 'sync';
  if (['OPEN', 'SUBMITTED', 'TRIAGE'].includes(status)) return 'ro';
  return 'gray';
};

const DRILL_TITLE: Record<DrillState['kind'], string> = {
  'code-list': '代码变更拓扑',
  commit: '提交文件拓扑',
  test: '测试验收拓扑',
  release: '发布拓扑',
  hr: 'HR 流程拓扑',
};

export default function EmployeeWorkflowTopologyPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { me, logout, loginEmployeeNo } = useAuth();
  const notifyUser = loginEmployeeNo ?? me?.employeeNo;
  const currentUser = me!;
  const isAdmin = currentUser.platformRoles.some((role) => role === 'PLATFORM_ADMIN' || role === 'ORG_ADMIN');

  const initialEmployeeId = (() => {
    const raw = Number(searchParams.get('employeeId'));
    if (!raw) return null;
    return isAdmin ? raw : currentUser.employeeId;
  })();

  /* ------------------------------- 页面核心状态 ------------------------------- */
  const [targetEmployeeId, setTargetEmployeeId] = useState<number | null>(initialEmployeeId);
  const [workflow, setWorkflow] = useState<EmployeeWorkflowTopologyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [syncAt, setSyncAt] = useState<string>('');
  const [taskId, setTaskId] = useState<number | null>(null);
  const [selectedTaskIds, setSelectedTaskIds] = useState<number[]>([]);
  const [dockPage, setDockPage] = useState(0);
  const [showPermissionTopology, setShowPermissionTopology] = useState(false);
  const [bundle, setBundle] = useState<EvaluationBundleResponse | null>(null);
  const [bundleMap, setBundleMap] = useState<Record<number, EvaluationBundleResponse | null>>({});
  const [detailTaskId, setDetailTaskId] = useState<number | null>(null);
  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [reqs, setReqs] = useState<RequirementSummaryResponse[]>([]);
  const [chartLoading, setChartLoading] = useState(true);
  const [unread, setUnread] = useState(0);
  const [drill, setDrill] = useState<DrillState | null>(null);
  const [detail, setDetail] = useState<NodeTarget | null>(null);
  const [activeCard, setActiveCard] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState<{ start: string; end: string } | null>(null);
  const [dragRange, setDragRange] = useState<{ a: number; b: number } | null>(null);

  /* ------------------------------- 画布交互状态 ------------------------------- */
  const [query, setQuery] = useState('');
  const [zoneFilter, setZoneFilter] = useState<ZoneKey>('all');
  const [paused, setPaused] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [zoom, setZoom] = useState(0.86);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState(false);
  const [idtOffset, setIdtOffset] = useState({ x: 0, y: 0 });
  const [idtZoom, setIdtZoom] = useState(1);
  const [idtPanning, setIdtPanning] = useState(false);
  const [canvasSize, setCanvasSize] = useState({ w: 1280, h: 500 });
  const [band, setBand] = useState<{ left: number; width: number; days: number } | null>(null);
  const [barTip, setBarTip] = useState<{ index: number; key: PriorityKey } | null>(null);
  const [tipPos, setTipPos] = useState<{ lineX: number; left: number; top: number; side: 'right' | 'left' } | null>(null);

  /* ------------------------------- 浮层与提示 ------------------------------- */
  const [empOpen, setEmpOpen] = useState(false);
  const [empQuery, setEmpQuery] = useState('');
  const [empList, setEmpList] = useState<EmployeeResponse[]>([]);
  const [empLoaded, setEmpLoaded] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifItems, setNotifItems] = useState<NotificationResponse[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileDetail, setProfileDetail] = useState<EmployeeResponse | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [identityApps, setIdentityApps] = useState<RequirementSummaryResponse[]>([]);
  const [identityApprovals, setIdentityApprovals] = useState<RequirementSummaryResponse[]>([]);
  const [identityTasksLoading, setIdentityTasksLoading] = useState(false);
  const [identityTasksReady, setIdentityTasksReady] = useState(false);
  const [permConfig, setPermConfig] = useState<PermissionConfigResponse | null>(null);

  const multiSelected = selectedTaskIds.length > 1;
  const stageShift = stageShiftOf(!!drill);

  const toastSeq = useRef(0);
  const toast = useCallback((text: string) => {
    const id = ++toastSeq.current;
    setToasts((list) => [...list.slice(-2), { id, text }]);
    window.setTimeout(() => setToasts((list) => list.filter((item) => item.id !== id)), 3400);
  }, []);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const fittedRef = useRef(false);
  const taskIdRef = useRef<number | null>(null);
  const lastLoadedEmployeeRef = useRef<number | null>(null);
  const pendingTaskRef = useRef<number | null>(null);
  const mountRequirementRef = useRef<number | null>(
    searchParams.get('requirementId') ? Number(searchParams.get('requirementId')) : null,
  );
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const idtDragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const ticksRef = useRef<HTMLDivElement | null>(null);
  const tickDragRef = useRef<{ start: number; cur: number } | null>(null);
  const empSearchRef = useRef<HTMLInputElement | null>(null);
  const plotRef = useRef<HTMLDivElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);

  // 打开员工切换浮层时聚焦搜索框，不自动滚动列表，避免选中项位置引起内容跳动
  useEffect(() => {
    if (!empOpen) return undefined;
    const frame = window.requestAnimationFrame(() => empSearchRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [empOpen]);

  useEffect(() => {
    taskIdRef.current = taskId;
  }, [taskId]);

  /* ------------------------------- 解析默认员工 ------------------------------- */
  useEffect(() => {
    if (targetEmployeeId != null) return undefined;
    setTargetEmployeeId(currentUser.employeeId);
    return undefined;
  }, [targetEmployeeId, currentUser.employeeId]);

  /* ------------------------------- 拉取工作流 ------------------------------- */
  useEffect(() => {
    if (targetEmployeeId == null) return undefined;
    let alive = true;
    setLoading(true);
    const firstForEmployee = lastLoadedEmployeeRef.current !== targetEmployeeId;
    // 员工选择器显式指定：0 表示不带任务过滤，正数表示切换后定位到该任务；null 表示未指定
    const pickedTask = pendingTaskRef.current;
    pendingTaskRef.current = null;
    const urlRequirementId = mountRequirementRef.current;
    const wanted = pickedTask !== null
      ? (pickedTask > 0 ? pickedTask : null)
      : firstForEmployee
        ? urlRequirementId
        : taskIdRef.current ?? urlRequirementId;
    lastLoadedEmployeeRef.current = targetEmployeeId;

    topologyApi
      .employeeWorkflow(targetEmployeeId)
      .then((data) => {
        if (!alive) return;
        mountRequirementRef.current = null;
        setWorkflow(data);
        setSyncAt(data.generatedAt || new Date().toISOString());
        if (firstForEmployee) {
          setShowPermissionTopology(false);
          setDockPage(0);
        }
        const sorted = [...data.tasks].sort((a, b) => {
          const pa = TASK_PRIORITY_RANK[a.priority] ?? 0;
          const pb = TASK_PRIORITY_RANK[b.priority] ?? 0;
          if (pa !== pb) return pb - pa;
          const sa = TASK_STATUS_RANK[a.status] ?? 0;
          const sb = TASK_STATUS_RANK[b.status] ?? 0;
          if (sa !== sb) return sb - sa;
          return b.id - a.id;
        });
        const current = taskIdRef.current;
        let nextTaskId: number | null = null;
        if (wanted && data.tasks.some((item) => item.id === wanted)) nextTaskId = wanted;
        else if (!firstForEmployee && current && data.tasks.some((item) => item.id === current)) nextTaskId = current;
        else nextTaskId = sorted[0]?.id ?? null;
        setTaskId(nextTaskId);
        if (firstForEmployee || pickedTask !== null) {
          const idx = nextTaskId != null ? sorted.findIndex((item) => item.id === nextTaskId) : -1;
          setDockPage(idx >= 0 ? Math.floor(idx / DOCK_PAGE_SIZE) : 0);
        }
        setSelectedTaskIds((prev) => {
          // 选择器显式定位到某个任务：只展示该任务
          if (pickedTask !== null && pickedTask > 0) {
            return nextTaskId != null ? [nextTaskId] : [];
          }
          // 默认进入或切换员工：全选该员工的任务，直接展示所有节点的总览图
          if (firstForEmployee || pickedTask === 0 || prev.length === 0) {
            return sorted.map((item) => item.id);
          }
          const valid = prev.filter((id) => data.tasks.some((item) => item.id === id));
          if (nextTaskId != null && !valid.includes(nextTaskId)) valid.push(nextTaskId);
          return valid;
        });
      })
      .catch((error) => {
        if (!alive) return;
        setWorkflow(null);
        toast(`加载员工工作流失败：${describeError(error)}`);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetEmployeeId, refreshTick]);

  /* ------------------------------- 其他真实数据 ------------------------------- */
  useEffect(() => {
    let alive = true;
    projectApi.list().then((list) => alive && setProjects(list)).catch(() => undefined);
    return () => { alive = false; };
  }, [refreshTick]);

  useEffect(() => {
    let alive = true;
    permissionApi
      .config()
      .then((cfg) => { if (alive) setPermConfig(cfg); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [refreshTick]);

  useEffect(() => {
    let alive = true;
    setChartLoading(true);
    requirementApi
      .search({ size: 100 })
      .then((page) => { if (alive) setReqs(page.items); })
      .catch(() => { if (alive) setReqs([]); })
      .finally(() => { if (alive) setChartLoading(false); });
    return () => { alive = false; };
  }, [refreshTick]);

  // 图表数据刷新或时间筛选变化后，收起已点开的色块气泡
  useEffect(() => {
    setBarTip(null);
  }, [reqs, timeRange]);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      notificationApi.unreadCount(notifyUser)
        .then((res) => { if (alive) setUnread(res.count ?? 0); })
        .catch(() => undefined);
    };
    refresh();
    const timer = window.setInterval(refresh, 20000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [refreshTick]);

  const loadNotifications = async () => {
    setNotifLoading(true);
    try {
      const page = await notificationApi.list({ page: 0, size: 8 }, notifyUser);
      setNotifItems(page.items);
    } catch (error) {
      toast(`加载系统通知失败：${describeError(error)}`);
    } finally {
      setNotifLoading(false);
    }
  };

  const toggleNotifications = () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next) {
      void loadNotifications();
      notificationApi.unreadCount().then((res) => setUnread(res.count ?? 0)).catch(() => undefined);
    }
  };

  const handleNotificationClick = async (item: NotificationResponse) => {
    try {
      if (!item.readAt) {
        const updated = await notificationApi.markRead(item.id, notifyUser);
        setNotifItems((prev) => prev.map((entry) => (entry.id === item.id ? updated : entry)));
        const res = await notificationApi.unreadCount();
        setUnread(res.count ?? 0);
      }
      setNotifOpen(false);
      if (item.link) {
        const target = item.link.startsWith('/requirements/')
          ? `/requirements?open=${item.link.split('/').pop()}`
          : item.link;
        navigate(target);
      }
    } catch (error) {
      toast(`操作通知失败：${describeError(error)}`);
    }
  };

  const handleReadAllNotifications = async () => {
    try {
      await notificationApi.markAllRead(notifyUser);
      const now = new Date().toISOString();
      setNotifItems((prev) => prev.map((item) => (item.readAt ? item : { ...item, readAt: now })));
      setUnread(0);
      toast('已将全部通知标为已读');
    } catch (error) {
      toast(`标记通知失败：${describeError(error)}`);
    }
  };

  const toggleProfile = () => {
    const next = !profileOpen;
    setProfileOpen(next);
    if (next) {
      setProfileLoading(true);
      authApi.me(loginEmployeeNo ?? currentUser.employeeNo)
        .then((profile) => identityApi.employee(profile.employeeId))
        .then((data) => setProfileDetail(data))
        .catch(() => setProfileDetail(null))
        .finally(() => setProfileLoading(false));
    }
  };

  /* ------------------------------- 任务与评估数据 ------------------------------- */
  const tasks = workflow?.tasks ?? [];
  const task: WorkflowTaskNode | null = useMemo(
    () => tasks.find((item) => item.id === taskId) ?? null,
    [tasks, taskId],
  );
  const taskKey = task?.id ?? null;
  const selectedTasks = useMemo(
    () => selectedTaskIds
      .map((id) => tasks.find((item) => item.id === id))
      .filter((item): item is WorkflowTaskNode => !!item),
    [tasks, selectedTaskIds],
  );
  // 单任务时保持原画布；多选时交付执行区改为任务列表，公共信息合并为卡片并用线连接
  const showIdentityView = workflow != null && !drill && (showPermissionTopology || (selectedTaskIds.length <= 1 && !task));
  const showSelectedTabs = selectedTasks.length > 1 && !drill && !showIdentityView;
  // 身份拓扑只展示有真实数据的分支：申请 / 审批没有记录时整条分支不显示
  const showIdentityApps = !identityTasksReady || identityTasksLoading || identityApps.length > 0;
  const showIdentityApprovals = !identityTasksReady || identityTasksLoading || identityApprovals.length > 0;
  // 申请任务按项目分组：项目作为任务上方的父级节点（展示项目名称 / 项目团队）
  const identityAppGroups = useMemo(() => {
    const order: string[] = [];
    const map = new Map<string, {
      key: string;
      projectId: number | null;
      name: string;
      team: string;
      items: RequirementSummaryResponse[];
    }>();
    identityApps.forEach((item) => {
      const key = item.projectId != null ? `proj-${item.projectId}` : `noproj-${item.projectName ?? 'none'}`;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          projectId: item.projectId,
          name: item.projectName ?? '未归属项目',
          team: item.projectGroupName ?? '未归属项目团队',
          items: [],
        };
        map.set(key, group);
        order.push(key);
      }
      group.items.push(item);
    });
    return order.map((key) => map.get(key)!);
  }, [identityApps]);
  // 岗位与权限按「岗位 / 平台角色」分组：父级卡片下每个权限拆成独立卡片
  // 权限点来自后端「权限配置」（岗位 / 平台角色权限点配置），接口未返回时回退到内置默认展示
  const identityPermGroups = useMemo(() => {
    if (!workflow) return [];
    const groups: Array<{
      key: string;
      kind: 'job' | 'role';
      name: string;
      sub: string;
      cards: JobPermission[];
    }> = [];
    const pointNames = new Map((permConfig?.points ?? []).map((p) => [p.code, p.name]));
    const cardsOf = (codes: string[]): JobPermission[] =>
      codes.map((code) => ({ label: pointNames.get(code) ?? code, allowed: true }));
    let jobCards: JobPermission[];
    if (permConfig) {
      const title = workflow.employee.title?.trim();
      const matched = title ? permConfig.jobs.find((job) => job.title === title) : undefined;
      jobCards = cardsOf(matched ? matched.permissionCodes : permConfig.defaultJobPermissionCodes);
    } else {
      jobCards = jobPermissionsOf(workflow.employee.title);
    }
    groups.push({
      key: 'job',
      kind: 'job',
      name: `岗位 · ${workflow.employee.title ?? '普通员工'}`,
      sub: `${jobCards.length} 项岗位权限`,
      cards: jobCards,
    });
    (workflow.employee.platformRoles ?? []).forEach((role) => {
      const roleCards: JobPermission[] = permConfig
        ? cardsOf(permConfig.roles.find((item) => item.role === role)?.permissionCodes ?? [])
        : (ROLE_PERMISSIONS[role] ?? []).map((label) => ({ label, allowed: true }));
      groups.push({
        key: `role-${role}`,
        kind: 'role',
        name: PLATFORM_ROLE_META[role as keyof typeof PLATFORM_ROLE_META]?.label ?? role,
        sub: `${roleCards.length} 项角色权限`,
        cards: roleCards,
      });
    });
    return groups;
  }, [workflow, permConfig]);
  // 身份拓扑横向树：根节点 → 分支 hub →（申请任务：项目父级 → 任务；其他分支：直接叶子卡片）
  const idtLayout = useMemo(() => {
    if (!showIdentityView || !workflow) return null;
    type IdtColKey = 'apps' | 'approvals' | 'perm';
    interface IdtProjectNode {
      key: string;
      name: string;
      team: string;
      count: number;
      x: number;
      w: number;
      taskXs: number[];
      tasks: RequirementSummaryResponse[];
    }
    interface IdtPermGroupNode {
      key: string;
      kind: 'job' | 'role';
      name: string;
      sub: string;
      x: number;
      w: number;
      leafW: number;
      leafXs: number[];
      cards: JobPermission[];
    }
    interface IdtColumnLayout {
      key: IdtColKey;
      colW: number;
      hubX: number;
      hubW: number;
      leafW: number;
      leafXs: number[];
      leafTop: number;
      projects: IdtProjectNode[];
      permGroups: IdtPermGroupNode[];
    }
    const specs: Array<{ key: IdtColKey; minW: number; leafW: number; leafCount: number; leafTotal: number }> = [];
    const addSpec = (key: IdtColKey, count: number, leafW: number) => {
      const leafCount = Math.max(1, count);
      const leafTotal = leafCount * leafW + (leafCount - 1) * IDT_LEAF_GAP;
      specs.push({ key, minW: Math.max(IDT_HUB_W, leafTotal), leafW, leafCount, leafTotal });
    };

    // 申请任务：每个项目组宽度取「项目父级最小宽」与「组内任务横排宽」的较大者
    const appGroupLayouts = identityAppGroups.map((group) => {
      const taskTotal = group.items.length * IDT_TASK_W + (group.items.length - 1) * IDT_LEAF_GAP;
      const groupW = Math.max(IDT_PROJECT_MIN_W, taskTotal);
      const projectW = Math.min(groupW, IDT_PROJECT_MAX_W);
      return { group, groupW, projectW, taskTotal };
    });
    const appsTotal = appGroupLayouts.length > 0
      ? appGroupLayouts.reduce((sum, item) => sum + item.groupW, 0) + IDT_PROJECT_GROUP_GAP * (appGroupLayouts.length - 1)
      : IDT_TASK_W;
    if (showIdentityApps) {
      specs.push({
        key: 'apps',
        minW: Math.max(IDT_HUB_W, appsTotal),
        leafW: IDT_TASK_W,
        leafCount: Math.max(1, identityApps.length),
        leafTotal: appsTotal,
      });
    }
    if (showIdentityApprovals) addSpec('approvals', identityApprovals.length, IDT_TASK_W);
    // 岗位与权限：每个岗位 / 平台角色是父级，其下每个权限一张独立卡片
    const permGroupLayouts = identityPermGroups.map((group) => {
      const cardTotal = group.cards.length * IDT_PERM_W + Math.max(0, group.cards.length - 1) * IDT_LEAF_GAP;
      const groupW = Math.max(IDT_PROJECT_MIN_W, cardTotal);
      const parentW = Math.min(groupW, IDT_PROJECT_MAX_W);
      return { group, groupW, parentW, cardTotal };
    });
    const permTotal = permGroupLayouts.length > 0
      ? permGroupLayouts.reduce((sum, item) => sum + item.groupW, 0) + IDT_PROJECT_GROUP_GAP * (permGroupLayouts.length - 1)
      : IDT_PERM_W;
    specs.push({
      key: 'perm',
      minW: Math.max(IDT_HUB_W, permTotal),
      leafW: IDT_PERM_W,
      leafCount: Math.max(1, permGroupLayouts.reduce((sum, item) => sum + item.group.cards.length, 0)),
      leafTotal: permTotal,
    });

    const total = specs.reduce((sum, spec) => sum + spec.minW, 0) + IDT_COL_GAP * (specs.length - 1);
    const width = Math.max(IDT_MIN_W, total);
    const extra = (width - total) / specs.length;
    let cursor = 0;
    const columns: IdtColumnLayout[] = specs.map((spec) => {
      const colW = spec.minW + extra;
      const hubW = Math.min(colW, IDT_HUB_W);
      const hubX = cursor + (colW - hubW) / 2;
      let column: IdtColumnLayout;
      if (spec.key === 'apps' && appGroupLayouts.length > 0) {
        let gx = cursor + (colW - appsTotal) / 2;
        const projects: IdtProjectNode[] = appGroupLayouts.map(({ group, groupW, projectW, taskTotal }) => {
          const taskStart = gx + (groupW - taskTotal) / 2;
          const taskXs = group.items.map((_, index) => taskStart + index * (IDT_TASK_W + IDT_LEAF_GAP));
          const node: IdtProjectNode = {
            key: group.key,
            name: group.name,
            team: group.team,
            count: group.items.length,
            x: gx + (groupW - projectW) / 2,
            w: projectW,
            taskXs,
            tasks: group.items,
          };
          gx += groupW + IDT_PROJECT_GROUP_GAP;
          return node;
        });
        column = {
          key: spec.key,
          colW,
          hubX,
          hubW,
          leafW: IDT_TASK_W,
          leafXs: [],
          leafTop: IDT_TASK_TOP,
          projects,
          permGroups: [],
        };
      } else if (spec.key === 'perm' && permGroupLayouts.length > 0) {
        let gx = cursor + (colW - permTotal) / 2;
        const permGroups: IdtPermGroupNode[] = permGroupLayouts.map(({ group, groupW, parentW, cardTotal }) => {
          const cardStart = gx + (groupW - cardTotal) / 2;
          const leafXs = group.cards.map((_, index) => cardStart + index * (IDT_PERM_W + IDT_LEAF_GAP));
          const node: IdtPermGroupNode = {
            key: group.key,
            kind: group.kind,
            name: group.name,
            sub: group.sub,
            x: gx + (groupW - parentW) / 2,
            w: parentW,
            leafW: IDT_PERM_W,
            leafXs,
            cards: group.cards,
          };
          gx += groupW + IDT_PROJECT_GROUP_GAP;
          return node;
        });
        column = {
          key: spec.key,
          colW,
          hubX,
          hubW,
          leafW: IDT_PERM_W,
          leafXs: [],
          leafTop: IDT_TASK_TOP,
          projects: [],
          permGroups,
        };
      } else {
        const leafStart = cursor + (colW - spec.leafTotal) / 2;
        const leafXs = Array.from({ length: spec.leafCount }, (_, index) => leafStart + index * (spec.leafW + IDT_LEAF_GAP));
        column = {
          key: spec.key,
          colW,
          hubX,
          hubW,
          leafW: spec.leafW,
          leafXs,
          leafTop: IDT_LEAF_TOP,
          projects: [],
          permGroups: [],
        };
      }
      cursor += colW + IDT_COL_GAP;
      return column;
    });

    const rootX = width / 2;
    const links: Array<{ d: string; main?: boolean }> = [];
    columns.forEach((col) => {
      const hubCx = col.hubX + col.hubW / 2;
      links.push({ d: idtCurve(rootX, IDT_ROOT_BOTTOM, hubCx, IDT_HUB_TOP), main: true });
      if (col.projects.length > 0) {
        // hub → 项目父级 → 组内申请任务
        col.projects.forEach((project) => {
          const projectCx = project.x + project.w / 2;
          links.push({ d: idtCurve(hubCx, IDT_HUB_TOP + IDT_HUB_H, projectCx, IDT_PROJECT_TOP) });
          project.taskXs.forEach((taskX) => {
            links.push({ d: idtCurve(projectCx, IDT_PROJECT_TOP + IDT_PROJECT_H, taskX + IDT_TASK_W / 2, IDT_TASK_TOP) });
          });
        });
      } else if (col.permGroups.length > 0) {
        // hub → 岗位/角色父级 → 每个权限独立卡片
        col.permGroups.forEach((group) => {
          const parentCx = group.x + group.w / 2;
          links.push({ d: idtCurve(hubCx, IDT_HUB_TOP + IDT_HUB_H, parentCx, IDT_PROJECT_TOP) });
          group.leafXs.forEach((leafX) => {
            links.push({ d: idtCurve(parentCx, IDT_PROJECT_TOP + IDT_PROJECT_H, leafX + group.leafW / 2, IDT_TASK_TOP) });
          });
        });
      } else {
        col.leafXs.forEach((leafX) => {
          const leafCx = leafX + col.leafW / 2;
          links.push({ d: idtCurve(hubCx, IDT_HUB_TOP + IDT_HUB_H, leafCx, col.leafTop) });
        });
      }
    });
    const height = Math.max(IDT_LEAF_TOP + IDT_MAX_LEAF_H, IDT_TASK_TOP + IDT_TASK_H) + IDT_BOTTOM_PAD;
    return { width, height, columns, links };
  }, [showIdentityView, workflow, showIdentityApps, showIdentityApprovals, identityApps, identityApprovals, identityAppGroups, identityPermGroups]);

  // 身份拓扑按画布尺寸自适应缩放（不允许缩小到看不清，也不放大超过 100%）
  useEffect(() => {
    if (!showIdentityView || !idtLayout || !canvasSize.w || !canvasSize.h) return;
    const fit = Math.max(
      0.32,
      Math.min(1, Math.min((canvasSize.w - 80) / idtLayout.width, (canvasSize.h - 110) / idtLayout.height)),
    );
    setIdtZoom(Number(fit.toFixed(3)));
    setIdtOffset({ x: 0, y: 0 });
  }, [showIdentityView, idtLayout, canvasSize.w, canvasSize.h]);
  /* ------------------------------- 拓扑画布模型 ------------------------------- */
  const lanes: CanvasLane[] = useMemo(() => {
    if (!workflow) return [];
    const ctxFor = (t: WorkflowTaskNode | null, b: EvaluationBundleResponse | null) => ({
      task: t,
      bundle: b,
      hrEvents: workflow.hrEvents,
      employee: workflow.employee,
    });
    const currentBundle = bundle ?? (task ? bundleMap[task.id] ?? null : null);
    if (drill) {
      const drillModel = drill.kind === 'hr'
        ? buildHrCanvas(ctxFor(task, currentBundle))
        : task ? buildDrillCanvas(drill, ctxFor(task, currentBundle)) : null;
      return drillModel
        ? [{ key: drillModel.key, taskId: task?.id ?? null, label: task?.title ?? '', status: task?.status, model: drillModel, left: 0 }]
        : [];
    }
    if (showPermissionTopology) return [];
    if (showSelectedTabs) {
      const shared = buildSharedTaskCanvas({
        tasks: selectedTasks,
        bundles: bundleMap,
        hrEvents: workflow.hrEvents,
        employee: workflow.employee,
      });
      return shared
        ? [{ key: shared.key, taskId: task?.id ?? selectedTasks[0].id, label: '', model: shared, left: 0 }]
        : [];
    }
    const taskBundle = bundle ?? (task ? bundleMap[task.id] ?? null : null);
    const single = task ? buildTaskCanvas(ctxFor(task, taskBundle)) : null;
    return single
      ? [{ key: single.key, taskId: task?.id ?? null, label: task?.title ?? '', status: task?.status, model: single, left: 0 }]
      : [];
  }, [workflow, task, bundle, bundleMap, drill, showPermissionTopology, showSelectedTabs, selectedTasks]);
  const laneModel = lanes[0]?.model;
  // 下钻画布按内容自适应宽度（横向流水线），常规画布保持固定尺寸
  const stageWidth = showSelectedTabs ? SHARED_STAGE_WIDTH : (laneModel?.width ?? STAGE_WIDTH);
  const stageHeight = showSelectedTabs ? sharedCanvasHeightFor(selectedTasks.length) : (laneModel?.height ?? STAGE_HEIGHT);
  const laneTop = 0;

  useEffect(() => {
    if (!workflow || (tasks.length > 0 && !showPermissionTopology)) {
      setIdentityApps([]);
      setIdentityApprovals([]);
      setIdentityTasksReady(false);
      return undefined;
    }
    let alive = true;
    const employeeId = workflow.employee.id;
    setIdentityTasksLoading(true);
    setIdentityTasksReady(false);
    // 申请任务：本人发起的；审批任务：本人在所属项目中作为项目管理员 / 项目经理 / 验收人需要处理的需求
    Promise.all([
      requirementApi.search({ requesterId: employeeId, page: 0, size: 6, sort: 'updatedAt,desc' }),
      requirementApi.search({ statuses: ['SUBMITTED', 'TRIAGE', 'IN_REVIEW'], page: 0, size: 100, sort: 'updatedAt,desc' }),
    ])
      .then(async ([apps, pending]) => {
        if (!alive) return;
        setIdentityApps(apps.items);
        const projectIds = Array.from(new Set(pending.items.map((item) => item.projectId)));
        const details = await Promise.all(projectIds.map((id) => projectApi.get(id).catch(() => null)));
        if (!alive) return;
        const roleByProject = new Map<number, ProjectRole>();
        details.forEach((detail) => {
          if (!detail) return;
          const member = detail.members.find((item) => item.employeeId === employeeId && item.active);
          if (member) roleByProject.set(detail.id, member.role);
        });
        const approvals = pending.items.filter((item) => {
          const role = roleByProject.get(item.projectId);
          if (!role) return false;
          if (role === 'PROJECT_ADMIN' || role === 'PROJECT_MANAGER') return true;
          return role === 'ACCEPTOR' && item.status === 'IN_REVIEW';
        });
        setIdentityApprovals(approvals);
      })
      .catch(() => {
        if (!alive) return;
        setIdentityApps([]);
        setIdentityApprovals([]);
      })
      .finally(() => {
        if (!alive) return;
        setIdentityTasksLoading(false);
        setIdentityTasksReady(true);
      });
    return () => {
      alive = false;
    };
  }, [workflow, tasks.length, showPermissionTopology, refreshTick]);

  useEffect(() => {
    if (!taskKey) {
      setBundle(null);
      return undefined;
    }
    let alive = true;
    evaluationApi
      .bundle(taskKey)
      .then((data) => {
        if (!alive) return;
        setBundle(data);
        setBundleMap((prev) => ({ ...prev, [taskKey]: data }));
      })
      .catch(() => { if (alive) setBundle(null); });
    return () => { alive = false; };
  }, [taskKey, refreshTick]);

  // 并列展示多个任务时，为每个已选任务补齐评估与反馈数据
  useEffect(() => {
    const missing = selectedTaskIds.filter((id) => !(id in bundleMap));
    if (missing.length === 0) return undefined;
    let alive = true;
    Promise.all(missing.map((id) => evaluationApi.bundle(id).catch(() => null))).then((list) => {
      if (!alive) return;
      setBundleMap((prev) => {
        const next = { ...prev };
        missing.forEach((id, index) => { next[id] = list[index]; });
        return next;
      });
    });
    return () => { alive = false; };
  }, [selectedTaskIds, bundleMap, refreshTick]);

  /* ------------------------------- 员工选择器数据 ------------------------------- */
  useEffect(() => {
    if (!isAdmin) {
      setEmpList([]);
      setEmpLoaded(false);
      return undefined;
    }
    let alive = true;
    identityApi
      .employees({ page: 0, size: 100 })
      .then((page) => { if (alive) setEmpList(page.items); })
      .catch(() => undefined)
      .finally(() => { if (alive) setEmpLoaded(true); });
    return () => { alive = false; };
  }, [isAdmin, currentUser.employeeId, refreshTick]);

  // 本地即时筛选，避免每次打开或输入关键词都先清空列表造成空态闪烁
  const visibleEmployees = useMemo(() => {
    const keyword = empQuery.trim().toLowerCase();
    if (!keyword) return empList;
    return empList.filter((emp) =>
      [emp.name, emp.employeeNo, emp.title ?? '', emp.departmentName ?? ''].some((text) => text.toLowerCase().includes(keyword)),
    );
  }, [empList, empQuery]);

  /* ------------------------------- 点击外部关闭浮层 ------------------------------- */
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const el = event.target as HTMLElement | null;
      if (!el) return;
      if (empOpen && !el.closest('.empwrap')) setEmpOpen(false);
      if (taskOpen && !el.closest('.taskchip')) setTaskOpen(false);
      if (notifOpen && !el.closest('.notifwrap')) setNotifOpen(false);
      if (profileOpen && !el.closest('.profilewrap')) setProfileOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [empOpen, taskOpen, notifOpen, profileOpen]);

  useEffect(() => {
    if (!notifOpen && !profileOpen) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [notifOpen, profileOpen]);

  useEffect(() => {
    setProfileOpen(false);
    setProfileDetail(null);
    setProfileLoading(false);
  }, [currentUser.employeeId]);

  /* ------------------------------- 画布尺寸、缩放、平移 ------------------------------- */
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return undefined;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) setCanvasSize({ w: rect.width, h: rect.height });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const fitFor = useCallback((
    size: { w: number; h: number },
    shift: number,
    width = STAGE_WIDTH,
    height = STAGE_HEIGHT,
  ) => {
    if (!size.w || !size.h) return;
    // 多任务横向流水线画布较扁，限制最大缩放避免左侧发起组被小地图遮挡
    const maxZoom = height === STAGE_HEIGHT ? 1 : 0.76;
    const next = Math.max(0.2, Math.min(maxZoom, Math.min((size.w - 28) / width, (size.h - 28 - shift) / height)));
    setZoom(Number(next.toFixed(3)));
    setOffset({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    if (!fittedRef.current && canvasSize.w > 0) {
      fittedRef.current = true;
      fitFor(canvasSize, 0);
    }
  }, [canvasSize, fitFor]);

  // 从身份拓扑跳回任务拓扑时重新自适应画布
  const identityWasShownRef = useRef(false);
  useEffect(() => {
    if (showIdentityView) {
      identityWasShownRef.current = true;
      return;
    }
    if (!identityWasShownRef.current) return;
    identityWasShownRef.current = false;
    if (!drill && canvasSize.w > 0) fitFor(canvasSize, 0, stageWidth, stageHeight);
  }, [showIdentityView, drill, canvasSize, stageWidth, stageHeight, fitFor]);

  const zoomBy = useCallback((factor: number) => {
    setZoom((prev) => {
      const next = clamp(Number((prev * factor).toFixed(3)), 0.2, 1.7);
      const k = next / prev;
      setOffset((off) => ({ x: off.x * k, y: off.y * k }));
      return next;
    });
  }, []);

  const identityZoomBy = useCallback((factor: number) => {
    setIdtZoom((prev) => {
      const next = clamp(Number((prev * factor).toFixed(3)), 0.4, 1.6);
      const k = next / prev;
      setIdtOffset((off) => ({ x: off.x * k, y: off.y * k }));
      return next;
    });
  }, []);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return undefined;
    const onWheel = (event: WheelEvent) => {
      // 下拉列表、浮层或任意可滚动区域内的滚轮交给原生滚动，不接管为画布缩放
      const target = event.target as HTMLElement | null;
      if (target) {
        let node: HTMLElement | null = target;
        while (node && node !== el) {
          const style = getComputedStyle(node);
          if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1) {
            return;
          }
          node = node.parentElement;
        }
      }
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = event.clientX - rect.left - rect.width / 2;
      const my = event.clientY - rect.top - rect.height / 2;
      if (showIdentityView) {
        setIdtZoom((prev) => {
          const next = clamp(Number((prev * (event.deltaY > 0 ? 0.93 : 1.07)).toFixed(3)), 0.4, 1.6);
          if (next === prev) return prev;
          const k = next / prev;
          setIdtOffset((off) => ({ x: mx - (mx - off.x) * k, y: my - (my - off.y) * k }));
          return next;
        });
        return;
      }
      setZoom((prev) => {
        const next = clamp(Number((prev * (event.deltaY > 0 ? 0.93 : 1.07)).toFixed(3)), 0.45, 1.7);
        if (next === prev) return prev;
        const k = next / prev;
        setOffset((off) => ({ x: mx - (mx - off.x) * k, y: my - (my - off.y) * k }));
        return next;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [showIdentityView]);

  const onCanvasPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const el = event.target as HTMLElement;
    if (el.closest('button, a, input, .tcard, .shield, .searchdock, .minimap, .canvas-note, .drillbar, .rail, .dockwrap, .toasts, .selbar, .idt-wrap')) {
      return;
    }
    dragRef.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
    event.currentTarget.setPointerCapture(event.pointerId);
    setPanning(true);
  };

  const onCanvasPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    setOffset({ x: drag.ox + event.clientX - drag.x, y: drag.oy + event.clientY - drag.y });
  };

  const endPan = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setPanning(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const onIdtPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const el = event.target as HTMLElement;
    if (el.closest('button, a, input')) return;
    idtDragRef.current = { x: event.clientX, y: event.clientY, ox: idtOffset.x, oy: idtOffset.y };
    event.currentTarget.setPointerCapture(event.pointerId);
    setIdtPanning(true);
  };

  const onIdtPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = idtDragRef.current;
    if (!drag) return;
    setIdtOffset({ x: drag.ox + event.clientX - drag.x, y: drag.oy + event.clientY - drag.y });
  };

  const endIdtPan = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!idtDragRef.current) return;
    idtDragRef.current = null;
    setIdtPanning(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const viewport = useMemo(() => {
    if (!canvasSize.w || !canvasSize.h) return { left: 0, top: 0, width: 100, height: 100 };
    const viewW = canvasSize.w / zoom;
    const viewH = canvasSize.h / zoom;
    const widthPct = clamp((viewW / stageWidth) * 100, 4, 100);
    const heightPct = clamp((viewH / stageHeight) * 100, 4, 100);
    const centerX = stageWidth / 2 - offset.x / zoom;
    const centerY = stageHeight / 2 - (offset.y + stageShift) / zoom;
    const leftPct = clamp(((centerX - viewW / 2) / stageWidth) * 100, 0, 100 - widthPct);
    const topPct = clamp(((centerY - viewH / 2) / stageHeight) * 100, 0, 100 - heightPct);
    return { left: leftPct, top: topPct, width: widthPct, height: heightPct };
  }, [canvasSize, zoom, offset, stageShift, stageWidth, stageHeight, showSelectedTabs, laneTop]);

  const onMinimapClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const stage = event.currentTarget.querySelector('.mm-stage') as HTMLElement | null;
    const rect = (stage ?? event.currentTarget).getBoundingClientRect();
    const px = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    const py = clamp((event.clientY - rect.top) / rect.height, 0, 1);
    setOffset({
      x: -(px * stageWidth - stageWidth / 2) * zoom,
      y: -(py * stageHeight - stageHeight / 2) * zoom,
    });
  };

  /* ------------------------------- 里程碑与时间轴 ------------------------------- */
  const milestones = useMemo(() => {
    const list = showSelectedTabs ? selectedTasks : (task ? [task] : []);
    return list.flatMap(buildMilestones);
  }, [showSelectedTabs, selectedTasks, task]);
  const dayTicks = useMemo<DayTick[]>(() => {
    const today = dayjs().startOf('day');
    return Array.from({ length: TICK_DAYS }, (_, index) => {
      const date = today.subtract(TICK_DAYS - 1 - index, 'day');
      const key = date.format('YYYY-MM-DD');
      const list = milestones.filter((item) => item.occurredAt && dayjs(item.occurredAt).format('YYYY-MM-DD') === key);
      const isToday = index === TICK_DAYS - 1;
      let dotColor = '#c3d2de';
      if (list.some((item) => item.state === 'rework')) dotColor = '#f5a13d';
      else if (list.some((item) => item.focus === 'test' || item.focus === 'release' || item.focus === 'feedback')) dotColor = '#22c07a';
      else if (list.some((item) => item.focus === 'code')) dotColor = '#2f6fed';
      else if (list.length > 0) dotColor = '#5f8fe8';
      else if (isToday) dotColor = '#2f6fed';
      return { key, date: key, display: date.format('MM/DD'), today: isToday, milestones: list, dotColor };
    });
  }, [milestones]);

  const dragIdx = useMemo(
    () => (dragRange ? { a: Math.min(dragRange.a, dragRange.b), b: Math.max(dragRange.a, dragRange.b) } : null),
    [dragRange],
  );
  const rangeIdx = useMemo(() => {
    if (dragIdx) return dragIdx;
    if (!timeRange) return null;
    let a = -1;
    let b = -1;
    dayTicks.forEach((tick, index) => {
      if (tick.date >= timeRange.start && tick.date <= timeRange.end) {
        if (a < 0) a = index;
        b = index;
      }
    });
    return a >= 0 && b >= 0 ? { a, b } : null;
  }, [dragIdx, timeRange, dayTicks]);
  const hasBand = !!rangeIdx && rangeIdx.b > rangeIdx.a;

  // 选择区间后根据真实 DOM 位置绘制与设计稿一致的蓝色区间条和「N 天」徽标
  useLayoutEffect(() => {
    const el = ticksRef.current;
    if (!el || !rangeIdx || rangeIdx.b <= rangeIdx.a) {
      setBand(null);
      return undefined;
    }
    const compute = () => {
      const nodes = el.querySelectorAll<HTMLElement>('.tick');
      const lo = nodes[rangeIdx.a];
      const hi = nodes[rangeIdx.b];
      if (!lo || !hi) {
        setBand(null);
        return;
      }
      const left = lo.offsetLeft;
      const width = hi.offsetLeft + hi.offsetWidth - left;
      const days = dayjs(dayTicks[rangeIdx.b].date).diff(dayjs(dayTicks[rangeIdx.a].date), 'day') + 1;
      setBand({ left, width, days });
    };
    compute();
    const observer = new ResizeObserver(compute);
    observer.observe(el);
    return () => observer.disconnect();
  }, [rangeIdx, dayTicks]);

  /* ------------------------------- 交互动作 ------------------------------- */
  const syncRequirementUrl = (id: number) => {
    const next = new URLSearchParams(searchParams);
    if (targetEmployeeId) next.set('employeeId', String(targetEmployeeId));
    next.set('requirementId', String(id));
    setSearchParams(next, { replace: true });
  };

  // 切换画布展示的任务（白名单：必须存在于当前已选任务中）
  const activateTask = (id: number, nextSelected: number[]) => {
    setSelectedTaskIds(nextSelected);
    setTaskId(id);
    const idx = orderedTasks.findIndex((item) => item.id === id);
    if (idx >= 0) setDockPage(Math.floor(idx / DOCK_PAGE_SIZE));
    setShowPermissionTopology(false);
    setDrill(null);
    const dims = stageDimsFor(nextSelected.length, nextSelected.length > 1);
    fitFor(canvasSize, stageShiftOf(false), dims.width, dims.height);
    setDetail(null);
    setDetailTaskId(null);
    setActiveCard(null);
    setTaskOpen(false);
    syncRequirementUrl(id);
  };

  // 多任务并列展示时，点击已选标签仅把视口定位到对应任务，不隐藏其他任务
  const focusTask = (id: number) => {
    const laneIndex = selectedTaskIds.indexOf(id);
    setTaskId(id);
    setDrill(null);
    setDetail(null);
    setDetailTaskId(null);
    setActiveCard(null);
    setShowPermissionTopology(false);
    const idx = orderedTasks.findIndex((item) => item.id === id);
    if (idx >= 0) setDockPage(Math.floor(idx / DOCK_PAGE_SIZE));
    syncRequirementUrl(id);
    if (laneIndex >= 0) {
      const rowCenter = sharedLaneCenterY(laneIndex, selectedTasks.length);
      setOffset({ x: 0, y: -(rowCenter - stageHeight / 2) * zoom - stageShift });
    }
  };

  const selectTask = (id: number) => {
    if (selectedTaskIds.length > 1 && !drill) {
      focusTask(id);
      return;
    }
    const nextSelected = selectedTaskIds.includes(id) ? selectedTaskIds : [...selectedTaskIds, id];
    if (id === taskId) {
      setSelectedTaskIds(nextSelected);
      setTaskOpen(false);
      setShowPermissionTopology(false);
      return;
    }
    activateTask(id, nextSelected);
  };

  // 画布左上角任务切换下拉：单选切换，当前任务即唯一已选任务
  const switchTask = (id: number) => {
    if (id === taskId) {
      setSelectedTaskIds([id]);
      setTaskOpen(false);
      setShowPermissionTopology(false);
      return;
    }
    activateTask(id, [id]);
  };

  // 交付概览复选框：支持同时勾选多个任务并全部并列展示；至少保留一个任务
  const toggleTaskSelected = (id: number) => {
    const nextSelected = selectedTaskIds.includes(id)
      ? selectedTaskIds.filter((item) => item !== id)
      : [...selectedTaskIds, id];
    if (nextSelected.length === 0) {
      toast('至少保留一个任务用于查看拓扑');
      return;
    }
    setSelectedTaskIds(nextSelected);
    if (!nextSelected.includes(taskId ?? -1)) {
      const fallback = nextSelected[nextSelected.length - 1];
      setTaskId(fallback);
      syncRequirementUrl(fallback);
    }
    const dims = stageDimsFor(nextSelected.length, nextSelected.length > 1);
    if (!drill) fitFor(canvasSize, stageShiftOf(false), dims.width, dims.height);
  };

  const chooseEmployee = (id: number, keepTaskId?: number) => {
    if (id === targetEmployeeId) {
      if (keepTaskId) selectTask(keepTaskId);
      setEmpOpen(false);
      setEmpQuery('');
      return;
    }
    setDrill(null);
    fitFor(canvasSize, 0);
    setDetail(null);
    setActiveCard(null);
    setShowPermissionTopology(false);
    setSelectedTaskIds([]);
    setDockPage(0);
    pendingTaskRef.current = keepTaskId ?? 0;
    mountRequirementRef.current = keepTaskId ?? null;
    setTaskId(keepTaskId ?? null);
    setEmpOpen(false);
    setEmpQuery('');
    setTargetEmployeeId(id);
    const next = new URLSearchParams();
    next.set('employeeId', String(id));
    if (keepTaskId) next.set('requirementId', String(keepTaskId));
    setSearchParams(next, { replace: true });
  };

  const reload = useCallback(() => {
    setRefreshTick((v) => v + 1);
  }, []);

  const onRefresh = () => {
    reload();
    toast('已从 PostgreSQL 刷新员工工作流数据');
  };

  const doDrill = (next: DrillState, targetTaskId?: number) => {
    const sourceTask = targetTaskId != null ? tasks.find((item) => item.id === targetTaskId) ?? task : task;
    if (next.kind === 'release' && sourceTask && sourceTask.releases.length === 0) {
      toast('暂无发布记录，无法下钻发布拓扑');
      return;
    }
    if (next.kind === 'commit' && sourceTask && sourceTask.codeChanges.length === 0) {
      toast('暂无代码提交，无法下钻提交拓扑');
      return;
    }
    if (targetTaskId != null && targetTaskId !== taskId) setTaskId(targetTaskId);
    setDetail(null);
    setDetailTaskId(null);
    setActiveCard(null);
    setDrill(next);
    toast(`已下钻：${DRILL_TITLE[next.kind]}`);
  };

  const goBack = () => {
    setDetail(null);
    setDetailTaskId(null);
    setActiveCard(null);
    setDrill(drill?.kind === 'commit' ? { kind: 'code-list' } : null);
  };

  const drillDepth = drill ? (drill.kind === 'commit' ? 2 : 1) : 0;

  const inTimeRange = useCallback(
    (value?: string | null) => {
      if (!timeRange) return true;
      if (!value) return false;
      const key = dayjs(value).format('YYYY-MM-DD');
      return key >= timeRange.start && key <= timeRange.end;
    },
    [timeRange],
  );

  const visibleTasks = useMemo(
    () => (timeRange ? tasks.filter((item) => taskActivityDates(item).some((value) => inTimeRange(value))) : tasks),
    [tasks, timeRange, inTimeRange],
  );
  // 交付概览排序：优先级高 → 状态靠前 → 新建任务优先，与默认展示任务的选取口径一致
  const orderedTasks = useMemo(() => [...visibleTasks].sort((a, b) => {
    const pa = TASK_PRIORITY_RANK[a.priority] ?? 0;
    const pb = TASK_PRIORITY_RANK[b.priority] ?? 0;
    if (pa !== pb) return pb - pa;
    const sa = TASK_STATUS_RANK[a.status] ?? 0;
    const sb = TASK_STATUS_RANK[b.status] ?? 0;
    if (sa !== sb) return sb - sa;
    return b.id - a.id;
  }), [visibleTasks]);
  // 交付概览分页：每页 5 条，任务总数不设上限
  const dockPageCount = Math.max(1, Math.ceil(orderedTasks.length / DOCK_PAGE_SIZE));
  const safeDockPage = Math.min(dockPage, dockPageCount - 1);
  const dockTasks = orderedTasks.slice(safeDockPage * DOCK_PAGE_SIZE, (safeDockPage + 1) * DOCK_PAGE_SIZE);

  useEffect(() => {
    if (dockPage > dockPageCount - 1) setDockPage(dockPageCount - 1);
  }, [dockPage, dockPageCount]);

  // 多选或下钻变化时重新适配画布：下钻按内容宽度自适应，常规画布保持固定尺寸
  useEffect(() => {
    if (!fittedRef.current) return;
    fitFor(canvasSize, drill ? DRILL_SHIFT : stageShiftOf(false), stageWidth, stageHeight);
  }, [multiSelected, drill, canvasSize, fitFor, stageWidth, stageHeight]);

  const describeTimeRange = useCallback(
    (start: string, end: string) => {
      const days = dayjs(end).diff(dayjs(start), 'day') + 1;
      const milestoneCount = dayTicks.reduce(
        (count, tick) => count + (tick.date >= start && tick.date <= end ? tick.milestones.length : 0),
        0,
      );
      const taskCount = tasks.filter((item) =>
        taskActivityDates(item).some((value) => {
          const key = dayjs(value).format('YYYY-MM-DD');
          return key >= start && key <= end;
        }),
      ).length;
      return { days, milestoneCount, taskCount };
    },
    [dayTicks, tasks],
  );

  const commitTickRange = useCallback(
    (from: number, to: number) => {
      const a = Math.min(from, to);
      const b = Math.max(from, to);
      const startTick = dayTicks[a];
      const endTick = dayTicks[b];
      if (!startTick || !endTick) return;
      const start = startTick.date;
      const end = endTick.date;
      if (a === b && timeRange && timeRange.start === start && timeRange.end === end) {
        setTimeRange(null);
        setDockPage(0);
        toast(`已取消时间筛选 · ${startTick.display}`);
        return;
      }
      const info = describeTimeRange(start, end);
      setTimeRange({ start, end });
      setDockPage(0);
      const span = a === b ? startTick.display : `${startTick.display} – ${endTick.display}`;
      const summary = info.taskCount > 0 ? `${info.taskCount} 个任务有动态` : '所选时间段暂无任务动态';
      toast(`已按时间筛选：${span} · ${info.days} 天 · ${info.milestoneCount} 个里程碑 · ${summary}`);
    },
    [dayTicks, describeTimeRange, timeRange, toast],
  );

  const clearTimeRange = () => {
    setTimeRange(null);
    setDragRange(null);
    setDockPage(0);
    toast('已清除时间筛选');
  };

  const tickIndexAt = (clientX: number) => {
    const el = ticksRef.current;
    if (!el) return 0;
    const nodes = el.querySelectorAll<HTMLElement>('.tick');
    let best = 0;
    let bestDist = Infinity;
    nodes.forEach((node, index) => {
      const rect = node.getBoundingClientRect();
      const dist = Math.abs(rect.left + rect.width / 2 - clientX);
      if (dist < bestDist) {
        bestDist = dist;
        best = index;
      }
    });
    return best;
  };

  const onTicksPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button > 0) return;
    const target = (event.target as HTMLElement).closest<HTMLElement>('.tick');
    if (!target) return;
    const index = Number(target.dataset.index);
    if (Number.isNaN(index)) return;
    event.preventDefault();
    tickDragRef.current = { start: index, cur: index };
    setDragRange({ a: index, b: index });
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 忽略不支持 pointer capture 的环境
    }
  };

  const onTicksPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = tickDragRef.current;
    if (!drag) return;
    const index = tickIndexAt(event.clientX);
    if (index !== drag.cur) {
      drag.cur = index;
      setDragRange({ a: drag.start, b: index });
    }
  };

  const onTicksPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = tickDragRef.current;
    if (!drag) return;
    tickDragRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // 忽略释放异常
    }
    setDragRange(null);
    commitTickRange(drag.start, drag.cur);
  };

  const onTicksPointerCancel = (event: React.PointerEvent<HTMLDivElement>) => {
    tickDragRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // 忽略释放异常
    }
    setDragRange(null);
  };

  const onTickKeyboard = (event: React.MouseEvent<HTMLButtonElement>, index: number) => {
    if (event.detail !== 0) return;
    commitTickRange(index, index);
  };

  const onCardClick = (card: CardSpec, laneTaskId: number | null) => {
    setActiveCard(`${laneTaskId}:${card.id}`);
    setDetailTaskId(laneTaskId);
    setDetail(card.target);
  };

  const resetFilter = () => {
    setQuery('');
    setZoneFilter('all');
    setTimeRange(null);
    setDragRange(null);
    setDockPage(0);
    if (showIdentityView) {
      setShowPermissionTopology(false);
      setDrill(null);
      setDetail(null);
      setActiveCard(null);
      setTaskOpen(false);
    }
    toast('已重置搜索、分区与时间筛选');
  };

  // 身份拓扑视图下点击顶部区域 tab / 任务 tab 直接跳回任务拓扑
  const pickZone = (zone: ZoneKey) => {
    setZoneFilter(zone);
    if (!showIdentityView) return;
    setShowPermissionTopology(false);
    setDrill(null);
    setDetail(null);
    setActiveCard(null);
    setTaskOpen(false);
  };

  const closeDetail = () => {
    setDetail(null);
    setDetailTaskId(null);
    setActiveCard(null);
  };

  /* ------------------------------- 派生展示数据 ------------------------------- */
  const stats = useMemo(() => {
    const people = new Set<number>();
    let code = 0;
    let releases = 0;
    for (const item of tasks) {
      item.participants.forEach((person) => people.add(person.id));
      code += item.codeChanges.length;
      releases += item.releases.length;
    }
    return { tasks: tasks.length, people: people.size, code, releases };
  }, [tasks]);

  const pendingTriage = useMemo(
    () => reqs.filter((item) => item.status === 'TRIAGE' || item.status === 'SUBMITTED').length,
    [reqs],
  );

  const chart = useMemo(() => {
    const days = Array.from({ length: 10 }, (_, index) => dayjs().startOf('day').subtract(9 - index, 'day'));
    const start = days[0];
    const buckets = days.map((day) => ({
      key: day.format('YYYY-MM-DD'),
      date: day.format('MM/DD'),
      urgent: 0,
      high: 0,
      normal: 0,
    }));
    for (const req of reqs) {
      const index = dayjs(req.createdAt).startOf('day').diff(start, 'day');
      if (index < 0 || index > 9) continue;
      if (req.priority === 'URGENT') buckets[index].urgent += 1;
      else if (req.priority === 'HIGH') buckets[index].high += 1;
      else buckets[index].normal += 1;
    }
    const totals = buckets.reduce(
      (acc, bucket) => {
        acc.urgent += bucket.urgent;
        acc.high += bucket.high;
        acc.normal += bucket.normal;
        return acc;
      },
      { urgent: 0, high: 0, normal: 0 },
    );
    const maxDay = Math.max(1, ...buckets.map((bucket) => bucket.urgent + bucket.high + bucket.normal));
    const step = Math.max(1, Math.ceil(maxDay / 4));
    const maxY = step * 4;
    const lastActive = buckets.reduce((last, bucket, index) => (bucket.urgent + bucket.high + bucket.normal > 0 ? index : last), -1);
    return { buckets, totals, step, maxY, lastActive, yTicks: [maxY, maxY - step, maxY - step * 2, maxY - step * 3, 0] };
  }, [reqs]);

  const tipBucket = barTip ? chart.buckets[clamp(barTip.index, 0, 9)] : null;
  const tipCount = barTip && tipBucket ? tipBucket[barTip.key] : 0;
  const tipTotal = tipBucket ? tipBucket.urgent + tipBucket.high + tipBucket.normal : 0;
  const tipPct = tipTotal > 0 ? Math.round((tipCount / tipTotal) * 100) : 0;

  // 悬停柱内色块时，在对应柱中心画一条纵向虚线；气泡贴在虚线右侧，
  // 垂直方向落在虚线高度中偏上的位置（约 35%），右侧空间不足时翻到左侧
  useLayoutEffect(() => {
    if (!barTip) {
      setTipPos(null);
      return undefined;
    }
    const plot = plotRef.current;
    if (!plot) return undefined;
    const place = () => {
      const sel = plot.querySelector<HTMLElement>('.sg.on');
      const tip = tipRef.current;
      if (!sel || !tip) return;
      const pr = plot.getBoundingClientRect();
      const bar = sel.closest<HTMLElement>('.cb');
      const br = (bar ?? sel).getBoundingClientRect();
      const tw = tip.offsetWidth;
      const th = tip.offsetHeight;
      const gap = 8;
      const pad = 2;
      const lineX = clamp(br.left + br.width / 2 - pr.left, 0, pr.width);
      const top = clamp(pr.height * 0.35 - th / 2, pad, Math.max(pad, pr.height - th - pad));
      const maxLeft = Math.max(pad, pr.width - tw - pad);
      let side: 'right' | 'left' = 'right';
      let left = lineX + gap;
      if (left + tw > pr.width - pad) {
        side = 'left';
        left = lineX - gap - tw;
      }
      left = clamp(left, pad, maxLeft);
      setTipPos({ lineX, left, top, side });
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(plot);
    return () => observer.disconnect();
  }, [barTip, chart.buckets]);

  const currentTaskInRange = useMemo(() => {
    if (!timeRange) return true;
    const list = showSelectedTabs ? selectedTasks : (task ? [task] : []);
    return list.length > 0 && list.some((item) => taskActivityDates(item).some((value) => inTimeRange(value)));
  }, [timeRange, showSelectedTabs, selectedTasks, task, inTimeRange]);
  const rangeLabel = timeRange
    ? `${dayjs(timeRange.start).format('MM/DD')}${timeRange.start !== timeRange.end ? ` – ${dayjs(timeRange.end).format('MM/DD')}` : ''}`
    : '';

  // 抽屉与下钻始终以被点击卡片所属任务为上下文（多任务并列时各任务独立）
  const detailTask = detailTaskId != null ? tasks.find((item) => item.id === detailTaskId) ?? task : task;
  const detailBundle = detailTask
    ? (bundleMap[detailTask.id] ?? (detailTask.id === task?.id ? bundle : null))
    : null;
  const detailRole = detailTask ? projects.find((item) => item.id === detailTask.projectId)?.myRole ?? null : null;
  const detailCanRegisterCode = isAdmin || detailRole === 'PROJECT_ADMIN' || detailRole === 'PROJECT_MANAGER' || detailRole === 'EXECUTOR';
  const detailCanRegisterRelease = isAdmin || detailRole === 'PROJECT_ADMIN' || detailRole === 'PROJECT_MANAGER';

  const dimCard = (card: CardSpec) => {
    if (zoneFilter !== 'all' && card.zone !== zoneFilter) return true;
    if (timeRange && card.dates && card.dates.length > 0 && !card.dates.some((value) => inTimeRange(value))) return true;
    const text = query.trim().toLowerCase();
    if (!text) return false;
    return !`${card.title} ${card.sub} ${card.tip ?? ''}`.toLowerCase().includes(text);
  };

  const drillCrumb = (() => {
    if (!drill || !workflow) return null;
    const empName = workflow.employee.name;
    const taskCrumb = task ? `#${task.id} ${task.title}` : '';
    if (drill.kind === 'hr') {
      return (
        <>
          <button type="button" onClick={() => navigate('/topology')} style={{ cursor: 'pointer' }}>
            {empName} · 员工工作流
          </button>
          <span className="sep">/</span>
          <b>HR 流程拓扑</b>
        </>
      );
    }
    if (drill.kind === 'code-list') {
      return (
        <>
          <span>{empName} · 员工工作流</span>
          <span className="sep">/</span>
          <span>{taskCrumb}</span>
          <span className="sep">/</span>
          <b>代码变更</b>
        </>
      );
    }
    if (drill.kind === 'commit') {
      const change = task?.codeChanges.find((item) => item.id === drill.changeId) ?? task?.codeChanges[0];
      return (
        <>
          <span>{empName} · 员工工作流</span>
          <span className="sep">/</span>
          <button
            type="button"
            onClick={() => { setDrill({ kind: 'code-list' }); setDetail(null); }}
            style={{ cursor: 'pointer' }}
          >
            代码变更
          </button>
          <span className="sep">/</span>
          <b>{(change?.commitSha ?? '').slice(0, 8)}</b>
        </>
      );
    }
    if (drill.kind === 'test') {
      return (
        <>
          <span>{empName} · 员工工作流</span>
          <span className="sep">/</span>
          <span>{taskCrumb}</span>
          <span className="sep">/</span>
          <b>测试验收</b>
        </>
      );
    }
    const release = task?.releases.find((item) => item.id === drill.releaseId) ?? task?.releases[0];
    return (
      <>
        <span>{empName} · 员工工作流</span>
        <span className="sep">/</span>
        <span>{taskCrumb}</span>
        <span className="sep">/</span>
        <b>发布 {release?.releaseTag ?? ''}</b>
      </>
    );
  })();

  /* ------------------------------- 渲染 ------------------------------- */
  const rootClass = ['topology-page', paused ? 'paused' : '', detail ? 'drawer-open' : '', theme === 'dark' ? 'theme-dark' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div className={rootClass}>
      <div className="shell">
        <header className="topbar">
          <div className="brand">
            <div className="mk">
              <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
                <defs>
                  <linearGradient id="lg-mark-wf" x1="0" y1="0" x2="30" y2="30">
                    <stop stopColor="#4b83ff" />
                    <stop offset="1" stopColor="#1d55c4" />
                  </linearGradient>
                </defs>
                <rect x="1" y="1" width="28" height="28" rx="9" fill="url(#lg-mark-wf)" />
                <path d="M9 9.5h5v5H9zM16 9.5h5v5h-5zM9 16.5h5v5H9zM16 16.5h5v5h-5z" fill="#fff" opacity=".94" />
              </svg>
            </div>
            <div>
              <div className="t">企业管理平台</div>
              <div className="s">
                Enterprise Workspace <i></i> 员工工作流拓扑
              </div>
            </div>
          </div>

          {isAdmin ? (
            <div className="empwrap">
              <button
                type="button"
                className={`hchip${empOpen ? ' on' : ''}`}
                data-tip="切换要查看的员工"
                aria-expanded={empOpen}
                onClick={() => {
                  const next = !empOpen;
                  setEmpOpen(next);
                  if (next) setEmpQuery('');
                  setTaskOpen(false);
                }}
              >
                <span className="hicon"><span className="topology-icon"><ApartmentOutlined /></span></span>
                <span className="hstack">
                  <span className="lab">查看员工</span>
                  <span className="val">
                    {workflow ? (
                      <>
                        <b>{workflow.employee.name}</b>
                        <i />
                        <span className="no">{workflow.employee.employeeNo}</span>
                      </>
                    ) : (
                      '加载中…'
                    )}
                  </span>
                </span>
                <span className="chev"><DownOutlined /></span>
              </button>
              <div className={`emp-pop${empOpen ? ' open' : ''}`} role="dialog" aria-label="选择员工" aria-hidden={!empOpen}>
                <div className="emp-search">
                  <SearchOutlined />
                  <input
                    ref={empSearchRef}
                    value={empQuery}
                    placeholder="搜索姓名、工号或岗位…"
                    aria-label="搜索员工"
                    onChange={(event) => setEmpQuery(event.target.value)}
                  />
                </div>
                <div className="emp-list">
                  {!empLoaded && (
                    <div className="emp-skeleton" aria-hidden="true">
                      {[0, 1, 2, 3].map((item) => (
                        <div className="emp-skeleton-row" key={item}>
                          <span className="av" />
                          <span className="ln"><i /><i /></span>
                        </div>
                      ))}
                    </div>
                  )}
                  {empLoaded && visibleEmployees.length === 0 && (
                    <div className="emp-empty">{empQuery ? '没有匹配的员工' : '暂无员工'}</div>
                  )}
                  {empLoaded && visibleEmployees.map((emp) => (
                    <button
                      type="button"
                      key={emp.id}
                      className={`emp-item${emp.id === targetEmployeeId ? ' on' : ''}`}
                      onClick={() => chooseEmployee(emp.id)}
                    >
                      <span className="av">{emp.name.slice(0, 1)}</span>
                      <span className="info">
                        <span className="nm">
                          {emp.name} <small>{emp.employeeNo}</small>
                        </span>
                        <span className="sub">
                          {emp.title ?? '员工'} · {emp.departmentName ?? '未分配部门'}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="hchip static" data-tip="当前登录员工的工作流">
              <span className="hicon"><span className="topology-icon"><ApartmentOutlined /></span></span>
              <span className="hstack">
                <span className="lab">当前员工</span>
                <span className="val">
                  {workflow ? (
                    <>
                      <b>{workflow.employee.name}</b>
                      <i />
                      <span className="no">{workflow.employee.employeeNo}</span>
                    </>
                  ) : (
                    <>
                      <b>{currentUser.name}</b>
                      <i />
                      <span className="no">{currentUser.employeeNo}</span>
                    </>
                  )}
                </span>
              </span>
            </div>
          )}

          <span className="hchip static" data-tip="后端实时连接 WSL Ubuntu 的 PostgreSQL 主库">
            <span className="sdot" />
            <span className="hstack">
              <span className="lab">数据源</span>
              <span className="val">
                <b>PostgreSQL</b>
                <i />
                <span className="live">实时</span>
              </span>
            </span>
          </span>

          <div className="hstats">
            <div className="s">关联任务 <b>{stats.tasks}</b></div>
            <div className="s">参与人 <b>{stats.people}</b></div>
            <div className="s">代码变更 <b>{stats.code}</b></div>
            <div className="s">已发布 <b>{stats.releases}</b></div>
          </div>

          <div className="spacer" />
          <button
            type="button"
            className={`ibtn theme-toggle${theme === 'dark' ? ' on' : ''}`}
            data-tip={theme === 'dark' ? '切换浅色背景' : '切换深色背景'}
            aria-label={theme === 'dark' ? '切换浅色背景' : '切换深色背景'}
            aria-pressed={theme === 'dark'}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <SunOutlined /> : <MoonOutlined />}
          </button>
          <div className="notifwrap">
            <button
              type="button"
              className={`ibtn${notifOpen ? ' on' : ''}`}
              id="btnBell"
              aria-haspopup="dialog"
              aria-expanded={notifOpen}
              data-tip={unread > 0 ? `通知（${unread} 条未读）` : '通知'}
              aria-label={unread > 0 ? `通知（${unread} 条未读）` : '通知'}
              onClick={toggleNotifications}
            >
              <BellOutlined />
              {unread > 0 && <span className="bell-dot" />}
            </button>
            <div
              className={`notif-pop${notifOpen ? ' open' : ''}`}
              role="dialog"
              aria-label="系统通知"
              aria-hidden={!notifOpen}
            >
              <div className="notif-pop-head">
                <div className="notif-pop-title">
                  <span>系统通知</span>
                  {unread > 0 && <em>{unread > 99 ? '99+' : unread} 条未读</em>}
                </div>
                <button
                  type="button"
                  className="notif-readall"
                  disabled={unread === 0}
                  onClick={() => void handleReadAllNotifications()}
                >
                  全部标为已读
                </button>
              </div>
              {notifLoading ? (
                <div className="notif-skel" aria-label="加载通知中">
                  <i style={{ width: '46%' }} />
                  <i style={{ width: '86%' }} />
                  <i style={{ width: '68%' }} />
                </div>
              ) : notifItems.length === 0 ? (
                <div className="notif-empty">
                  <BellOutlined />
                  <span>暂无系统通知</span>
                </div>
              ) : (
                <div className="notif-pop-list">
                  {notifItems.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      className={`notif-opt${item.readAt ? ' read' : ''}`}
                      onClick={() => void handleNotificationClick(item)}
                    >
                      <span className={`ndot${item.readAt ? ' read' : ''}`} />
                      <span className="nmain">
                        <span className="nt">{item.title}</span>
                        {item.body && <span className="nb">{item.body}</span>}
                        <span className="nm">{formatDateTime(item.createdAt)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <button type="button" className="blackbtn" onClick={() => navigate('/requirements')}>
            <PlusOutlined /> 新建需求
          </button>
          <div className="profilewrap">
            <button
              type="button"
              className={`avatar${profileOpen ? ' on' : ''}`}
              aria-haspopup="dialog"
              aria-expanded={profileOpen}
              aria-label={`${currentUser.name}，查看人员信息`}
              data-tip={`${currentUser.name} · 查看人员信息`}
              onClick={toggleProfile}
            >
              {currentUser.name.slice(0, 1)}
            </button>
            <div
              className={`profile-pop${profileOpen ? ' open' : ''}`}
              role="dialog"
              aria-label="人员信息"
              aria-hidden={!profileOpen}
            >
              <div className="pf-head">
                <span className="pf-av">{currentUser.name.slice(0, 1)}</span>
                <div className="pf-id">
                  <div className="pf-name-row">
                    <b>{profileDetail?.name ?? currentUser.name}</b>
                    <span className={`pf-status${(profileDetail?.status ?? 'ACTIVE') === 'ACTIVE' ? '' : ' off'}`}>
                      {profileLoading ? '加载中' : (profileDetail?.status ?? 'ACTIVE') === 'ACTIVE' ? '在职' : '停用'}
                    </span>
                  </div>
                  <div className="pf-sub">
                    {(profileDetail?.employeeNo ?? currentUser.employeeNo)} · {(profileDetail?.title ?? currentUser.title ?? '未设置岗位')}
                  </div>
                </div>
              </div>
              <div className="pf-grid">
                <div className="pf-field">
                  <span>部门</span>
                  <b>{profileDetail?.departmentName ?? currentUser.departmentName ?? '—'}</b>
                </div>
                <div className="pf-field">
                  <span>平台角色</span>
                  <div className="pf-tags">
                    {(profileDetail?.platformRoles ?? currentUser.platformRoles).length > 0 ? (
                      (profileDetail?.platformRoles ?? currentUser.platformRoles).map((role) => (
                        <em
                          key={role}
                          className={`pf-tag${role === 'PLATFORM_ADMIN' ? ' admin' : role === 'ORG_ADMIN' ? ' org' : ''}`}
                        >
                          {PLATFORM_ROLE_META[role]?.label ?? role}
                        </em>
                      ))
                    ) : (
                      <em className="pf-tag plain">普通员工</em>
                    )}
                  </div>
                </div>
                <div className="pf-field">
                  <span>邮箱</span>
                  <b>{profileLoading ? '加载中…' : (profileDetail?.email || '—')}</b>
                </div>
                <div className="pf-field">
                  <span>加入时间</span>
                  <b>{profileLoading ? '加载中…' : formatDateTime(profileDetail?.createdAt)}</b>
                </div>
              </div>
              <button
                type="button"
                className="pf-logout"
                onClick={() => {
                  setProfileOpen(false);
                  logout();
                }}
              >
                退出登录
              </button>
            </div>
          </div>
        </header>

        <div className="timeline" aria-label="交付时间轴（点击或拖动日期筛选）">
          <div
            className={`ticks${dragRange ? ' ranging' : ''}${hasBand ? ' has-range' : ''}`}
            ref={ticksRef}
            aria-label="选择时间段筛选工作流"
            onPointerDown={onTicksPointerDown}
            onPointerMove={onTicksPointerMove}
            onPointerUp={onTicksPointerUp}
            onPointerCancel={onTicksPointerCancel}
          >
            {dayTicks.map((tick, index) => {
              const endpoint = rangeIdx != null && (index === rangeIdx.a || index === rangeIdx.b);
              const inside = rangeIdx != null && index > rangeIdx.a && index < rangeIdx.b;
              return (
                <button
                  type="button"
                  key={tick.key}
                  data-date={tick.date}
                  data-index={index}
                  className={`tick${tick.today ? ' now' : ''}${endpoint ? ' sel' : ''}${inside ? ' inr' : ''}`}
                  aria-pressed={rangeIdx != null && index >= rangeIdx.a && index <= rangeIdx.b}
                  onClick={(event) => onTickKeyboard(event, index)}
                >
                  {tick.today && <span className="nowbadge">今天</span>}
                  <span className="dot" style={{ background: tick.dotColor }} />
                  <span className="t">{tick.display}</span>
                </button>
              );
            })}
            <div
              className="trange"
              aria-hidden="true"
              style={band ? { left: band.left, width: band.width } : undefined}
            >
              <i className="band" />
              <i className="h l" />
              <i className="h r" />
              <span className="bdg">{band ? `${band.days} 天` : ''}</span>
            </div>
          </div>
          <div className="viewctl">
            <button
              type="button"
              className={`ibtn${paused ? ' on' : ''}`}
              data-tip={paused ? '继续动效' : '暂停动效'}
              aria-label={paused ? '继续动效' : '暂停动效'}
              onClick={() => setPaused((value) => !value)}
            >
              {paused ? <PlayCircleOutlined /> : <PauseCircleOutlined />}
            </button>
            <button
              type="button"
              className="ibtn"
              data-tip="适配画布"
              aria-label="适配画布"
              onClick={() => { fitFor(canvasSize, stageShift, stageWidth, stageHeight); toast('画布已适配视口'); }}
            >
              <FullscreenOutlined />
            </button>
            <button type="button" className="ibtn" data-tip="刷新数据" aria-label="刷新数据" onClick={onRefresh}>
              <ReloadOutlined />
            </button>
          </div>
        </div>

        <div className="bodyrow">
          <div className="workspace">
            <section
              className={`canvas${panning ? ' panning' : ''}`}
              ref={canvasRef}
              aria-label="员工工作流拓扑画布"
              onPointerDown={onCanvasPointerDown}
              onPointerMove={onCanvasPointerMove}
              onPointerUp={endPan}
              onPointerCancel={endPan}
            >
              <aside className="rail" aria-label="主导航">
                <button type="button" className="rbtn active" data-tip="工作流拓扑（当前页）" data-tip-placement="right" aria-label="工作流拓扑">
                  <span className="topology-icon"><AppstoreOutlined /></span>
                </button>
                <button type="button" className="rbtn" data-tip="需求收件箱" data-tip-placement="right" aria-label="需求收件箱" onClick={() => navigate('/requirements')}>
                  {pendingTriage > 0 && <span className="dot" />}
                  <span className="topology-icon"><InboxOutlined /></span>
                </button>
                <button type="button" className="rbtn" data-tip="项目与任务" data-tip-placement="right" aria-label="项目与任务" onClick={() => navigate('/projects')}>
                  <span className="topology-icon"><ProjectOutlined /></span>
                </button>
                <button type="button" className="rbtn" data-tip="成员与权限" data-tip-placement="right" aria-label="成员与权限" onClick={() => navigate('/org')}>
                  <span className="topology-icon"><TeamOutlined /></span>
                </button>
                <button type="button" className="rbtn" data-tip="审计与监控" data-tip-placement="right" aria-label="审计与监控" onClick={() => navigate('/audit')}>
                  <span className="topology-icon"><LineChartOutlined /></span>
                </button>
              </aside>

              <div className="searchdock" onClick={(event) => event.stopPropagation()}>
                <div className="searchbar">
                  <span className="topology-icon"><SearchOutlined /></span>
                  <input
                    id="canvasSearch"
                    ref={searchRef}
                    type="search"
                    value={query}
                    placeholder="搜索任务、成员、提交或 HR 流程…"
                    autoComplete="off"
                    aria-label="搜索拓扑节点"
                    onChange={(event) => setQuery(event.target.value)}
                  />
                  <span className="editpill">实时</span>
                </div>
                <div className="chiprow" id="filterChips">
                  {ZONES.map((zone) => (
                    <button
                      type="button"
                      key={zone.key}
                      className={`chip${zoneFilter === zone.key ? ' on' : ''}`}
                      onClick={() => pickZone(zone.key)}
                    >
                      {zone.key === 'all' ? `全部 ${lanes.reduce((sum, lane) => sum + lane.model.cards.length, 0)}` : zone.label}
                    </button>
                  ))}
                  <div className="taskchip">
                    <button
                      type="button"
                      className={`chip${taskOpen ? ' on' : ''}`}
                      disabled={tasks.length === 0}
                      data-tip="切换当前员工手上的任务"
                      onClick={() => setTaskOpen((open) => !open)}
                    >
                      任务 <b>{tasks.length}</b> <span className="chev">▾</span>
                    </button>
                    {taskOpen && (
                      <div className="task-pop" role="listbox" aria-label="切换任务">
                        {tasks.length === 0 && <div className="emp-empty">该员工暂无关联任务</div>}
                        {tasks.map((item) => (
                          <button
                            type="button"
                            key={item.id}
                            role="option"
                            aria-selected={item.id === taskId}
                            className={`task-opt${item.id === taskId ? ' on' : ''}`}
                            onClick={() => switchTask(item.id)}
                          >
                            <span className="tl">
                              <span>#{item.id} {item.title}</span>
                              <small>{item.projectName ?? ''}</small>
                              <i className={`st ${pillClass(item.status)}`}>{statusLabel(item.status)}</i>
                            </span>
                            <span className="ts2">
                              {statusLabel(item.status)} · 代码 {item.codeChanges.length} · 发布 {item.releases.length} · 参与 {item.participants.length} 人
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {timeRange && (
                    <button
                      type="button"
                      className="chip time on"
                      data-tip="点击清除时间筛选"
                      aria-label="清除时间筛选"
                      onClick={clearTimeRange}
                    >
                      时间 {rangeLabel} <span className="x">×</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className={`chip${showPermissionTopology ? ' on' : ''}`}
                    onClick={() => {
                      setShowPermissionTopology((value) => !value);
                      setDrill(null);
                      setDetail(null);
                      setActiveCard(null);
                    }}
                  >
                    岗位权限
                  </button>
                  <button type="button" className="chip reset" onClick={resetFilter}>
                    重置
                  </button>
                </div>
              </div>

              {drill && drillCrumb && (
                <div className="drillbar" onClick={(event) => event.stopPropagation()}>
                  <button type="button" className="back" onClick={goBack}>
                    <span className="topology-icon"><LeftOutlined /></span>
                    {drill.kind === 'commit' ? '返回代码变更' : '返回任务拓扑'}
                  </button>
                  <span className="crumb">{drillCrumb}</span>
                  <span className="lv">第 {drillDepth} 级下钻</span>
                </div>
              )}

              {timeRange && lanes.length > 0 && !drill && !currentTaskInRange && (
                <div className="timehint" role="status" onClick={(event) => event.stopPropagation()}>
                  <i />
                  当前任务在 {rangeLabel} 无动态
                  {visibleTasks.length > 0 ? ` · 下方 ${visibleTasks.length} 个任务有动态` : ' · 可拖动时间轴重选时段'}
                </div>
              )}
              {showIdentityView && workflow && idtLayout && (
                <div
                  className={`idt-wrap${idtPanning ? ' panning' : ''}`}
                  onPointerDown={onIdtPointerDown}
                  onPointerMove={onIdtPointerMove}
                  onPointerUp={endIdtPan}
                  onPointerCancel={endIdtPan}
                >
                  <div
                    className="idt-stage"
                    style={{
                      width: idtLayout.width,
                      height: idtLayout.height,
                      zoom: idtZoom,
                      transform: `translate(${idtOffset.x / idtZoom}px, ${idtOffset.y / idtZoom}px)`,
                    }}
                  >
                    <svg
                      className="idt-lines"
                      width={idtLayout.width}
                      height={idtLayout.height}
                      viewBox={`0 0 ${idtLayout.width} ${idtLayout.height}`}
                      aria-hidden="true"
                    >
                      {idtLayout.links.map((link, index) => (
                        <Fragment key={index}>
                          <path
                            className={`idt-link${link.main ? ' main' : ''}`}
                            d={link.d}
                          />
                          <circle className="wdot" r="2.6" fill={link.main ? '#2f6fed' : '#5f8fe8'}>
                            <animateMotion
                              dur={index % 2 === 0 ? '3.6s' : '4.4s'}
                              repeatCount="indefinite"
                              path={link.d}
                            />
                          </circle>
                        </Fragment>
                      ))}
                    </svg>
                    <div className="idt-root">
                      <div className="idt-root-card">
                        <span className="ci-av">{workflow.employee.name.slice(0, 1)}</span>
                        <div className="ci-name">
                          <b>{workflow.employee.name}</b>
                          <span>{workflow.employee.employeeNo} · {workflow.employee.title ?? '未设置岗位'} · {workflow.employee.department ?? '—'}</span>
                        </div>
                        <em className={`ci-status${workflow.employee.status === 'ACTIVE' ? '' : ' off'}`}>
                          {workflow.employee.status === 'ACTIVE' ? '在职' : '停用'}
                        </em>
                      </div>
                    </div>
                    {idtLayout.columns.map((col) => (
                      <Fragment key={col.key}>
                        {col.key === 'apps' && (
                          <>
                            <div
                              className="idt-hub"
                              style={{ left: col.hubX, top: IDT_HUB_TOP, width: col.hubW, height: IDT_HUB_H }}
                            >
                              <span className="idt-hub-icon"><InboxOutlined /></span>
                              <div>
                                <b>申请任务</b>
                                <span>{!identityTasksReady || identityTasksLoading ? '加载中…' : `${identityApps.length} 项发起申请`}</span>
                              </div>
                            </div>
                            {identityApps.length === 0 ? (
                              <div
                                className="idt-empty"
                                style={{ left: col.leafXs[0], top: IDT_LEAF_TOP, width: col.leafW, height: 54 }}
                              >
                                {!identityTasksReady || identityTasksLoading ? '加载中…' : '暂无申请任务'}
                              </div>
                            ) : col.projects.map((project) => (
                              <Fragment key={project.key}>
                                <div
                                  className="idt-project"
                                  style={{ left: project.x, top: IDT_PROJECT_TOP, width: project.w, height: IDT_PROJECT_H }}
                                >
                                  <span className="idt-project-icon"><ProjectOutlined /></span>
                                  <div className="idt-project-main">
                                    <b>{project.name}</b>
                                    <span>{project.team} · {project.count} 项申请</span>
                                  </div>
                                </div>
                                {project.tasks.map((item, index) => (
                                  <div
                                    key={item.id}
                                    className="idt-node idt-node-task"
                                    style={{
                                      left: project.taskXs[index],
                                      top: IDT_TASK_TOP,
                                      width: IDT_TASK_W,
                                      height: IDT_TASK_H,
                                    }}
                                  >
                                    <div className="idt-node-top">
                                      <IdtIcon visual={taskIconOf(item.status)} />
                                      <span className={`pill ${pillClass(item.status)}`}>{statusLabel(item.status)}</span>
                                      <em>#{item.id}</em>
                                    </div>
                                    <b>{item.title}</b>
                                    <span>{item.projectName ?? '未归属项目'}</span>
                                  </div>
                                ))}
                              </Fragment>
                            ))}
                          </>
                        )}
                        {col.key === 'approvals' && (
                          <>
                            <div
                              className="idt-hub"
                              style={{ left: col.hubX, top: IDT_HUB_TOP, width: col.hubW, height: IDT_HUB_H }}
                            >
                              <span className="idt-hub-icon idt-hub-icon-approve"><CheckOutlined /></span>
                              <div>
                                <b>审批任务</b>
                                <span>{!identityTasksReady || identityTasksLoading ? '加载中…' : `${identityApprovals.length} 项待审批任务`}</span>
                              </div>
                            </div>
                            {identityApprovals.length === 0 ? (
                              <div
                                className="idt-empty"
                                style={{ left: col.leafXs[0], top: IDT_LEAF_TOP, width: col.leafW, height: 54 }}
                              >
                                {!identityTasksReady || identityTasksLoading ? '加载中…' : '暂无审批任务'}
                              </div>
                            ) : identityApprovals.map((item, index) => (
                              <div
                                key={item.id}
                                className="idt-node idt-node-task"
                                style={{ left: col.leafXs[index], top: IDT_LEAF_TOP, width: col.leafW, height: IDT_TASK_H }}
                              >
                                <div className="idt-node-top">
                                  <IdtIcon visual={taskIconOf(item.status)} />
                                  <span className={`pill ${pillClass(item.status)}`}>{statusLabel(item.status)}</span>
                                  <em>#{item.id}</em>
                                </div>
                                <b>{item.title}</b>
                                <span>{item.projectName ?? '未归属项目'} · {item.assigneeName ?? '待领取'}</span>
                              </div>
                            ))}
                          </>
                        )}
                        {col.key === 'perm' && (
                          <>
                            <div
                              className="idt-hub"
                              style={{ left: col.hubX, top: IDT_HUB_TOP, width: col.hubW, height: IDT_HUB_H }}
                            >
                              <span className="idt-hub-icon idt-hub-icon-perm"><TeamOutlined /></span>
                              <div>
                                <b>岗位与权限</b>
                                <span>
                                  {workflow.employee.title ?? '普通员工'}
                                  {(workflow.employee.platformRoles ?? []).length > 0
                                    ? ` · ${(workflow.employee.platformRoles ?? []).length} 个平台角色`
                                    : ' · 基础权限'}
                                </span>
                              </div>
                            </div>
                            {col.permGroups.map((group) => (
                              <Fragment key={group.key}>
                                <div
                                  className={`idt-project idt-project-perm${group.kind === 'role' ? ' role' : ''}`}
                                  style={{ left: group.x, top: IDT_PROJECT_TOP, width: group.w, height: IDT_PROJECT_H }}
                                >
                                  <span className="idt-project-icon">
                                    {group.kind === 'job' ? <UserOutlined /> : <SafetyCertificateOutlined />}
                                  </span>
                                  <div className="idt-project-main">
                                    <b>{group.name}</b>
                                    <span>{group.sub}</span>
                                  </div>
                                </div>
                                {group.cards.map((card, index) => (
                                  <div
                                    key={`${group.key}-${card.label}`}
                                    className="idt-node idt-node-perm"
                                    style={{
                                      left: group.leafXs[index],
                                      top: IDT_TASK_TOP,
                                      width: group.leafW,
                                      height: IDT_PERM_H,
                                    }}
                                  >
                                    <div className="idt-node-top">
                                      <IdtIcon visual={permIconOf(card.label, card.allowed)} />
                                      <span className={`idt-perm-flag ${card.allowed ? 'allow' : 'deny'}`}>
                                        {card.allowed ? '已开通' : '未开通'}
                                      </span>
                                    </div>
                                    <b>{card.label}</b>
                                  </div>
                                ))}
                              </Fragment>
                            ))}
                          </>
                        )}
                      </Fragment>
                    ))}
                  </div>
                  {showPermissionTopology && (
                    <button
                      type="button"
                      className="idt-back"
                      onClick={() => setShowPermissionTopology(false)}
                    >
                      <LeftOutlined /> 返回任务拓扑
                    </button>
                  )}
                </div>
              )}

              <div
                className="stage"
                style={{
                  display: showIdentityView ? 'none' : undefined,
                  width: stageWidth,
                  height: stageHeight,
                  marginLeft: -stageWidth / 2,
                  marginTop: -stageHeight / 2,
                  transform: `translate(${offset.x}px, ${offset.y + stageShift}px) scale(${zoom})`,
                  visibility: lanes.length > 0 ? 'visible' : 'hidden',
                }}
              >
                {lanes.map((lane) => (
                  <div className={`lane${showSelectedTabs ? ' shared' : ''}`} key={lane.key} style={{ left: lane.left, top: laneTop, width: stageWidth, height: stageHeight }}>
                    {lane.model.regions.map((region) => (
                      <div
                        className={`region${region.tab ? '' : ' no-tab'}`}
                        data-zone={region.zone}
                        key={region.zone}
                        style={{ left: region.left, top: region.top, width: region.width, height: region.height }}
                      >
                        {region.tab && <span className="rtab">{region.tab}</span>}
                        <span className="rname">{region.name}</span>
                        {region.sub && <span className="rsub">{region.sub}</span>}
                      </div>
                    ))}

                    {lane.model.cards.map((card) => {
                      const cardTaskId = card.taskId ?? lane.taskId;
                      const activeKey = `${cardTaskId}:${card.id}`;
                      const dim = dimCard(card);
                      const classes = [
                        'tcard',
                        card.className ?? '',
                        card.tone ?? '',
                        card.drill ? 'has-drill' : '',
                        dim ? 'dim' : '',
                        activeCard === activeKey ? 'sel' : '',
                      ].filter(Boolean).join(' ');
                      return (
                        <div
                          key={card.id}
                          role="button"
                          tabIndex={0}
                          data-card={card.id}
                          data-zone={card.zone}
                          aria-label={`${card.title}，${card.sub}`}
                          className={classes}
                          style={card.style}
                          onClick={() => onCardClick(card, cardTaskId)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              onCardClick(card, cardTaskId);
                            }
                          }}
                        >
                          <span className="plus">
                            <span className="topology-icon">{card.icon}</span>
                          </span>
                          <div className="body">
                            <div className="tt">{card.title}</div>
                            <div className="ts">{card.sub}</div>
                            {card.metric && (
                              <div className="kbps">
                                {card.metric.value}
                                {card.metric.unit ? <> <span>{card.metric.unit}</span></> : null}
                              </div>
                            )}
                            {card.tags && card.tags.length > 0 && (
                              <div className="tags">
                                {card.tags.map((tag) => <i key={tag}>{tag}</i>)}
                              </div>
                            )}
                          </div>
                          {card.drill && (
                            <button
                              type="button"
                              className="mini"
                              onClick={(event) => {
                                event.stopPropagation();
                                doDrill(card.drill!, cardTaskId ?? undefined);
                              }}
                            >
                              下钻
                              <svg className="mini-chev" viewBox="0 0 12 12" aria-hidden="true">
                                <path d="M4.4 2.6 7.9 6l-3.5 3.4" />
                              </svg>
                            </button>
                          )}
                        </div>
                      );
                    })}

                    <svg className="wires" viewBox={`0 0 ${stageWidth} ${stageHeight}`} style={{ width: stageWidth, height: stageHeight }} aria-hidden="true">
                      {lane.model.wires.map((wire, index) => (
                        <path
                          key={index}
                          className={`wire${wire.blue ? ' blue' : ''}${wire.thin ? ' thin' : ''}`}
                          d={wire.d}
                        />
                      ))}
                      {lane.model.dots.map((path, index) => (
                        <circle key={path} className="wdot" r="2.6" fill={index === 0 ? '#2f6fed' : '#5f8fe8'}>
                          <animateMotion dur={index === 0 ? '3.6s' : '4.4s'} repeatCount="indefinite" path={path} />
                        </circle>
                      ))}
                    </svg>
                    <svg className="wires labels" viewBox={`0 0 ${stageWidth} ${stageHeight}`} style={{ width: stageWidth, height: stageHeight }} aria-hidden="true">
                      {lane.model.labels.map((label) => (
                        <text key={label.text} className={`wlabel${label.blue ? ' b' : ''}`} x={label.x} y={label.y}>
                          {label.text}
                        </text>
                      ))}
                    </svg>

                    {lane.model.shield && (
                      <button
                        type="button"
                        className="shield"
                        data-card="shield"
                        style={{ left: lane.model.shield.left, top: lane.model.shield.top }}
                        aria-label={lane.model.shield.label}
                        onClick={() => {
                          setActiveCard(`${lane.taskId ?? 'shared'}:shield`);
                          setDetailTaskId(lane.taskId);
                          setDetail(lane.model.shield!.target);
                        }}
                      >
                        <span className="glow" />
                        <span className="topology-icon">{lane.model.shield.icon}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {loading && (
                <div className="stage-loading" aria-live="polite">
                  <span className="spin" />
                  正在从 PostgreSQL 读取员工工作流…
                </div>
              )}

              {!loading && !showIdentityView && workflow && lanes.length === 0 && (
                <div className="stage-loading">
                  <ApartmentOutlined style={{ fontSize: 28, color: '#9db8cf' }} />
                  <div>{workflow.employee.name} 暂未参与任何任务</div>
                  <button type="button" className="mini-btn" onClick={() => doDrill({ kind: 'hr' })}>
                    查看 HR 流程拓扑
                  </button>
                </div>
              )}

              <div className="minimap" onClick={(event) => event.stopPropagation()}>
                <div className="mm" aria-label="点击定位视口" onClick={onMinimapClick}>
                  <div className="mm-stage" style={{ aspectRatio: `${stageWidth} / ${stageHeight}` }}>
                    {lanes.map((lane) => (
                      <i
                        key={`bg-${lane.key}`}
                        className="mlane"
                        style={{
                          left: `${(lane.left / stageWidth) * 100}%`,
                          top: `${(laneTop / stageHeight) * 100}%`,
                          width: '100%',
                          height: '100%',
                        }}
                      />
                    ))}
                    {lanes.flatMap((lane) => lane.model.regions.map((region) => (
                      <i
                        key={`${lane.key}-r-${region.zone}`}
                        className="mreg"
                        style={{
                          left: `${((lane.left + region.left) / stageWidth) * 100}%`,
                          top: `${((laneTop + region.top) / stageHeight) * 100}%`,
                          width: `${(region.width / stageWidth) * 100}%`,
                          height: `${(region.height / stageHeight) * 100}%`,
                        }}
                      />
                    )))}
                    {lanes.flatMap((lane) => lane.model.cards.map((card) => {
                      const { left, top, width, height } = card.style;
                      if (typeof left !== 'number' || typeof top !== 'number' || typeof width !== 'number' || typeof height !== 'number') return null;
                      const cls = [
                        'mcard',
                        card.tone ?? '',
                        dimCard(card) ? 'dim' : '',
                        activeCard === `${card.taskId ?? lane.taskId}:${card.id}` ? 'sel' : '',
                      ].filter(Boolean).join(' ');
                      return (
                        <b
                          key={`${lane.key}-c-${card.id}`}
                          className={cls}
                          style={{
                            left: `${((lane.left + left) / stageWidth) * 100}%`,
                            top: `${((laneTop + top) / stageHeight) * 100}%`,
                            width: `${(width / stageWidth) * 100}%`,
                            height: `${(height / stageHeight) * 100}%`,
                          }}
                        />
                      );
                    }))}
                    {lanes.map((lane) => lane.model.shield && (
                      <span
                        key={`${lane.key}-s`}
                        className="mshield"
                        style={{
                          left: `${((lane.left + lane.model.shield.left + 27) / stageWidth) * 100}%`,
                          top: `${((laneTop + lane.model.shield.top + 27) / stageHeight) * 100}%`,
                        }}
                      />
                    ))}
                    <span
                      className="vp"
                      style={{ left: `${viewport.left}%`, top: `${viewport.top}%`, width: `${viewport.width}%`, height: `${viewport.height}%` }}
                    />
                  </div>
                </div>
                <div className="zrow">
                  <button type="button" aria-label="缩小" onClick={() => (showIdentityView ? identityZoomBy(0.9) : zoomBy(0.9))}>−</button>
                  <span>{Math.round((showIdentityView ? idtZoom : zoom) * 100)}%</span>
                  <button type="button" aria-label="放大" onClick={() => (showIdentityView ? identityZoomBy(1.1) : zoomBy(1.1))}>+</button>
                </div>
              </div>

              <div className="canvas-note">
                <i />
                <span>实时同步 · {syncAt ? dayjs(syncAt).format('HH:mm:ss') : '刚刚'}</span>
              </div>
            </section>

            <div className={`dockwrap${dockCollapsed ? ' collapsed' : ''}`}>
              <button
                type="button"
                className="dock-handle"
                aria-label={dockCollapsed ? '展开底部面板' : '收起底部面板'}
                onClick={() => setDockCollapsed((value) => !value)}
              >
                <svg className="notch" viewBox="0 0 132 20" aria-hidden="true">
                  <path className="notch-fill" d="M0 0 C10 1 14 20 36 20 L96 20 C118 20 122 1 132 0 Z" />
                </svg>
                <span className="chev"><DownOutlined /></span>
              </button>
              <div className="dock">
                <section className="panel dockcard" aria-label="需求吞吐与交付概览">
                  <div className="half chartcard" aria-label="需求吞吐">
                    <div className="panel-head">
                      <div className="ttl">
                        <span className="topology-icon"><LineChartOutlined /></span>
                        需求吞吐
                        <span className="meta">近 10 天 · 按创建日期 · 实时</span>
                      </div>
                      <div className="tools">
                        <button type="button" data-tip="刷新图表" onClick={onRefresh}><ReloadOutlined /></button>
                      </div>
                    </div>
                    <div className="chartbody">
                      <div className="cstats">
                        <span className="cs"><i style={{ background: '#ec5a8a' }} />紧急 <b>{chart.totals.urgent}</b></span>
                        <span className="cs"><i style={{ background: '#f5a13d' }} />高优 <b>{chart.totals.high}</b></span>
                        <span className="cs"><i style={{ background: '#2f7fe0' }} />常规 <b>{chart.totals.normal}</b></span>
                        <span className="cs" style={{ marginLeft: 'auto' }}>合计 <b>{chart.totals.urgent + chart.totals.high + chart.totals.normal}</b></span>
                      </div>
                      <div className="cchart">
                        <div className="yaxis">
                          {chart.yTicks.map((value) => <span key={value}>{value}</span>)}
                        </div>
                        <div className="plot" ref={plotRef}>
                          <div className="glines"><i /><i /><i /><i /><i /></div>
                          <div
                            className={`bars${chartLoading ? ' loading' : ''}`}
                            onMouseLeave={() => setBarTip(null)}
                          >
                            {chart.buckets.map((bucket, index) => {
                              const off = !!timeRange && !(bucket.key >= timeRange.start && bucket.key <= timeRange.end);
                              return (
                                <div className={`cb${off ? ' off' : ''}`} key={bucket.key} data-date={bucket.date}>
                                  {PRIORITIES.map((key) => {
                                    const count = bucket[key];
                                    if (count <= 0) return null;
                                    const meta = PRIORITY_META[key];
                                    const selected = barTip != null && barTip.index === index && barTip.key === key;
                                    return (
                                      <button
                                        type="button"
                                        key={key}
                                        className={`sg ${meta.cls}${selected ? ' on' : ''}`}
                                        style={{ height: `${(count / chart.maxY) * 100}%` }}
                                        aria-label={`${bucket.date} ${meta.label} ${count} 个需求`}
                                        aria-describedby={selected ? 'throughput-tip' : undefined}
                                        onMouseEnter={() => {
                                          setTipPos(null);
                                          setBarTip({ index, key });
                                        }}
                                        onMouseLeave={() => {
                                          setBarTip((current) => (
                                            current != null && current.index === index && current.key === key ? null : current
                                          ));
                                        }}
                                        onFocus={() => {
                                          setTipPos(null);
                                          setBarTip({ index, key });
                                        }}
                                        onBlur={() => {
                                          setBarTip((current) => (
                                            current != null && current.index === index && current.key === key ? null : current
                                          ));
                                        }}
                                      />
                                    );
                                  })}
                                </div>
                              );
                            })}
                          </div>
                          {barTip && tipBucket && tipCount > 0 && (
                            <>
                              <i
                                className="cguide"
                                aria-hidden="true"
                                style={{
                                  left: tipPos ? `${tipPos.lineX}px` : 0,
                                  visibility: tipPos ? 'visible' : 'hidden',
                                }}
                              />
                              <div
                                className={`ctip${tipPos?.side === 'left' ? ' left' : ''}`}
                                id="throughput-tip"
                                role="tooltip"
                                ref={tipRef}
                                style={{
                                  left: tipPos ? `${tipPos.left}px` : 0,
                                  top: tipPos ? `${tipPos.top}px` : 0,
                                  visibility: tipPos ? 'visible' : 'hidden',
                                }}
                              >
                                <div className="w">
                                  <i style={{ background: PRIORITY_META[barTip.key].color }} />
                                  <span>{tipBucket.date} · {PRIORITY_META[barTip.key].label}</span>
                                </div>
                                <div className="big">
                                  <b>{tipCount}</b>
                                  <span className="unit">个需求</span>
                                  <span className="share">占当日 {tipPct}%</span>
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="xaxis">
                        {chart.buckets.map((bucket) => <span key={bucket.date}>{bucket.date}</span>)}
                      </div>
                    </div>
                  </div>

                  <div className="half tablecard" aria-label="交付概览">
                    <div className="panel-head">
                      <div className="ttl">
                        <span className="topology-icon"><DatabaseOutlined /></span>
                        交付概览
                        <span className="meta">
                          {timeRange ? `筛选后 ${visibleTasks.length} / ${tasks.length} 个关联任务` : `${tasks.length} 个关联任务`} · 实时
                        </span>
                      </div>
                      <div className="tools">
                        <div className="dock-pager" aria-label="交付概览分页">
                          <button
                            type="button"
                            aria-label="上一页"
                            disabled={safeDockPage <= 0}
                            onClick={() => setDockPage(Math.max(0, safeDockPage - 1))}
                          >
                            <LeftOutlined />
                          </button>
                          <span className="pg">
                            第 <b>{visibleTasks.length === 0 ? 0 : safeDockPage + 1}</b> / {dockPageCount} 页
                          </span>
                          <button
                            type="button"
                            aria-label="下一页"
                            disabled={safeDockPage >= dockPageCount - 1}
                            onClick={() => setDockPage(Math.min(dockPageCount - 1, safeDockPage + 1))}
                          >
                            <RightOutlined />
                          </button>
                        </div>
                        <button type="button" data-tip="刷新" onClick={onRefresh}><ReloadOutlined /></button>
                      </div>
                    </div>
                    <div className="tablescroll">
                      <table className="svc">
                        <thead>
                          <tr>
                            <th style={{ width: 24 }} />
                            <th>任务</th>
                            <th>状态</th>
                            <th style={{ textAlign: 'right' }}>参与</th>
                            <th>变更</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleTasks.length === 0 && (
                            <tr>
                              <td colSpan={5} style={{ textAlign: 'center', color: 'var(--ink3)', padding: '18px 0' }}>
                                {timeRange ? `所选时间段（${rangeLabel}）内暂无任务动态` : '暂无关联任务'}
                              </td>
                            </tr>
                          )}
                          {dockTasks.map((item) => {
                            const checked = selectedTaskIds.includes(item.id);
                            return (
                              <tr
                                key={item.id}
                                data-task={item.id}
                                className={`${item.id === taskId ? 'on' : ''}${checked ? ' checked' : ''}`}
                                onClick={() => selectTask(item.id)}
                              >
                                <td>
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={checked}
                                    aria-label={`选择任务 ${item.title}`}
                                    className={`ck${checked ? ' on' : ''}`}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      toggleTaskSelected(item.id);
                                    }}
                                  >
                                    {checked && <CheckOutlined />}
                                  </button>
                                </td>
                                <td>
                                  <div className="nm">{item.title}</div>
                                  <div className="ep" style={{ marginTop: 2 }}>
                                    #{item.id} · {item.projectName ?? '未归属'} · {item.assignee?.name ?? '待分派'}
                                  </div>
                                </td>
                                <td><span className={`pill ${pillClass(item.status)}`}>{statusLabel(item.status)}</span></td>
                                <td style={{ textAlign: 'right' }}>{item.participants.length} 人</td>
                                <td>{item.codeChanges.length} 次</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={`overlay${detail ? ' open' : ''}`} onClick={closeDetail} />
      <WorkflowNodeDrawer
        target={detail}
        ctx={{
          employee: workflow?.employee ?? {
            id: currentUser.employeeId,
            employeeNo: currentUser.employeeNo,
            name: currentUser.name,
            title: currentUser.title,
            department: currentUser.departmentName,
            status: 'ACTIVE',
          },
          workflow,
          task: detailTask,
          bundle: detailBundle,
          projects,
          admin: isAdmin,
          canRegisterCode: detailCanRegisterCode,
          canRegisterRelease: detailCanRegisterRelease,
        }}
        onClose={closeDetail}
        onTarget={(next) => {
          setDetail(next);
          setActiveCard(null);
        }}
        onDrill={(next) => doDrill(next, detailTask?.id)}
        onOpenEmployee={chooseEmployee}
        onSaved={() => {
          setRefreshTick((value) => value + 1);
        }}
        toast={toast}
      />

      <div className="toasts" aria-live="polite">
        {toasts.map((item) => (
          <div className="toast" key={item.id}>
            <span className="ti"><CheckOutlined /></span>
            {item.text}
          </div>
        ))}
      </div>
    </div>
  );
}