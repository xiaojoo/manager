import { createElement } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import {
  ApartmentOutlined,
  BarChartOutlined,
  BranchesOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CodeOutlined,
  DeploymentUnitOutlined,
  FileTextOutlined,
  IdcardOutlined,
  MessageOutlined,
  ProjectOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  SolutionOutlined,
  SyncOutlined,
  TeamOutlined,
  UserOutlined,
  HistoryOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import type {
  CodeChangeNode,
  EmployeeWorkflowTopologyResponse,
  EvaluationBundleResponse,
  HrWorkflowEventNode,
  ReleaseNode,
  WorkflowPersonNode,
  WorkflowStageNode,
  WorkflowTaskNode,
} from '../api/types';
import { PRIORITY_META, STATUS_META } from '../ui/meta';

/* es-lint-disable @typescript-eslint/no-explicit-any */
const ic = (component: any) => createElement(component) as ReactNode;

export const STAGE_WIDTH = 1300;
export const STAGE_HEIGHT = 560;

export type DrillState =
  | { kind: 'code-list' }
  | { kind: 'commit'; changeId: number }
  | { kind: 'test' }
  | { kind: 'release'; releaseId?: number }
  | { kind: 'hr' };

export type PersonRoleKey = 'requester' | 'owner' | 'assignee' | 'tester' | 'participant';

export type NodeTarget =
  | { kind: 'person'; person: WorkflowPersonNode | null; role: string }
  | { kind: 'project' }
  | { kind: 'task' }
  | { kind: 'participants' }
  | { kind: 'codeList' }
  | { kind: 'code'; changeId: number }
  | { kind: 'file'; changeId: number; path: string }
  | { kind: 'test'; recordId?: number | null }
  | { kind: 'release'; releaseId?: number | null }
  | { kind: 'feedback' }
  | { kind: 'stages'; stageRecordId?: number | null }
  | { kind: 'hrSummary' }
  | { kind: 'hrEvent'; eventKey: string }
  | { kind: 'evaluation' }
  | { kind: 'checklist'; itemId: number }
  | { kind: 'patch'; changeId: number; path?: string };

export type CardTone = 'green' | 'warn' | 'pink' | 'pending';

export interface RegionSpec {
  zone: string;
  tab?: string;
  name: string;
  sub?: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CardSpec {
  id: string;
  zone: string;
  title: string;
  sub: string;
  icon: ReactNode;
  style: CSSProperties;
  className?: string;
  metric?: { value: string; unit: string };
  tags?: string[];
  drill?: DrillState;
  target: NodeTarget;
  tone?: CardTone;
  tip?: string;
  /** 该节点涉及的真实发生时间；时间筛选开启时，所有时间都不在范围内则置灰 */
  dates?: Array<string | null | undefined>;
  /** 卡片所属任务；多任务共享拓扑中用于把详情与下钻关联到正确任务 */
  taskId?: number | null;
}

export interface WireSpec {
  d: string;
  blue?: boolean;
  thin?: boolean;
}

export interface WireLabel {
  text: string;
  x: number;
  y: number;
  blue?: boolean;
}

export interface ShieldSpec {
  left: number;
  top: number;
  icon: ReactNode;
  label: string;
  target: NodeTarget;
}

export interface CanvasModel {
  key: string;
  regions: RegionSpec[];
  cards: CardSpec[];
  wires: WireSpec[];
  labels: WireLabel[];
  dots: string[];
  shield?: ShieldSpec;
  /** 画布尺寸（横向流水线等自定义画布按内容自适应；缺省使用 STAGE_WIDTH / STAGE_HEIGHT） */
  width?: number;
  height?: number;
}

export interface BuildContext {
  task: WorkflowTaskNode | null;
  bundle: EvaluationBundleResponse | null;
  hrEvents: HrWorkflowEventNode[];
  employee: EmployeeWorkflowTopologyResponse['employee'];
  changeId?: number;
  releaseId?: number | null;
}

const day = (value?: string | null) => (value ? dayjs(value).format('MM/DD') : '—');
const full = (value?: string | null) => (value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '—');
const sha8 = (sha?: string | null) => (sha ?? '').slice(0, 8);
const num = (value: number) => String(value);
const ds = (...values: Array<string | null | undefined>): string[] => values.filter((value): value is string => !!value);

/** 任务涉及的全部真实发生时间（用于时间轴筛选：任意事件落在所选时间段即视为有动态）。 */
export function taskActivityDates(task: WorkflowTaskNode): string[] {
  return ds(
    task.createdAt,
    ...task.stages.map((stage) => stage.occurredAt),
    ...task.codeChanges.map((change) => change.occurredAt),
    ...task.releases.map((release) => release.releasedAt),
  );
}

export function curve(x1: number, y1: number, x2: number, y2: number): string {
  // 对称中点控制柄：两端水平切线，形成圆润的 S 形圆弧连线，不再因横向间距小而交叉回折
  const mx = (x1 + x2) / 2;
  return `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`;
}

function box(left: number, top: number, width: number, height: number): CSSProperties {
  return { left, top, width, height };
}

export function statusLabel(status: string): string {
  return STATUS_META[status as keyof typeof STATUS_META]?.label ?? status;
}

export function priorityLabel(priority: string): string {
  return PRIORITY_META[priority as keyof typeof PRIORITY_META]?.label ?? priority;
}

const CHANGE_STATUS: Record<string, string> = {
  IN_PROGRESS: '开发中',
  READY: '待评审',
  REVIEW: '评审中',
  MERGED: '已合并',
};
const CODE_STATE_LABEL = (status: string) => CHANGE_STATUS[status] ?? status;

const HR_STATUS: Record<string, string> = {
  COMPLETED: '已完成',
  PENDING: '待处理',
  IN_PROGRESS: '进行中',
  REJECTED: '已驳回',
};
export const hrStatusLabel = (status: string) => HR_STATUS[status] ?? status;

export const isIssueOrDone = (status: string) => status === 'DONE' || status === 'REWORK' || status === 'REJECTED';

function personFromTask(task: WorkflowTaskNode, name: string | null | undefined, role: string): NodeTarget {
  const matched = task.participants.find((p) => p.name === name) ?? null;
  return { kind: 'person', person: matched, role };
}

function latestTestStage(task: WorkflowTaskNode): WorkflowStageNode | undefined {
  return [...task.stages].reverse().find((stage) => stage.key === 'TEST');
}

const testTone = (stage: WorkflowStageNode | undefined): CardTone | undefined => {
  if (!stage) return 'pending';
  return stage.state === 'rework' ? 'warn' : 'green';
};

function baseRegions(canvas: Pick<CanvasModel, 'regions'>): RegionSpec[] {
  return canvas.regions;
}

/**
 * 一级拓扑：员工手上某一项任务的端到端工作流。
 * 任务发起（发起者 / 业务负责人 / 所属项目）→ 任务核心 → 交付执行 → 测试验收 → 最终发布 → HR 流程与交付动态。
 */
export function buildTaskCanvas(ctx: BuildContext): CanvasModel | null {
  const { task, bundle, hrEvents } = ctx;
  if (!task) return null;
  const regions: RegionSpec[] = [
    { zone: 'origin', tab: '1', name: '任务发起', sub: 'HR 流程 · 提出人 · 业务负责人 · 所属项目', left: 10, top: 96, width: 300, height: 400 },
    { zone: 'execute', tab: '2', name: '交付执行', sub: '任务核心 · 执行人 · 协作参与者 · 代码变更', left: 380, top: 12, width: 545, height: 380 },
    { zone: 'delivery', tab: '3', name: '测试 · 发布', sub: '验收人 · 发布人 · 交付反馈', left: 965, top: 30, width: 320, height: 480 },
    { zone: 'flow', tab: '4', name: '流程与组织', sub: '交付动态', left: 380, top: 425, width: 545, height: 120 },
  ];

  const latestTest = latestTestStage(task);
  const testRounds = task.stages.filter((stage) => stage.key === 'TEST').length;
  const latestChange = task.codeChanges[0];
  const latestRelease = task.releases[0];
  const feedback = bundle?.feedback ?? null;
  const latestHr = hrEvents[0];
  const timedStages = task.stages.filter((stage) => !!stage.occurredAt);
  const latestStage = timedStages[timedStages.length - 1];
  const others = task.participants.filter((p) => p.id !== task.assignee?.id);
  const sLabel = statusLabel(task.status);
  const activityDates = taskActivityDates(task);
  const codeDates = task.codeChanges.map((change) => change.occurredAt);
  const releaseDates = task.releases.map((release) => release.releasedAt);
  const testDates = task.stages.filter((stage) => stage.key === 'TEST').map((stage) => stage.occurredAt);
  const feedbackDates = ds(
    ...task.stages.filter((stage) => stage.key === 'FEEDBACK_SUBMITTED').map((stage) => stage.occurredAt),
    bundle?.feedback?.createdAt,
  );

  const cards: CardSpec[] = [];

  /* ---------- 1. 任务发起 ---------- */
  cards.push({
    id: 'hr',
    zone: 'origin',
    title: `HR 流程 · ${hrEvents.length} 条`,
    sub: latestHr ? `${latestHr.title} · ${hrStatusLabel(latestHr.status)}` : '暂无 HR 流程记录',
    icon: ic(TeamOutlined),
    style: box(26, 152, 268, 62),
    className: 'sm',
    drill: { kind: 'hr' },
    target: { kind: 'hrSummary' },
    dates: hrEvents.map((event) => event.occurredAt),
  });
  cards.push({
    id: 'requester',
    zone: 'origin',
    title: `发起者 · ${task.requester?.name ?? '未记录'}`,
    sub: task.requester ? `${task.requester.title ?? '员工'} · ${day(task.createdAt)} 发起` : '暂无发起人记录',
    icon: ic(FileTextOutlined),
    style: box(26, 238, 268, 68),
    tone: task.requester ? undefined : 'pending',
    target: { kind: 'person', person: task.requester, role: '发起者' },
    dates: ds(task.createdAt),
  });
  cards.push({
    id: 'owner',
    zone: 'origin',
    title: `业务负责人 · ${task.businessOwner?.name ?? '未指定'}`,
    sub: task.businessOwner ? `${task.businessOwner.title ?? '员工'} · 业务口径` : '未指定业务负责人',
    icon: ic(UserOutlined),
    style: box(26, 318, 268, 68),
    tone: task.businessOwner ? undefined : 'pending',
    target: { kind: 'person', person: task.businessOwner, role: '业务负责人' },
  });
  cards.push({
    id: 'project',
    zone: 'origin',
    title: `项目 · ${task.projectName ?? '未归属'} `,
    sub: `${task.projectCode ?? '—'} · 任务 #${task.id}`,
    icon: ic(ProjectOutlined),
    style: box(26, 398, 268, 68),
    target: { kind: 'project' },
  });

  /* ---------- 2. 交付执行 ---------- */
  cards.push({
    id: 'task',
    zone: 'execute',
    title: task.title,
    sub: `${task.projectName ?? '未归属项目'} · #${task.id} · ${priorityLabel(task.priority)}优先级 · ${sLabel}`,
    icon: ic(ApartmentOutlined),
    style: box(487, 78, 330, 150),
    className: 'big',
    metric: { value: num(task.spentHours), unit: 'h 登记工时' },
    tags: [sLabel, `${task.codeChanges.length} 次提交`, `${task.releases.length} 次发布`],
    target: { kind: 'task' },
    tip: task.title,
    dates: activityDates,
  });
  cards.push({
    id: 'assignee',
    zone: 'execute',
    title: `执行人 · ${task.assignee?.name ?? '待分派'}`,
    sub: task.assignee ? (task.assignee.title ?? '执行人') : '等待分派执行人',
    icon: ic(UserOutlined),
    style: box(394, 258, 160, 86),
    className: 'sm',
    tone: task.assignee ? undefined : 'pending',
    target: task.assignee
      ? { kind: 'person', person: task.assignee, role: '当前执行人' }
      : { kind: 'stages' },
  });
  cards.push({
    id: 'participants',
    zone: 'execute',
    title: `参与者 · ${task.participants.length} 人`,
    sub: others.length > 0 ? others.map((p) => p.name).join('、') : '暂无其他参与者',
    icon: ic(TeamOutlined),
    style: box(566, 258, 160, 86),
    className: 'sm',
    target: { kind: 'participants' },
    tip: task.participants.map((p) => `${p.name}（${p.role}）`).join('、'),
  });
  cards.push({
    id: 'code',
    zone: 'execute',
    title: `代码变更 · ${task.codeChanges.length}`,
    sub: latestChange
      ? `${sha8(latestChange.commitSha)} · ${latestChange.changedFiles} 文件 +${latestChange.insertedLines} −${latestChange.deletedLines}`
      : '暂无代码提交',
    icon: ic(CodeOutlined),
    style: box(738, 258, 176, 86),
    className: 'sm',
    tone: latestChange ? undefined : 'pending',
    drill: { kind: 'code-list' },
    target: { kind: 'codeList' },
    tip: latestChange ? `${sha8(latestChange.commitSha)} · ${latestChange.title}` : '暂无代码提交',
    dates: codeDates,
  });

  /* ---------- 3. 测试 · 发布 ---------- */
  cards.push({
    id: 'test',
    zone: 'delivery',
    title: `测试 / 验收 · ${latestTest?.actorName ?? task.tester?.name ?? '待验收'}`,
    sub: latestTest
      ? `${latestTest.label} · ${latestTest.detail ?? ''}`
      : task.status === 'IN_REVIEW'
        ? '已提交验收，等待验收人评审'
        : '暂无验收记录',
    icon: ic(SafetyCertificateOutlined),
    style: box(985, 100, 280, 96),
    className: 'railed',
    metric: { value: num(testRounds), unit: '轮验收' },
    tone: testTone(latestTest),
    drill: { kind: 'test' },
    target: { kind: 'test', recordId: latestTest?.recordId ?? null },
    dates: testDates,
  });
  cards.push({
    id: 'release',
    zone: 'delivery',
    title: latestRelease ? `最终发布 · ${latestRelease.releaseTag}` : '最终发布 · 未发布',
    sub: latestRelease
      ? `${latestRelease.publisherName} · ${latestRelease.environment} · ${day(latestRelease.releasedAt)}`
      : task.status === 'DONE'
        ? '验收通过，尚未登记发布'
        : `当前${sLabel}，暂无发布记录`,
    icon: ic(RocketOutlined),
    style: box(985, 214, 280, 88),
    className: 'railed',
    metric: { value: latestRelease ? day(latestRelease.releasedAt) : '—', unit: latestRelease ? '发布' : '未发布' },
    tone: latestRelease ? 'green' : 'pending',
    drill: task.releases.length > 0 ? { kind: 'release', releaseId: latestRelease.id } : undefined,
    target: { kind: 'release', releaseId: latestRelease?.id ?? null },
    dates: releaseDates,
  });
  cards.push({
    id: 'feedback',
    zone: 'delivery',
    title: feedback
      ? `交付反馈 · 满意 ${feedback.satisfactionScore} / 及时 ${feedback.timelinessScore}`
      : '交付反馈 · 暂无',
    sub: feedback
      ? (feedback.commentText ?? `${feedback.requesterName} 已完成评价`)
      : task.status === 'DONE'
        ? '等待提出人反馈'
        : '验收完成后可反馈',
    icon: ic(MessageOutlined),
    style: box(985, 320, 280, 88),
    className: 'railed',
    metric: feedback
      ? { value: `${feedback.satisfactionScore}★`, unit: '满意度' }
      : { value: '—', unit: '待反馈' },
    tone: feedback ? undefined : 'pending',
    target: { kind: 'feedback' },
    dates: feedbackDates,
  });

  /* ---------- 4. 流程与组织 ---------- */
  cards.push({
    id: 'stages',
    zone: 'flow',
    title: `交付动态 · ${timedStages.length} 步`,
    sub: latestStage ? `${latestStage.label} · ${latestStage.actorName ?? '系统'}` : '暂无交付动态',
    icon: ic(HistoryOutlined),
    style: box(528, 472, 248, 58),
    className: 'sm',
    target: { kind: 'stages' },
    dates: timedStages.map((stage) => stage.occurredAt),
  });

  const taskWires: WireSpec[] = [
    { d: 'M294 272 C312 272 312 232 324 236' },
    { d: 'M294 352 C308 352 314 252 324 250' },
    { d: 'M294 432 C312 432 312 264 324 258' },
    { d: 'M378 246 C414 246 446 186 487 168', blue: true },
    { d: 'M817 150 C860 150 916 132 985 148', blue: true },
    { d: 'M817 186 C870 206 930 242 985 256' },
    { d: 'M817 205 C872 240 930 322 985 362', thin: true },
    { d: 'M160 214 V238', blue: true },
    { d: 'M690 228 C740 330 652 392 652 472', thin: true },
    { d: 'M1125 196 V320', thin: true },
  ];
  return {
    key: `task-${task.id}`,
    regions: baseRegions({ regions }),
    cards,
    wires: taskWires,
    labels: [
      { text: '指派', x: 420, y: 200, blue: true },
      { text: '验收', x: 932, y: 140, blue: true },
      { text: '发布', x: 932, y: 236 },
      { text: '反馈', x: 932, y: 334, blue: true },
      { text: '动态', x: 716, y: 372, blue: true },
    ],
    dots: taskWires.map((wire) => wire.d),
    shield: {
      left: 324,
      top: 219,
      icon: ic(ApartmentOutlined),
      label: `任务 #${task.id} · ${task.title}`,
      target: { kind: 'task' },
    },
  };
}

export interface SharedCanvasContext {
  tasks: WorkflowTaskNode[];
  bundles: Record<number, EvaluationBundleResponse | null>;
  hrEvents: HrWorkflowEventNode[];
  employee: EmployeeWorkflowTopologyResponse['employee'];
}

/** 多任务横向流水线布局：每个任务一条泳道；泳道高度按「执行人 / 参与者 / 代码变更」三张分支卡计算 */
export const SHARED_STAGE_WIDTH = 1470;
export const SHARED_LANE_CARD_H = 80;
export const SHARED_BRANCH_CARD_H = 52;
export const SHARED_BRANCH_GAP = 10;
export const SHARED_LANE_H = SHARED_BRANCH_CARD_H * 3 + SHARED_BRANCH_GAP * 2;
export const SHARED_LANE_PITCH = SHARED_LANE_H + 24;

/** 多任务共享拓扑的舞台高度：任务泳道越多，画布顺势增高 */
export function sharedCanvasHeightFor(taskCount: number): number {
  return Math.max(380, taskCount * SHARED_LANE_PITCH + 80);
}

/** 第 index 条任务泳道的顶部 y 坐标（所有泳道整体垂直居中） */
export function sharedLaneTop(index: number, taskCount: number): number {
  const height = sharedCanvasHeightFor(taskCount);
  const contentH = taskCount * SHARED_LANE_PITCH - (SHARED_LANE_PITCH - SHARED_LANE_H);
  const base = Math.max(30, (height - contentH) / 2);
  return base + index * SHARED_LANE_PITCH;
}

/** 第 index 条任务泳道的垂直中心线 */
export function sharedLaneCenterY(index: number, taskCount: number): number {
  return sharedLaneTop(index, taskCount) + SHARED_LANE_H / 2;
}

interface SharedGroup {
  key: string;
  title: string;
  sub: string;
  icon: ReactNode;
  tone?: CardTone;
  target: NodeTarget;
  tip?: string;
  dates: string[];
  taskIds: number[];
}

function groupBy<T>(
  tasks: WorkflowTaskNode[],
  keyOf: (task: WorkflowTaskNode) => string,
  build: (key: string, items: WorkflowTaskNode[]) => T,
): T[] {
  const map = new Map<string, WorkflowTaskNode[]>();
  for (const task of tasks) {
    const key = keyOf(task);
    const list = map.get(key);
    if (list) list.push(task);
    else map.set(key, [task]);
  }
  return Array.from(map.entries()).map(([key, items]) => build(key, items));
}

const taskRefs = (items: WorkflowTaskNode[]) => items.map((item) => `#${item.id}`).join('、');

/** 泳道内六列横向位置：交付动态 → 任务核心 → 执行人/参与者/代码变更 → 测试/验收 → 最终发布 → 交付反馈 */
const LANE_X = {
  stages: { left: 310, width: 150 },
  task: { left: 476, width: 196 },
  branch: { left: 688, width: 186 },
  test: { left: 890, width: 170 },
  release: { left: 1076, width: 172 },
  feedback: { left: 1264, width: 172 },
} as const;

/**
 * 多任务共享拓扑（横向流水线）：
 * 左侧「任务发起」按相同的人 / 项目合并为公共卡片（HR 流程在发起者正上方），统一连到任务盾牌；
 * 盾牌右侧按任务分支成多条泳道，每条泳道横向走过 交付动态 → 任务核心 →（执行人 / 参与者 / 代码变更）→ 测试/验收 → 最终发布 → 交付反馈。
 */
export function buildSharedTaskCanvas(ctx: SharedCanvasContext): CanvasModel | null {
  const { tasks, bundles, hrEvents } = ctx;
  if (tasks.length === 0) return null;

  const height = sharedCanvasHeightFor(tasks.length);
  const laneTopAt = (index: number) => sharedLaneTop(index, tasks.length);
  const blockTop = laneTopAt(0);
  const blockBottom = laneTopAt(tasks.length - 1) + SHARED_LANE_CARD_H;
  const shieldLeft = 236;
  const shieldTop = (blockTop + blockBottom) / 2 - 27;
  const shieldCenterY = shieldTop + 27;

  const cards: CardSpec[] = [];
  const wires: WireSpec[] = [];

  /* ---------- 右侧：每条任务一条横向泳道 ---------- */
  tasks.forEach((task, index) => {
    const y = laneTopAt(index);
    // 主线上卡片（交付动态 / 任务 / 测试 / 发布 / 反馈）在泳道内垂直居中，分支卡围绕中线排布
    const cardTop = y + (SHARED_LANE_H - SHARED_LANE_CARD_H) / 2;
    const cy = y + SHARED_LANE_H / 2;
    const sLabel = statusLabel(task.status);
    const timedStages = task.stages.filter((stage) => !!stage.occurredAt);
    const latestStage = timedStages[timedStages.length - 1];
    const latestTest = latestTestStage(task);
    const rounds = task.stages.filter((stage) => stage.key === 'TEST').length;
    const actor = latestTest?.actorName ?? task.tester?.name ?? '待验收';
    const latestRelease = task.releases[0];
    const feedback = bundles[task.id]?.feedback ?? null;
    const latestChange = task.codeChanges[0];
    const others = task.participants.filter((person) => person.id !== task.assignee?.id);

    // 发起者 / 业务负责人 / 执行人已有独立位置，这里只把其余真实参与者视为「参与者」数据
    const realParticipants = others.filter(
      (person) => person.id !== task.requester?.id && person.id !== task.businessOwner?.id,
    );

    // 只渲染有数据的环节：没有对应内容的任务不显示占位卡片
    const showAssignee = !!task.assignee;
    const showParticipants = realParticipants.length > 0;
    const showCode = task.codeChanges.length > 0;
    const showTest = rounds > 0 || !!task.tester;
    const showRelease = task.releases.length > 0;
    const showFeedback = !!feedback
      || task.stages.some((stage) => stage.key === 'FEEDBACK_SUBMITTED' && !!stage.occurredAt);

    // 交付动态
    cards.push({
      id: `stages-${task.id}`,
      zone: 'flow',
      title: `交付动态 · ${timedStages.length} 步`,
      sub: latestStage ? `${latestStage.label} · ${latestStage.actorName ?? '系统'}` : '暂无交付动态',
      icon: ic(HistoryOutlined),
      style: box(LANE_X.stages.left, cardTop, LANE_X.stages.width, SHARED_LANE_CARD_H),
      className: 'sm shared',
      target: { kind: 'stages' },
      taskId: task.id,
      dates: timedStages.map((stage) => stage.occurredAt),
    });

    // 任务核心
    cards.push({
      id: `task-${task.id}`,
      zone: 'execute',
      title: task.title,
      sub: `#${task.id} · ${sLabel} · ${priorityLabel(task.priority)}优先级`,
      icon: ic(ApartmentOutlined),
      style: box(LANE_X.task.left, cardTop, LANE_X.task.width, SHARED_LANE_CARD_H),
      className: 'task-row shared',
      target: { kind: 'task' },
      taskId: task.id,
      tip: task.title,
      dates: taskActivityDates(task),
    });

    // 分支列（执行人 / 参与者 / 代码变更）：只保留有数据的卡片，整体在泳道内垂直居中
    const branchCards: Array<Omit<CardSpec, 'style'>> = [];

    // 执行人
    if (showAssignee) {
      branchCards.push({
        id: `assignee-${task.id}`,
        zone: 'execute',
        title: `执行人 · ${task.assignee!.name}`,
        sub: task.assignee!.title ?? '执行人',
        icon: ic(UserOutlined),
        className: 'sm shared',
        target: { kind: 'person', person: task.assignee!, role: '当前执行人' },
        taskId: task.id,
      });
    }

    // 参与者
    if (showParticipants) {
      branchCards.push({
        id: `participants-${task.id}`,
        zone: 'execute',
        title: `参与者 · ${task.participants.length} 人`,
        sub: others.map((person) => person.name).join('、'),
        icon: ic(TeamOutlined),
        className: 'sm shared',
        target: { kind: 'participants' },
        taskId: task.id,
        tip: task.participants.map((person) => `${person.name}（${person.role}）`).join('、'),
      });
    }

    // 代码变更
    if (showCode) {
      branchCards.push({
        id: `code-${task.id}`,
        zone: 'execute',
        title: `代码变更 · ${task.codeChanges.length}`,
        sub: latestChange
          ? `${sha8(latestChange.commitSha)} · ${latestChange.changedFiles} 文件 +${latestChange.insertedLines} −${latestChange.deletedLines}`
          : '暂无代码提交',
        icon: ic(CodeOutlined),
        className: 'sm shared',
        drill: { kind: 'code-list' },
        target: { kind: 'codeList' },
        taskId: task.id,
        tip: latestChange ? `${sha8(latestChange.commitSha)} · ${latestChange.title}` : '暂无代码提交',
        dates: task.codeChanges.map((change) => change.occurredAt),
      });
    }

    const branchStackH = branchCards.length * SHARED_BRANCH_CARD_H
      + Math.max(0, branchCards.length - 1) * SHARED_BRANCH_GAP;
    const branchStartTop = cy - branchStackH / 2;
    const branchCenters: number[] = [];
    branchCards.forEach((card, branchIndex) => {
      const top = branchStartTop + branchIndex * (SHARED_BRANCH_CARD_H + SHARED_BRANCH_GAP);
      branchCenters.push(top + SHARED_BRANCH_CARD_H / 2);
      cards.push({ ...card, style: box(LANE_X.branch.left, top, LANE_X.branch.width, SHARED_BRANCH_CARD_H) });
    });

    // 主线后续卡片：测试 / 验收 → 最终发布 → 交付反馈（没有数据的环节不显示）
    const mainAfter: Array<{ left: number; width: number }> = [];

    // 测试 / 验收：每个任务独立一张，不合并
    if (showTest) {
      cards.push({
        id: `test-${task.id}`,
        zone: 'delivery',
        title: `测试 / 验收 · ${actor}`,
        sub: `#${task.id} · 共 ${rounds} 轮${latestTest ? ` · ${latestTest.label}` : ''}`,
        icon: ic(SafetyCertificateOutlined),
        style: box(LANE_X.test.left, cardTop, LANE_X.test.width, SHARED_LANE_CARD_H),
        className: 'sm shared',
        tone: testTone(latestTest),
        target: { kind: 'test', recordId: latestTest?.recordId ?? null },
        taskId: task.id,
        dates: task.stages.filter((stage) => stage.key === 'TEST').map((stage) => stage.occurredAt),
      });
      mainAfter.push({ left: LANE_X.test.left, width: LANE_X.test.width });
    }

    // 最终发布
    if (showRelease) {
      cards.push({
        id: `release-${task.id}`,
        zone: 'delivery',
        title: `最终发布 · ${latestRelease.releaseTag}`,
        sub: `${latestRelease.publisherName} · ${day(latestRelease.releasedAt)}`,
        icon: ic(RocketOutlined),
        style: box(LANE_X.release.left, cardTop, LANE_X.release.width, SHARED_LANE_CARD_H),
        className: 'sm shared',
        tone: 'green',
        drill: { kind: 'release', releaseId: latestRelease.id },
        target: { kind: 'release', releaseId: latestRelease.id },
        taskId: task.id,
        dates: task.releases.map((release) => release.releasedAt),
      });
      mainAfter.push({ left: LANE_X.release.left, width: LANE_X.release.width });
    }

    // 交付反馈
    if (showFeedback) {
      cards.push({
        id: `feedback-${task.id}`,
        zone: 'delivery',
        title: feedback ? '交付反馈 · 已评价' : '交付反馈 · 待评价',
        sub: feedback
          ? `满意 ${feedback.satisfactionScore} / 及时 ${feedback.timelinessScore} · ${feedback.requesterName}`
          : '等待提出人反馈',
        icon: ic(MessageOutlined),
        style: box(LANE_X.feedback.left, cardTop, LANE_X.feedback.width, SHARED_LANE_CARD_H),
        className: 'sm shared',
        target: { kind: 'feedback' },
        taskId: task.id,
        dates: ds(
          ...task.stages.filter((stage) => stage.key === 'FEEDBACK_SUBMITTED').map((stage) => stage.occurredAt),
          feedback?.createdAt,
        ),
      });
      mainAfter.push({ left: LANE_X.feedback.left, width: LANE_X.feedback.width });
    }

    // 盾牌 → 交付动态 → 任务 →（执行人 / 参与者 / 代码变更）→ 测试/验收 → 发布 → 反馈
    const enter = curve(shieldLeft + 54, shieldCenterY, LANE_X.stages.left, cy);
    wires.push({ d: enter, blue: true, thin: true });

    const taskRight = LANE_X.task.left + LANE_X.task.width;
    const branchLeft = LANE_X.branch.left;
    const branchRight = LANE_X.branch.left + LANE_X.branch.width;
    const chain: Array<{ d: string; blue?: boolean }> = [
      { d: `M${LANE_X.stages.left + LANE_X.stages.width} ${cy} H${LANE_X.task.left}`, blue: true },
    ];

    // 任务之后的第一个主线卡片（缺环节时自动跳过）
    const nextMain = mainAfter[0] ?? null;
    if (branchCenters.length > 0) {
      // 任务卡向右分出支线到各分支卡，分支卡再汇入下一个主线卡片
      branchCenters.forEach((by) => {
        chain.push({
          d: Math.abs(by - cy) < 1
            ? `M${taskRight} ${cy} H${branchLeft}`
            : `M${taskRight} ${cy} C${taskRight + 8} ${cy} ${branchLeft - 8} ${by} ${branchLeft} ${by}`,
        });
      });
      if (nextMain) {
        branchCenters.forEach((by) => {
          chain.push({
            d: Math.abs(by - cy) < 1
              ? `M${branchRight} ${cy} H${nextMain.left}`
              : `M${branchRight} ${by} C${branchRight + 8} ${by} ${nextMain.left - 8} ${cy} ${nextMain.left} ${cy}`,
          });
        });
      }
    } else if (nextMain) {
      chain.push({ d: `M${taskRight} ${cy} H${nextMain.left}`, blue: true });
    }

    mainAfter.forEach((item, mainIndex) => {
      const next = mainAfter[mainIndex + 1];
      if (next) chain.push({ d: `M${item.left + item.width} ${cy} H${next.left}`, blue: true });
    });

    chain.forEach((wire) => {
      wires.push({ d: wire.d, blue: wire.blue, thin: true });
    });
  });

  /* ---------- 左侧：任务发起（HR 流程在发起者正上方，发起者 / 负责人 / 项目按相同的人合并） ---------- */
  const originGroups: SharedGroup[] = [
    ...groupBy<SharedGroup>(tasks, (t) => `req-${t.requester?.id ?? 'none'}`, (_, items) => {
      const person = items[0].requester ?? null;
      return {
        key: `origin-req-${person?.id ?? 'none'}`,
        title: `发起者 · ${person?.name ?? '未记录'}`,
        sub: `${taskRefs(items)} · ${items.length} 项`,
        icon: ic(FileTextOutlined),
        tone: person ? undefined : 'pending',
        target: personFromTask(items[0], person?.name, '发起者'),
        dates: ds(...items.map((item) => item.createdAt)),
        taskIds: items.map((item) => item.id),
      };
    }),
    ...groupBy<SharedGroup>(tasks, (t) => `own-${t.businessOwner?.id ?? 'none'}`, (_, items) => {
      const person = items[0].businessOwner ?? null;
      return {
        key: `origin-own-${person?.id ?? 'none'}`,
        title: `业务负责人 · ${person?.name ?? '未指定'}`,
        sub: `${taskRefs(items)} · ${items.length} 项`,
        icon: ic(UserOutlined),
        tone: person ? undefined : 'pending',
        target: personFromTask(items[0], person?.name, '业务负责人'),
        dates: ds(...items.map((item) => item.createdAt)),
        taskIds: items.map((item) => item.id),
      };
    }),
    ...groupBy<SharedGroup>(tasks, (t) => `proj-${t.projectId ?? 'none'}`, (_, items) => ({
      key: `origin-proj-${items[0].projectId ?? 'none'}`,
      title: `项目 · ${items[0].projectName ?? '未归属'}`,
      sub: `${items[0].projectCode ?? '—'} · ${taskRefs(items)}`,
      icon: ic(ProjectOutlined),
      target: { kind: 'project' },
      dates: ds(...items.map((item) => item.createdAt)),
      taskIds: items.map((item) => item.id),
    })),
  ].slice(0, 9);

  // HR 流程在发起者正上方；整列（HR + 发起者 / 业务负责人 / 项目）在画布左侧垂直居中
  const hrH = 48;
  const originGap = 6;
  const columnGap = 20;
  const originCount = Math.max(1, originGroups.length);
  const columnAvail = Math.max(240, height - 40);
  const originH = Math.max(
    32,
    Math.min(54, (columnAvail - hrH - columnGap - (originCount - 1) * originGap) / originCount),
  );
  const columnH = hrH + columnGap + originCount * originH + (originCount - 1) * originGap;
  const hrTop = Math.max(24, (height - columnH) / 2);
  const firstGroupTop = hrTop + hrH + columnGap;

  originGroups.forEach((group, index) => {
    const y = firstGroupTop + index * (originH + originGap);
    cards.push({
      id: group.key,
      zone: 'origin',
      title: group.title,
      sub: group.sub,
      icon: group.icon,
      style: box(20, y, 180, originH),
      className: 'sm shared',
      tone: group.tone,
      target: group.target,
      tip: group.tip,
      taskId: group.taskIds[0] ?? null,
      dates: group.dates,
    });
    const cy = y + originH / 2;
    const d = curve(200, cy, shieldLeft, shieldCenterY);
    wires.push({ d, blue: group.key.includes('proj') || group.key.includes('req'), thin: true });
  });

  const latestHr = hrEvents[0];
  cards.push({
    id: 'hr',
    zone: 'origin',
    title: `HR 流程 · ${hrEvents.length} 条`,
    sub: latestHr ? `${latestHr.title} · ${hrStatusLabel(latestHr.status)}` : '暂无 HR 流程记录',
    icon: ic(TeamOutlined),
    style: box(20, hrTop, 180, hrH),
    className: 'sm shared',
    drill: { kind: 'hr' },
    target: { kind: 'hrSummary' },
    taskId: tasks[0].id,
    dates: hrEvents.map((event) => event.occurredAt),
  });
  // HR 流程 → 发起者 的竖向连线
  wires.push({ d: `M110 ${hrTop + hrH} V${firstGroupTop}`, blue: true });

  return {
    key: `shared-${tasks.map((task) => task.id).join('-')}`,
    regions: [],
    cards,
    wires,
    labels: [],
    // 每条连线都配一个沿路径移动的小球
    dots: wires.map((wire) => wire.d),
    shield: {
      left: shieldLeft,
      top: shieldTop,
      icon: ic(ApartmentOutlined),
      label: `共 ${tasks.length} 项任务`,
      target: { kind: 'task' },
    },
  };
}

/** 下钻一级：某任务的全部代码提交。 */
/** 下钻横向流水线：统一尺寸卡片 + 固定间隙，所有下钻画布共用同一套排布 */
type FlowCard = Omit<CardSpec, 'style'>;

const FLOW_HEIGHT = 560;
const FLOW_ORIGIN_LEFT = 20;
const FLOW_ORIGIN_WIDTH = 248;
const FLOW_CARD_HEIGHT = 80;
const FLOW_ORIGIN_GAP = 12;
const FLOW_SHIELD_SIZE = 54;
const FLOW_SHIELD_GAP = 44;
const FLOW_CHAIN_WIDTH = 248;
const FLOW_CHAIN_GAP = 44;
const FLOW_PAD = 28;

interface FlowCanvasInput {
  key: string;
  /** 左侧纵向排列的身份 / 概览卡 */
  origin: FlowCard[];
  /** 盾牌右侧横向流水线卡片，间隙保持一致 */
  chain: FlowCard[];
  shield: { icon: ReactNode; label: string; target: NodeTarget };
}

function buildFlowCanvas(input: FlowCanvasInput): CanvasModel {
  const { origin, chain, shield } = input;
  const midY = FLOW_HEIGHT / 2;
  const cards: CardSpec[] = [];

  const originHeight = origin.length * FLOW_CARD_HEIGHT + Math.max(0, origin.length - 1) * FLOW_ORIGIN_GAP;
  const originTop = midY - originHeight / 2;
  origin.forEach((card, index) => {
    cards.push({
      ...card,
      style: box(
        FLOW_ORIGIN_LEFT,
        originTop + index * (FLOW_CARD_HEIGHT + FLOW_ORIGIN_GAP),
        FLOW_ORIGIN_WIDTH,
        FLOW_CARD_HEIGHT,
      ),
    });
  });

  const shieldLeft = FLOW_ORIGIN_LEFT + FLOW_ORIGIN_WIDTH + FLOW_SHIELD_GAP;
  const chainStart = shieldLeft + FLOW_SHIELD_SIZE + FLOW_SHIELD_GAP;
  const chainPitch = FLOW_CHAIN_WIDTH + FLOW_CHAIN_GAP;
  chain.forEach((card, index) => {
    cards.push({
      ...card,
      style: box(chainStart + index * chainPitch, midY - FLOW_CARD_HEIGHT / 2, FLOW_CHAIN_WIDTH, FLOW_CARD_HEIGHT),
    });
  });

  const width = Math.max(
    STAGE_WIDTH,
    chain.length > 0 ? chainStart + (chain.length - 1) * chainPitch + FLOW_CHAIN_WIDTH + FLOW_PAD : chainStart + FLOW_PAD,
  );

  const wires: WireSpec[] = [];
  const dots: string[] = [];

  // 左侧卡片 → 盾牌左缘
  origin.forEach((_, index) => {
    const cy = originTop + index * (FLOW_CARD_HEIGHT + FLOW_ORIGIN_GAP) + FLOW_CARD_HEIGHT / 2;
    const d = curve(FLOW_ORIGIN_LEFT + FLOW_ORIGIN_WIDTH, cy, shieldLeft, midY);
    wires.push({ d, thin: true });
    dots.push(d);
  });

  if (chain.length > 0) {
    // 盾牌 → 首张流水线卡片
    const enter = `M${shieldLeft + FLOW_SHIELD_SIZE} ${midY} H${chainStart}`;
    wires.push({ d: enter, blue: true });
    dots.push(enter);
    // 相邻流水线卡片之间：同一水平线、等间距
    for (let index = 0; index < chain.length - 1; index += 1) {
      const from = chainStart + index * chainPitch + FLOW_CHAIN_WIDTH;
      const d = `M${from} ${midY} H${from + FLOW_CHAIN_GAP}`;
      wires.push({ d, blue: true });
      dots.push(d);
    }
  }

  return {
    key: input.key,
    width,
    height: FLOW_HEIGHT,
    regions: [],
    cards,
    wires,
    labels: [],
    dots,
    shield: {
      left: shieldLeft,
      top: midY - FLOW_SHIELD_SIZE / 2,
      icon: shield.icon,
      label: shield.label,
      target: shield.target,
    },
  };
}

export function buildCodeListCanvas(ctx: BuildContext): CanvasModel | null {
  const { task } = ctx;
  if (!task) return null;
  const latestRelease = task.releases[0];
  const latestTest = latestTestStage(task);
  const merged = task.codeChanges.filter((c) => c.status === 'MERGED').length;
  const inProgress = task.codeChanges.filter((c) => c.status === 'IN_PROGRESS').length;
  const reviewing = task.codeChanges.filter((c) => c.status === 'READY' || c.status === 'REVIEW').length;
  const totalFiles = task.codeChanges.reduce((s, c) => s + c.changedFiles, 0);
  const totalIns = task.codeChanges.reduce((s, c) => s + c.insertedLines, 0);
  const totalDel = task.codeChanges.reduce((s, c) => s + c.deletedLines, 0);
  const changeDates = task.codeChanges.map((change) => change.occurredAt);
  const releaseDates = task.releases.map((release) => release.releasedAt);
  const testDates = task.stages.filter((stage) => stage.key === 'TEST').map((stage) => stage.occurredAt);

  const origin: FlowCard[] = [
    {
      id: 'task',
      zone: 'origin',
      title: `任务 · #${task.id}`,
      sub: task.title,
      icon: ic(ApartmentOutlined),
      target: { kind: 'task' },
      tip: task.title,
      dates: taskActivityDates(task),
    },
    {
      id: 'assignee',
      zone: 'origin',
      title: `执行人 · ${task.assignee?.name ?? '待分派'}`,
      sub: task.assignee?.title ?? '等待分派执行人',
      icon: ic(UserOutlined),
      tone: task.assignee ? undefined : 'pending',
      target: { kind: 'person', person: task.assignee, role: '当前执行人' },
    },
    {
      id: 'release',
      zone: 'origin',
      title: `最新发布 · ${latestRelease?.releaseTag ?? '未发布'}`,
      sub: latestRelease
        ? `${latestRelease.environment} · ${latestRelease.publisherName} · ${day(latestRelease.releasedAt)}`
        : '暂无发布记录',
      icon: ic(RocketOutlined),
      tone: latestRelease ? undefined : 'pending',
      target: { kind: 'release', releaseId: latestRelease?.id ?? null },
      dates: releaseDates,
    },
  ];

  const chain: FlowCard[] = [];
  const visibleChanges = task.codeChanges.slice(0, 4);
  if (visibleChanges.length === 0) {
    chain.push({
      id: 'code-empty',
      zone: 'execute',
      title: '暂无代码提交',
      sub: '执行人登记代码变更后，会在下一级展示「提交 → 改动文件 → 代码差异」拓扑',
      icon: ic(CodeOutlined),
      tone: 'pending',
      target: { kind: 'codeList' },
    });
  } else {
    visibleChanges.forEach((change) => {
      chain.push({
        id: `change-${change.id}`,
        zone: 'execute',
        title: `${sha8(change.commitSha)} · ${change.title}`,
        sub: `${change.authorName} · ${change.branchName} · ${change.changedFiles} 个文件 +${change.insertedLines} −${change.deletedLines}`,
        icon: ic(CodeOutlined),
        className: 'railed',
        metric: { value: day(change.occurredAt), unit: CODE_STATE_LABEL(change.status) },
        drill: { kind: 'commit', changeId: change.id },
        target: { kind: 'code', changeId: change.id },
        tip: change.summary ?? change.title,
        dates: ds(change.occurredAt),
      });
    });
    if (task.codeChanges.length > visibleChanges.length) {
      chain.push({
        id: 'code-more',
        zone: 'execute',
        title: `其余 ${task.codeChanges.length - visibleChanges.length} 个提交`,
        sub: '在代码变更列表中查看全部提交',
        icon: ic(CodeOutlined),
        target: { kind: 'codeList' },
        dates: changeDates,
      });
    }
  }

  chain.push(
    {
      id: 'code-status',
      zone: 'delivery',
      title: `提交状态 · ${merged} 个已合并`,
      sub: `开发中 ${inProgress} · 评审中 ${reviewing} · 共 ${task.codeChanges.length} 个提交`,
      icon: ic(BranchesOutlined),
      className: 'railed',
      metric: { value: num(merged), unit: '已合并' },
      target: { kind: 'codeList' },
      dates: changeDates,
    },
    {
      id: 'code-scale',
      zone: 'delivery',
      title: `改动规模 · ${totalFiles} 个文件`,
      sub: `+${totalIns} 新增行 · −${totalDel} 删除行`,
      icon: ic(FileTextOutlined),
      className: 'railed',
      metric: { value: num(totalFiles), unit: '文件' },
      target: { kind: 'codeList' },
      dates: changeDates,
    },
    {
      id: 'code-release',
      zone: 'delivery',
      title: `关联发布 · ${latestRelease?.releaseTag ?? '未发布'}`,
      sub: latestRelease
        ? `${latestRelease.publisherName} · ${latestRelease.environment}`
        : '验收完成后由项目经理登记发布',
      icon: ic(RocketOutlined),
      className: 'railed',
      metric: latestRelease
        ? { value: latestRelease.releaseTag, unit: latestRelease.environment }
        : { value: '—', unit: '未发布' },
      tone: latestRelease ? 'green' : 'pending',
      drill: latestRelease ? { kind: 'release', releaseId: latestRelease.id } : undefined,
      target: { kind: 'release', releaseId: latestRelease?.id ?? null },
      dates: releaseDates,
    },
    {
      id: 'code-test',
      zone: 'flow',
      title: `验收 · ${latestTest ? (latestTest.state === 'rework' ? '退回返工' : '已通过') : '待验收'}`,
      sub: `${latestTest?.actorName ?? '等待验收'} · ${day(latestTest?.occurredAt)}`,
      icon: ic(SafetyCertificateOutlined),
      tone: testTone(latestTest),
      drill: { kind: 'test' },
      target: { kind: 'test', recordId: latestTest?.recordId ?? null },
      dates: testDates,
    },
    {
      id: 'code-latest-release',
      zone: 'flow',
      title: `发布 · ${latestRelease?.releaseTag ?? '未发布'}`,
      sub: latestRelease ? `${latestRelease.environment} · ${day(latestRelease.releasedAt)}` : '暂无发布记录',
      icon: ic(RocketOutlined),
      tone: latestRelease ? 'green' : 'pending',
      drill: latestRelease ? { kind: 'release', releaseId: latestRelease.id } : undefined,
      target: { kind: 'release', releaseId: latestRelease?.id ?? null },
      dates: releaseDates,
    },
  );

  return buildFlowCanvas({
    key: `code-list-${task.id}`,
    origin,
    chain,
    shield: { icon: ic(CodeOutlined), label: '代码变更', target: { kind: 'codeList' } },
  });
}

/** 下钻二级：某次提交的「提交 → 改动文件 → 代码差异」拓扑。 */
export function buildCommitCanvas(ctx: BuildContext): CanvasModel | null {
  const { task } = ctx;
  if (!task) return null;
  const change = task.codeChanges.find((item) => item.id === ctx.changeId) ?? task.codeChanges[0];
  if (!change) return null;

  const linkedRelease = task.releases.find((release) => release.codeChangeId === change.id) ?? null;
  const latestTest = latestTestStage(task);
  const author = personFromTask(task, change.authorName, '代码作者');
  const authorPerson = author.kind === 'person' ? author.person : null;
  const files = change.files ?? [];
  const changeDate = ds(change.occurredAt);

  const origin: FlowCard[] = [
    {
      id: 'commit-subject',
      zone: 'origin',
      title: `提交 · ${sha8(change.commitSha)}`,
      sub: change.title,
      icon: ic(CodeOutlined),
      target: { kind: 'code', changeId: change.id },
      tip: change.title,
      dates: changeDate,
    },
    {
      id: 'commit-author',
      zone: 'origin',
      title: `作者 · ${change.authorName}`,
      sub: authorPerson?.title ?? '代码作者',
      icon: ic(UserOutlined),
      target: { kind: 'person', person: authorPerson, role: '代码作者' },
      dates: changeDate,
    },
    {
      id: 'commit-branch',
      zone: 'origin',
      title: `分支 · ${change.branchName}`,
      sub: `${full(change.occurredAt)} 提交`,
      icon: ic(BranchesOutlined),
      target: { kind: 'code', changeId: change.id },
      tip: change.branchName,
      dates: changeDate,
    },
  ];

  const chain: FlowCard[] = [];
  const visibleFiles = files.slice(0, 4);
  visibleFiles.forEach((file) => {
    const base = file.path.split('/').pop() ?? file.path;
    const dir = file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : '根目录';
    chain.push({
      id: `file-${file.path}`,
      zone: 'execute',
      title: base,
      sub: `${dir} · +${file.insertedLines} −${file.deletedLines}`,
      icon: ic(FileTextOutlined),
      target: { kind: 'file', changeId: change.id, path: file.path },
      tip: file.path,
      dates: changeDate,
    });
  });

  if (files.length > 4) {
    chain.push({
      id: 'files-more',
      zone: 'execute',
      title: `其余 ${files.length - 4} 个改动文件`,
      sub: '在提交详情中查看完整文件列表与增删行统计',
      icon: ic(FileTextOutlined),
      target: { kind: 'code', changeId: change.id },
      dates: changeDate,
    });
  } else {
    chain.push({
      id: 'commit-patch',
      zone: 'execute',
      title: `代码差异 · ${change.hasPatch ? '已附带统一 diff' : '未附代码差异'}`,
      sub: change.hasPatch ? '点击查看这次提交的真实代码改动（+ 新增 / − 删除）' : '登记代码变更时粘贴 git diff 后，可在这里查看差异',
      icon: ic(CodeOutlined),
      tone: change.hasPatch ? undefined : 'pending',
      target: change.hasPatch
        ? { kind: 'patch', changeId: change.id }
        : { kind: 'code', changeId: change.id },
      dates: changeDate,
    });
  }

  chain.push(
    {
      id: 'commit-status',
      zone: 'delivery',
      title: `提交状态 · ${CODE_STATE_LABEL(change.status)}`,
      sub: `${full(change.occurredAt)} · ${change.changedFiles} 个文件 +${change.insertedLines} −${change.deletedLines}`,
      icon: ic(SyncOutlined),
      className: 'railed',
      metric: { value: day(change.occurredAt), unit: '提交时间' },
      target: { kind: 'code', changeId: change.id },
      dates: changeDate,
    },
    {
      id: 'commit-release',
      zone: 'delivery',
      title: `关联发布 · ${linkedRelease?.releaseTag ?? '未关联'}`,
      sub: linkedRelease
        ? `${linkedRelease.publisherName} · ${linkedRelease.environment} · ${day(linkedRelease.releasedAt)}`
        : task.releases.length > 0
          ? '该任务已有发布记录，但未关联这次提交'
          : '该任务暂无发布记录',
      icon: ic(RocketOutlined),
      className: 'railed',
      metric: linkedRelease
        ? { value: linkedRelease.releaseTag, unit: linkedRelease.environment }
        : { value: '—', unit: '未发布' },
      tone: linkedRelease ? 'green' : 'pending',
      drill: linkedRelease ? { kind: 'release', releaseId: linkedRelease.id } : undefined,
      target: { kind: 'release', releaseId: linkedRelease?.id ?? task.releases[0]?.id ?? null },
      dates: ds(linkedRelease?.releasedAt),
    },
    {
      id: 'commit-task',
      zone: 'delivery',
      title: `所属任务 · #${task.id}`,
      sub: `${task.title} · 验收 ${latestTest?.label ?? '暂无'}`,
      icon: ic(ApartmentOutlined),
      className: 'railed',
      metric: { value: `#${task.id}`, unit: '任务' },
      target: { kind: 'task' },
      tip: task.title,
      dates: taskActivityDates(task),
    },
    {
      id: 'commit-scale',
      zone: 'flow',
      title: `变更规模 · ${change.changedFiles} 个文件`,
      sub: `+${change.insertedLines} 新增 · −${change.deletedLines} 删除`,
      icon: ic(BarChartOutlined),
      target: { kind: 'code', changeId: change.id },
      dates: changeDate,
    },
    {
      id: 'commit-summary',
      zone: 'flow',
      title: '变更说明',
      sub: change.summary ?? change.title,
      icon: ic(FileTextOutlined),
      target: { kind: 'code', changeId: change.id },
      tip: change.summary ?? change.title,
      dates: changeDate,
    },
  );

  return buildFlowCanvas({
    key: `commit-${change.id}`,
    origin,
    chain,
    shield: {
      icon: ic(BranchesOutlined),
      label: `提交 ${sha8(change.commitSha)}`,
      target: { kind: 'code', changeId: change.id },
    },
  });
}

/** 下钻一级：测试验收拓扑（验收轮次、验收清单、结论与反馈）。 */
export function buildTestCanvas(ctx: BuildContext): CanvasModel | null {
  const { task, bundle } = ctx;
  if (!task) return null;

  const records = [...(bundle?.acceptanceRecords ?? [])].sort((a, b) => a.reviewRound - b.reviewRound);
  const latestRecord = records[records.length - 1];
  const latestTest = latestTestStage(task);
  const feedback = bundle?.feedback ?? null;
  const evaluation = bundle?.evaluation ?? null;
  const latestChange = task.codeChanges[0];
  const latestRelease = task.releases[0];
  const sLabel = statusLabel(task.status);
  const testDates = ds(
    ...task.stages.filter((stage) => stage.key === 'TEST').map((stage) => stage.occurredAt),
    ...records.map((record) => record.createdAt),
  );
  const feedbackDates = ds(
    ...task.stages.filter((stage) => stage.key === 'FEEDBACK_SUBMITTED').map((stage) => stage.occurredAt),
    feedback?.createdAt,
  );
  const evaluationDates = ds(
    evaluation?.updatedAt,
    ...task.stages.filter((stage) => stage.key === 'EVALUATION_SAVED').map((stage) => stage.occurredAt),
  );
  const checklistDates = task.stages.filter((stage) => stage.key === 'CHECKLIST_UPDATED').map((stage) => stage.occurredAt);
  const changeDates = task.codeChanges.map((change) => change.occurredAt);
  const releaseDates = task.releases.map((release) => release.releasedAt);

  const origin: FlowCard[] = [];
  if (latestRecord) {
    const pass = latestRecord.conclusion === 'PASS';
    origin.push({
      id: `review-${latestRecord.id}`,
      zone: 'origin',
      title: `第 ${latestRecord.reviewRound} 轮 · ${pass ? '验收通过' : '退回返工'}`,
      sub: `${latestRecord.reviewerName} · 质量 ${latestRecord.qualityScore}/5 · 完成度 ${latestRecord.completionPercent}%`,
      icon: ic(SafetyCertificateOutlined),
      tone: pass ? 'green' : 'warn',
      target: { kind: 'test', recordId: latestRecord.id },
      tip: latestRecord.commentText ?? undefined,
      dates: ds(latestRecord.createdAt),
    });
  } else {
    origin.push({
      id: 'review-empty',
      zone: 'origin',
      title: '暂无验收记录',
      sub: '执行人提交验收后，会生成验收轮次、评分和结论',
      icon: ic(SafetyCertificateOutlined),
      tone: 'pending',
      target: { kind: 'test' },
    });
  }
  origin.push(
    {
      id: 'review-status',
      zone: 'origin',
      title: `当前状态 · ${sLabel}`,
      sub: task.status === 'REWORK' ? '等待执行人返工后重新提交验收' : '任务流转的最新状态',
      icon: ic(HistoryOutlined),
      target: { kind: 'task' },
    },
    {
      id: 'review-tester',
      zone: 'origin',
      title: `测试 / 验收人 · ${task.tester?.name ?? latestTest?.actorName ?? '待指定'}`,
      sub: task.tester?.title ?? '由项目验收人负责本轮验收',
      icon: ic(UserOutlined),
      tone: task.tester ? undefined : 'pending',
      target: { kind: 'person', person: task.tester, role: '测试 / 验收' },
    },
  );

  const chain: FlowCard[] = [];
  const checklist = [...(bundle?.checklist ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  if (checklist.length === 0) {
    chain.push({
      id: 'checklist-empty',
      zone: 'execute',
      title: '暂未配置验收清单',
      sub: '验收人可在需求详情中维护验收项、权重与完成状态',
      icon: ic(CheckCircleOutlined),
      tone: 'pending',
      target: { kind: 'test' },
    });
  } else {
    checklist.slice(0, 4).forEach((item) => {
      chain.push({
        id: `checklist-${item.id}`,
        zone: 'execute',
        title: item.title,
        sub: `权重 ${item.weight} · ${item.done ? '已完成' : '未完成'}`,
        icon: ic(item.done ? CheckCircleOutlined : ClockCircleOutlined),
        tone: item.done ? 'green' : 'pending',
        target: { kind: 'checklist', itemId: item.id },
        tip: item.title,
        dates: checklistDates,
      });
    });
    if (checklist.length > 4) {
      chain.push({
        id: 'checklist-more',
        zone: 'execute',
        title: `另有 ${checklist.length - 4} 项验收清单`,
        sub: '在验收详情抽屉中查看完整清单',
        icon: ic(CheckCircleOutlined),
        target: { kind: 'test' },
        dates: checklistDates,
      });
    }
  }

  chain.push(
    {
      id: 'test-conclusion',
      zone: 'delivery',
      title: latestRecord ? `验收结论 · ${latestRecord.conclusion === 'PASS' ? '通过' : '退回返工'}` : '验收结论 · 待验收',
      sub: latestRecord
        ? `${latestRecord.reviewerName} · 质量 ${latestRecord.qualityScore}/5 · 完成度 ${latestRecord.completionPercent}%`
        : '暂无验收记录',
      icon: ic(SafetyCertificateOutlined),
      className: 'railed',
      metric: latestRecord
        ? { value: `${latestRecord.qualityScore}/5`, unit: '质量评分' }
        : { value: '—', unit: '待验收' },
      tone: latestRecord ? (latestRecord.conclusion === 'PASS' ? 'green' : 'warn') : 'pending',
      target: { kind: 'test', recordId: latestRecord?.id ?? null },
      dates: testDates,
    },
    {
      id: 'test-feedback',
      zone: 'delivery',
      title: feedback
        ? `提出人反馈 · 满意 ${feedback.satisfactionScore} / 及时 ${feedback.timelinessScore}`
        : '提出人反馈 · 暂无',
      sub: feedback ? (feedback.commentText ?? `${feedback.requesterName} 已评价`) : '验收完成后由发起人反馈',
      icon: ic(MessageOutlined),
      className: 'railed',
      metric: feedback ? { value: `${feedback.satisfactionScore}★`, unit: '满意度' } : { value: '—', unit: '待反馈' },
      tone: feedback ? undefined : 'pending',
      target: { kind: 'feedback' },
      tip: feedback?.commentText ?? undefined,
      dates: feedbackDates,
    },
    {
      id: 'test-evaluation',
      zone: 'delivery',
      title: evaluation
        ? `实施前评估 · 价值 ${evaluation.businessValue} / 紧急 ${evaluation.urgency}`
        : '实施前评估 · 未评估',
      sub: evaluation ? `${evaluation.effortDays} 人天 · ${evaluation.createdByName ?? '评估人'}` : '暂无实施前评估记录',
      icon: ic(SolutionOutlined),
      className: 'railed',
      metric: evaluation ? { value: `${evaluation.effortDays}`, unit: '人天' } : { value: '—', unit: '未评估' },
      tone: evaluation ? undefined : 'pending',
      target: { kind: 'evaluation' },
      dates: evaluationDates,
    },
    {
      id: 'test-code',
      zone: 'flow',
      title: `代码变更 · ${task.codeChanges.length}`,
      sub: latestChange ? `${sha8(latestChange.commitSha)} · ${latestChange.changedFiles} 个文件` : '暂无代码提交',
      icon: ic(CodeOutlined),
      tone: latestChange ? undefined : 'pending',
      drill: { kind: 'code-list' },
      target: { kind: 'codeList' },
      dates: changeDates,
    },
    {
      id: 'test-release',
      zone: 'flow',
      title: `发布 · ${latestRelease?.releaseTag ?? '未发布'}`,
      sub: latestRelease ? `${latestRelease.environment} · ${latestRelease.publisherName}` : '暂无发布记录',
      icon: ic(RocketOutlined),
      tone: latestRelease ? 'green' : 'pending',
      drill: latestRelease ? { kind: 'release', releaseId: latestRelease.id } : undefined,
      target: { kind: 'release', releaseId: latestRelease?.id ?? null },
      dates: releaseDates,
    },
  );

  return buildFlowCanvas({
    key: `test-${task.id}`,
    origin,
    chain,
    shield: {
      icon: ic(SafetyCertificateOutlined),
      label: '测试 / 验收',
      target: { kind: 'test' },
    },
  });
}

/** 下钻一级：发布拓扑（发布主体、发布说明、关联提交与发布记录）。 */
export function buildReleaseCanvas(ctx: BuildContext): CanvasModel | null {
  const { task, bundle } = ctx;
  if (!task) return null;
  const release = task.releases.find((item) => item.id === ctx.releaseId) ?? task.releases[0];
  if (!release) return null;

  const linkedChange: CodeChangeNode | null =
    task.codeChanges.find((change) => change.id === release.codeChangeId) ?? null;
  const latestTest = latestTestStage(task);
  const testRounds = task.stages.filter((stage) => stage.key === 'TEST').length;
  const feedback = bundle?.feedback ?? null;
  const publisher = personFromTask(task, release.publisherName, '发布人');
  const publisherPerson = publisher.kind === 'person' ? publisher.person : null;
  const authorTarget = linkedChange ? personFromTask(task, linkedChange.authorName, '代码作者') : null;
  const releaseDate = ds(release.releasedAt);
  const releaseDates = task.releases.map((item) => item.releasedAt);
  const testDates = task.stages.filter((stage) => stage.key === 'TEST').map((stage) => stage.occurredAt);
  const feedbackDates = ds(
    ...task.stages.filter((stage) => stage.key === 'FEEDBACK_SUBMITTED').map((stage) => stage.occurredAt),
    feedback?.createdAt,
  );
  const linkedChangeDate = ds(linkedChange?.occurredAt);

  const origin: FlowCard[] = [
    {
      id: 'rel-version',
      zone: 'origin',
      title: `版本 · ${release.releaseTag}`,
      sub: `${release.environment} · ${full(release.releasedAt)}`,
      icon: ic(RocketOutlined),
      target: { kind: 'release', releaseId: release.id },
      tip: release.releaseTag,
      dates: releaseDate,
    },
    {
      id: 'rel-publisher',
      zone: 'origin',
      title: `发布人 · ${release.publisherName}`,
      sub: publisherPerson?.title ?? '登记发布 · 项目经理',
      icon: ic(UserOutlined),
      target: { kind: 'person', person: publisherPerson, role: '发布人' },
      dates: releaseDate,
    },
    {
      id: 'rel-env',
      zone: 'origin',
      title: `环境 · ${release.environment}`,
      sub: `发布指向 · ${linkedChange ? sha8(linkedChange.commitSha) : '未关联提交'}`,
      icon: ic(DeploymentUnitOutlined),
      target: { kind: 'release', releaseId: release.id },
      dates: releaseDate,
    },
  ];

  const chain: FlowCard[] = [
    {
      id: 'rel-notes',
      zone: 'execute',
      title: '发布说明',
      sub: release.notes?.trim() || '登记发布时未填写说明',
      icon: ic(FileTextOutlined),
      metric: { value: day(release.releasedAt), unit: '发布时间' },
      target: { kind: 'release', releaseId: release.id },
      tip: release.notes ?? release.releaseTag,
      dates: releaseDate,
    },
    {
      id: 'rel-change',
      zone: 'execute',
      title: linkedChange ? `关联提交 · ${sha8(linkedChange.commitSha)}` : '关联提交 · 无',
      sub: linkedChange
        ? `${linkedChange.changedFiles} 文件 +${linkedChange.insertedLines} −${linkedChange.deletedLines}`
        : '该发布未关联代码提交',
      icon: ic(CodeOutlined),
      tone: linkedChange ? undefined : 'pending',
      drill: linkedChange ? { kind: 'commit', changeId: linkedChange.id } : undefined,
      target: linkedChange ? { kind: 'code', changeId: linkedChange.id } : { kind: 'release', releaseId: release.id },
      dates: linkedChange ? linkedChangeDate : releaseDate,
    },
    {
      id: 'rel-task',
      zone: 'execute',
      title: `所属任务 · #${task.id}`,
      sub: task.title,
      icon: ic(ApartmentOutlined),
      target: { kind: 'task' },
      tip: task.title,
      dates: taskActivityDates(task),
    },
    {
      id: 'rel-author',
      zone: 'execute',
      title: `提交作者 · ${linkedChange?.authorName ?? '—'}`,
      sub: linkedChange?.branchName ?? '无关联分支',
      icon: ic(BranchesOutlined),
      tone: linkedChange ? undefined : 'pending',
      target: authorTarget ?? { kind: 'task' },
      tip: linkedChange?.branchName ?? undefined,
      dates: linkedChangeDate,
    },
    {
      id: 'rel-test',
      zone: 'delivery',
      title: `验收结论 · ${latestTest ? (latestTest.state === 'rework' ? '退回返工' : '已通过') : '待验收'}`,
      sub: latestTest ? `${latestTest.actorName ?? '验收人'} · ${latestTest.detail ?? latestTest.label}` : '暂无验收记录',
      icon: ic(SafetyCertificateOutlined),
      className: 'railed',
      metric: { value: num(testRounds), unit: '轮验收' },
      tone: testTone(latestTest),
      target: { kind: 'test', recordId: latestTest?.recordId ?? null },
      tip: latestTest?.detail ?? undefined,
      dates: testDates,
    },
    {
      id: 'rel-feedback',
      zone: 'delivery',
      title: feedback
        ? `交付反馈 · 满意 ${feedback.satisfactionScore} / 及时 ${feedback.timelinessScore}`
        : '交付反馈 · 暂无',
      sub: feedback ? (feedback.commentText ?? `${feedback.requesterName} 已评价`) : '等待提出人反馈',
      icon: ic(MessageOutlined),
      className: 'railed',
      metric: feedback ? { value: `${feedback.satisfactionScore}★`, unit: '满意度' } : { value: '—', unit: '待反馈' },
      tone: feedback ? undefined : 'pending',
      target: { kind: 'feedback' },
      tip: feedback?.commentText ?? undefined,
      dates: feedbackDates,
    },
    {
      id: 'rel-history',
      zone: 'flow',
      title: `发布记录 · ${task.releases.length} 次`,
      sub: task.releases.map((item) => `${item.releaseTag}（${item.environment}）`).join(' · '),
      icon: ic(RocketOutlined),
      target: { kind: 'release', releaseId: release.id },
      dates: releaseDates,
    },
    {
      id: 'rel-tests',
      zone: 'flow',
      title: `验收轮次 · ${testRounds} 轮`,
      sub: latestTest ? `${latestTest.label} · ${day(latestTest.occurredAt)}` : '暂无验收记录',
      icon: ic(SafetyCertificateOutlined),
      tone: testTone(latestTest),
      target: { kind: 'test', recordId: latestTest?.recordId ?? null },
      dates: testDates,
    },
  ];

  return buildFlowCanvas({
    key: `release-${release.id}`,
    origin,
    chain,
    shield: {
      icon: ic(RocketOutlined),
      label: `发布 ${release.releaseTag}`,
      target: { kind: 'release', releaseId: release.id },
    },
  });
}

export function buildHrCanvas(ctx: BuildContext): CanvasModel {
  const { employee, hrEvents } = ctx;
  const hrList = hrEvents.filter((event) => event.source === 'HR');
  const dirList = hrEvents.filter((event) => event.source === 'DIRECTORY');
  const completed = hrEvents.filter((event) => event.status === 'COMPLETED').length;
  const pending = hrEvents.filter((event) => event.status === 'PENDING' || event.status === 'IN_PROGRESS').length;
  const pendingEvent = [...hrList, ...dirList].find((event) => event.status === 'PENDING' || event.status === 'IN_PROGRESS');
  const stateLabel = employee.status === 'ACTIVE' ? '在职' : employee.status;

  const origin: FlowCard[] = [
    {
      id: 'hr-employee',
      zone: 'origin',
      title: `员工 · ${employee.name}`,
      sub: `${employee.employeeNo} · ${stateLabel}`,
      icon: ic(IdcardOutlined),
      target: { kind: 'hrSummary' },
    },
    {
      id: 'hr-title',
      zone: 'origin',
      title: `岗位 · ${employee.title ?? '未分配'}`,
      sub: employee.department ?? '未分配部门',
      icon: ic(SolutionOutlined),
      target: { kind: 'hrSummary' },
    },
    {
      id: 'hr-dept',
      zone: 'origin',
      title: `部门 · ${employee.department ?? '未分配'}`,
      sub: `${stateLabel} · 员工目录 ${dirList.length} 条记录`,
      icon: ic(TeamOutlined),
      target: { kind: 'hrSummary' },
    },
  ];

  const eventCard = (event: HrWorkflowEventNode, key: string, withMetric = false): FlowCard => {
    const done = event.status === 'COMPLETED';
    return {
      id: key,
      zone: event.source === 'HR' ? 'execute' : 'delivery',
      title: event.title,
      sub: `${hrStatusLabel(event.status)} · ${event.actorName ?? 'HR 系统'} · ${day(event.occurredAt)}`,
      icon: ic(done ? CheckCircleOutlined : ClockCircleOutlined),
      className: withMetric ? 'railed' : undefined,
      tone: done ? 'green' : 'pending',
      metric: withMetric ? { value: day(event.occurredAt), unit: hrStatusLabel(event.status) } : undefined,
      target: { kind: 'hrEvent', eventKey: `${event.source}-${event.id}` },
      tip: event.detail ?? event.title,
      dates: ds(event.occurredAt),
    };
  };

  const chain: FlowCard[] = [];
  if (hrEvents.length === 0) {
    chain.push({
      id: 'hr-empty',
      zone: 'execute',
      title: '暂无 HR 流程事件',
      sub: '人事流程会随入职、调动、权限申请等事项同步到这里',
      icon: ic(TeamOutlined),
      tone: 'pending',
      target: { kind: 'hrSummary' },
    });
  } else {
    chain.push({
      id: 'hr-done',
      zone: 'execute',
      title: `已完成 · ${completed} 条`,
      sub: `共 ${hrEvents.length} 条人事与目录事件`,
      icon: ic(CheckCircleOutlined),
      tone: completed > 0 ? 'green' : 'pending',
      target: { kind: 'hrSummary' },
      dates: hrEvents.filter((event) => event.status === 'COMPLETED').map((event) => event.occurredAt),
    });
    if (pending > 0) {
      chain.push({
        id: 'hr-pending',
        zone: 'execute',
        title: `待处理 · ${pending} 条`,
        sub: pendingEvent ? `${pendingEvent.title} · 等待经办` : '暂无待办流程',
        icon: ic(ClockCircleOutlined),
        tone: 'warn',
        target: pendingEvent
          ? { kind: 'hrEvent', eventKey: `${pendingEvent.source}-${pendingEvent.id}` }
          : { kind: 'hrSummary' },
        dates: hrEvents
          .filter((event) => event.status === 'PENDING' || event.status === 'IN_PROGRESS')
          .map((event) => event.occurredAt),
      });
    }
    hrList.forEach((event) => {
      chain.push(eventCard(event, `hr-event-${event.id}`, false));
    });
    dirList.forEach((event) => {
      chain.push(eventCard(event, `dir-event-${event.id}`, true));
    });
  }

  return buildFlowCanvas({
    key: `hr-${employee.id}`,
    origin,
    chain,
    shield: {
      icon: ic(IdcardOutlined),
      label: `${employee.name} · ${employee.employeeNo}`,
      target: { kind: 'hrSummary' },
    },
  });
}

export function buildDrillCanvas(drill: DrillState, ctx: BuildContext): CanvasModel | null {
  switch (drill.kind) {
    case 'code-list':
      return buildCodeListCanvas(ctx);
    case 'commit':
      return buildCommitCanvas({ ...ctx, changeId: drill.changeId });
    case 'test':
      return buildTestCanvas(ctx);
    case 'release':
      return buildReleaseCanvas({ ...ctx, releaseId: drill.releaseId ?? null });
    case 'hr':
      return buildHrCanvas(ctx);
    default:
      return null;
  }
}

/** 把提交补丁按文件切分，用于文件详情抽屉里只展示该文件的 diff。 */
export function extractFilePatch(patch: string, path: string): string {
  const marker = `diff --git a/${path} b/${path}`;
  const index = patch.indexOf(marker);
  if (index < 0) return patch;
  const next = patch.indexOf('\ndiff --git ', index + 1);
  return (next < 0 ? patch.slice(index) : patch.slice(index, next)).trimEnd();
}

export function releaseOfChange(task: WorkflowTaskNode, change: CodeChangeNode): ReleaseNode | null {
  return task.releases.find((release) => release.codeChangeId === change.id) ?? null;
}

/** 任务时间线的关键里程碑（用于顶栏时间轴刻度）。 */
export interface MilestoneTick {
  key: string;
  label: string;
  display: string;
  occurredAt: string | null;
  actorName: string | null;
  detail: string | null;
  focus: string;
  state: 'done' | 'pending' | 'rework';
}

const MILESTONE_LABELS = new Set([
  '需求发起',
  '提交需求',
  '开始分诊',
  '分派任务',
  '领取任务',
  '转派任务',
  '代码变更',
  '登记工时',
  '提交验收',
  '退回返工',
  '交付反馈',
  '发布',
  '重新打开',
]);

function focusForStage(stage: WorkflowStageNode): string {
  if (stage.key === 'REQUEST') return 'requester';
  if (stage.key === 'CODE') return 'code';
  if (stage.key === 'TEST') return 'test';
  if (stage.key === 'RELEASE') return 'release';
  if (stage.key === 'FEEDBACK_SUBMITTED') return 'feedback';
  if (stage.key === 'ASSIGNED' || stage.key === 'CLAIMED' || stage.key === 'TRANSFERRED' || stage.key === 'PROGRESS_UPDATED') {
    return 'assignee';
  }
  if (stage.key === 'EVALUATION_SAVED' || stage.key === 'CHECKLIST_UPDATED') return 'test';
  if (stage.label === '提交验收') return 'test';
  if (stage.label === '需求发起') return 'requester';
  return 'stages';
}

export function buildMilestones(task: WorkflowTaskNode): MilestoneTick[] {
  const picked: MilestoneTick[] = [];
  const seen = new Set<string>();
  for (const stage of task.stages) {
    if (!stage.occurredAt) continue;
    const isMilestone = stage.key === 'REQUEST' || stage.key === 'CODE' || stage.key === 'TEST'
      || stage.key === 'RELEASE' || stage.key === 'FEEDBACK_SUBMITTED' || stage.key === 'REOPENED'
      || MILESTONE_LABELS.has(stage.label);
    if (!isMilestone) continue;
    const dedupeKey = `${stage.key}-${stage.label}-${stage.occurredAt}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    picked.push({
      key: `${stage.key}-${stage.recordId ?? stage.label}-${picked.length}`,
      label: stage.label,
      display: dayjs(stage.occurredAt).format('MM/DD'),
      occurredAt: stage.occurredAt,
      actorName: stage.actorName,
      detail: stage.detail,
      focus: focusForStage(stage),
      state: stage.state === 'rework' ? 'rework' : 'done',
    });
  }
  picked.sort((a, b) => (a.occurredAt ?? '').localeCompare(b.occurredAt ?? ''));
  return picked;
}