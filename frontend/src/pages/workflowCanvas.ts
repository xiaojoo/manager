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
  tab: string;
  name: string;
  sub: string;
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
  const dx = Math.max(26, Math.abs(x2 - x1) * 0.42);
  return `M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`;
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
    { zone: 'origin', tab: '1', name: '任务发起', sub: '提出人 · 业务负责人 · 所属项目', left: 10, top: 96, width: 300, height: 300 },
    { zone: 'execute', tab: '2', name: '交付执行', sub: '任务核心 · 执行人 · 协作参与者 · 代码变更', left: 380, top: 12, width: 545, height: 380 },
    { zone: 'delivery', tab: '3', name: '测试 · 发布', sub: '验收人 · 发布人 · 交付反馈', left: 965, top: 30, width: 320, height: 480 },
    { zone: 'flow', tab: '4', name: '流程与组织', sub: 'HR 流程 · 交付动态', left: 380, top: 425, width: 545, height: 120 },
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
    id: 'requester',
    zone: 'origin',
    title: `发起者 · ${task.requester?.name ?? '未记录'}`,
    sub: task.requester ? `${task.requester.title ?? '员工'} · ${day(task.createdAt)} 发起` : '暂无发起人记录',
    icon: ic(FileTextOutlined),
    style: box(26, 152, 268, 68),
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
    style: box(26, 232, 268, 68),
    tone: task.businessOwner ? undefined : 'pending',
    target: { kind: 'person', person: task.businessOwner, role: '业务负责人' },
  });
  cards.push({
    id: 'project',
    zone: 'origin',
    title: `项目 · ${task.projectName ?? '未归属'} `,
    sub: `${task.projectCode ?? '—'} · 任务 #${task.id}`,
    icon: ic(ProjectOutlined),
    style: box(26, 312, 268, 68),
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
    id: 'hr',
    zone: 'flow',
    title: `HR 流程 · ${hrEvents.length} 条`,
    sub: latestHr ? `${latestHr.title} · ${hrStatusLabel(latestHr.status)}` : '暂无 HR 流程记录',
    icon: ic(TeamOutlined),
    style: box(398, 472, 250, 58),
    className: 'sm',
    drill: { kind: 'hr' },
    target: { kind: 'hrSummary' },
    dates: hrEvents.map((event) => event.occurredAt),
  });
  cards.push({
    id: 'stages',
    zone: 'flow',
    title: `交付动态 · ${timedStages.length} 步`,
    sub: latestStage ? `${latestStage.label} · ${latestStage.actorName ?? '系统'}` : '暂无交付动态',
    icon: ic(HistoryOutlined),
    style: box(664, 472, 248, 58),
    className: 'sm',
    target: { kind: 'stages' },
    dates: timedStages.map((stage) => stage.occurredAt),
  });

  return {
    key: `task-${task.id}`,
    regions: baseRegions({ regions }),
    cards,
    wires: [
      { d: 'M294 186 C312 186 312 232 324 236' },
      { d: 'M294 266 C308 266 314 252 324 250' },
      { d: 'M294 346 C312 346 312 264 324 258' },
      { d: 'M378 246 C414 246 446 186 487 168', blue: true },
      { d: 'M817 150 C860 150 916 132 985 148', blue: true },
      { d: 'M817 186 C870 206 930 242 985 256' },
      { d: 'M817 205 C872 240 930 322 985 362', thin: true },
      { d: 'M600 228 C588 320 523 380 523 472' },
      { d: 'M690 228 C740 330 788 392 788 472', thin: true },
      { d: 'M1125 196 V320', thin: true },
    ],
    labels: [
      { text: '指派', x: 420, y: 200, blue: true },
      { text: '验收', x: 884, y: 140, blue: true },
      { text: '发布', x: 902, y: 236 },
      { text: '反馈', x: 886, y: 326, blue: true },
      { text: 'HR', x: 524, y: 330 },
      { text: '动态', x: 730, y: 352, blue: true },
    ],
    dots: ['M378 246 C414 246 446 186 487 168', 'M817 150 C860 150 916 132 985 148'],
    shield: {
      left: 324,
      top: 219,
      icon: ic(ApartmentOutlined),
      label: `任务 #${task.id} · ${task.title}`,
      target: { kind: 'task' },
    },
  };
}

/** 下钻一级：某任务的全部代码提交。 */
export function buildCodeListCanvas(ctx: BuildContext): CanvasModel | null {
  const { task } = ctx;
  if (!task) return null;
  const regions: RegionSpec[] = [
    { zone: 'origin', tab: '1', name: '任务与交付', sub: '所属任务 · 执行人 · 最新发布', left: 10, top: 96, width: 300, height: 300 },
    { zone: 'execute', tab: '2', name: '代码提交', sub: `${task.codeChanges.length} 个提交 · +${task.codeChanges.reduce((s, c) => s + c.insertedLines, 0)} −${task.codeChanges.reduce((s, c) => s + c.deletedLines, 0)} 行`, left: 380, top: 12, width: 545, height: 380 },
    { zone: 'delivery', tab: '3', name: '代码质量', sub: '合并状态 · 改动规模 · 关联发布', left: 965, top: 30, width: 320, height: 480 },
    { zone: 'flow', tab: '4', name: '验收与发布', sub: '验收结论 · 交付发布', left: 380, top: 425, width: 545, height: 120 },
  ];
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

  const cards: CardSpec[] = [
    {
      id: 'task',
      zone: 'origin',
      title: `任务 · #${task.id}`,
      sub: task.title,
      icon: ic(ApartmentOutlined),
      style: box(26, 152, 268, 68),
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
      style: box(26, 232, 268, 68),
      tone: task.assignee ? undefined : 'pending',
      target: { kind: 'person', person: task.assignee, role: '当前执行人' },
    },
    {
      id: 'release',
      zone: 'origin',
      title: `最新发布 · ${latestRelease?.releaseTag ?? '未发布'}`,
      sub: latestRelease ? `${latestRelease.environment} · ${latestRelease.publisherName} · ${day(latestRelease.releasedAt)}` : '暂无发布记录',
      icon: ic(RocketOutlined),
      style: box(26, 312, 268, 68),
      tone: latestRelease ? undefined : 'pending',
      target: { kind: 'release', releaseId: latestRelease?.id ?? null },
      dates: releaseDates,
    },
  ];

  const visibleChanges = task.codeChanges.slice(0, 3);
  if (visibleChanges.length === 0) {
    cards.push({
      id: 'code-empty',
      zone: 'execute',
      title: '暂无代码提交',
      sub: '执行人登记代码变更后，会在下一级展示「提交 → 改动文件 → 代码差异」拓扑',
      icon: ic(CodeOutlined),
      style: box(398, 66, 509, 92),
      className: 'has-drill',
      tone: 'pending',
      target: { kind: 'codeList' },
    });
  }
  visibleChanges.forEach((change, index) => {
    cards.push({
      id: `change-${change.id}`,
      zone: 'execute',
      title: `${sha8(change.commitSha)} · ${change.title}`,
      sub: `${change.authorName} · ${change.branchName} · ${change.changedFiles} 个文件 +${change.insertedLines} −${change.deletedLines}`,
      icon: ic(CodeOutlined),
      style: box(398, 66 + index * 104, 509, 92),
      className: 'railed has-drill',
      metric: { value: day(change.occurredAt), unit: CODE_STATE_LABEL(change.status) },
      drill: { kind: 'commit', changeId: change.id },
      target: { kind: 'code', changeId: change.id },
      tip: change.summary ?? change.title,
      dates: ds(change.occurredAt),
    });
  });

  cards.push(
    {
      id: 'code-status',
      zone: 'delivery',
      title: `提交状态 · ${merged} 个已合并`,
      sub: `开发中 ${inProgress} · 评审中 ${reviewing} · 共 ${task.codeChanges.length} 个提交`,
      icon: ic(BranchesOutlined),
      style: box(985, 100, 280, 96),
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
      style: box(985, 214, 280, 88),
      className: 'railed',
      metric: { value: num(totalFiles), unit: '文件' },
      target: { kind: 'codeList' },
      dates: changeDates,
    },
    {
      id: 'code-release',
      zone: 'delivery',
      title: `关联发布 · ${latestRelease?.releaseTag ?? '未发布'}`,
      sub: latestRelease ? `${latestRelease.publisherName} · ${latestRelease.environment}` : '验收完成后由项目经理登记发布',
      icon: ic(RocketOutlined),
      style: box(985, 320, 280, 88),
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
      style: box(398, 472, 250, 58),
      className: 'sm',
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
      style: box(664, 472, 248, 58),
      className: 'sm',
      tone: latestRelease ? 'green' : 'pending',
      drill: latestRelease ? { kind: 'release', releaseId: latestRelease.id } : undefined,
      target: { kind: 'release', releaseId: latestRelease?.id ?? null },
      dates: releaseDates,
    },
  );

  const wires: WireSpec[] = [
    { d: 'M294 186 C312 186 312 232 324 236' },
    { d: 'M294 266 C308 266 314 252 324 250' },
    { d: 'M294 346 C312 346 312 264 324 258' },
    { d: curve(378, 246, 398, 112), blue: true },
  ];
  if (visibleChanges.length > 0) {
    const lastY = 66 + (visibleChanges.length - 1) * 104 + 46;
    wires.push(
      { d: curve(907, 112, 985, 148), blue: true },
      { d: curve(907, 120, 985, 258), thin: true },
      { d: `M1125 196 V320`, thin: true },
      { d: curve(560, lastY + 30, 523, 472), thin: true },
      { d: curve(720, lastY + 40, 788, 472), thin: true },
    );
  }
  return {
    key: `code-list-${task.id}`,
    regions,
    cards,
    wires,
    labels: [
      { text: '提交', x: 385, y: 196, blue: true },
      { text: '合并', x: 912, y: 140, blue: true },
      { text: '发布', x: 908, y: 236 },
    ],
    dots: visibleChanges.length > 0 ? ['M378 246 C390 246 392 160 398 112', 'M907 112 C940 112 950 140 985 148'] : [],
    shield: { left: 324, top: 219, icon: ic(CodeOutlined), label: '代码变更', target: { kind: 'codeList' } },
  };
}

/** 下钻二级：某次提交的「提交 → 改动文件 → 代码差异」拓扑。 */
export function buildCommitCanvas(ctx: BuildContext): CanvasModel | null {
  const { task } = ctx;
  if (!task) return null;
  const change = task.codeChanges.find((item) => item.id === ctx.changeId) ?? task.codeChanges[0];
  if (!change) return null;

  const regions: RegionSpec[] = [
    { zone: 'origin', tab: '1', name: '提交主体', sub: '提交 · 作者 · 分支', left: 10, top: 96, width: 300, height: 300 },
    { zone: 'execute', tab: '2', name: '改动文件', sub: `${change.changedFiles} 个文件 · +${change.insertedLines} −${change.deletedLines} 行`, left: 380, top: 12, width: 545, height: 380 },
    { zone: 'delivery', tab: '3', name: '验证与发布', sub: '合并状态 · 关联发布 · 所属任务', left: 965, top: 30, width: 320, height: 480 },
    { zone: 'flow', tab: '4', name: '提交摘要', sub: '变更规模 · 变更说明', left: 380, top: 425, width: 545, height: 120 },
  ];

  const linkedRelease = task.releases.find((release) => release.codeChangeId === change.id) ?? null;
  const latestTest = latestTestStage(task);
  const author = personFromTask(task, change.authorName, '代码作者');
  const authorPerson = author.kind === 'person' ? author.person : null;
  const files = change.files ?? [];
  const changeDate = ds(change.occurredAt);

  const cards: CardSpec[] = [
    {
      id: 'commit-subject',
      zone: 'origin',
      title: `提交 · ${sha8(change.commitSha)}`,
      sub: `${change.title}`,
      icon: ic(CodeOutlined),
      style: box(26, 152, 268, 68),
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
      style: box(26, 232, 268, 68),
      target: { kind: 'person', person: authorPerson, role: '代码作者' },
      dates: changeDate,
    },
    {
      id: 'commit-branch',
      zone: 'origin',
      title: `分支 · ${change.branchName}`,
      sub: `${full(change.occurredAt)} 提交`,
      icon: ic(BranchesOutlined),
      style: box(26, 312, 268, 68),
      target: { kind: 'code', changeId: change.id },
      tip: change.branchName,
      dates: changeDate,
    },
  ];

  const visibleFiles = files.slice(0, 4);
  visibleFiles.forEach((file, index) => {
    const left = index % 2 === 0 ? 398 : 664;
    const top = 64 + Math.floor(index / 2) * 84;
    const base = file.path.split('/').pop() ?? file.path;
    const dir = file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : '根目录';
    cards.push({
      id: `file-${file.path}`,
      zone: 'execute',
      title: base,
      sub: `${dir} · +${file.insertedLines} −${file.deletedLines}`,
      icon: ic(FileTextOutlined),
      style: box(left, top, 250, 74),
      className: 'sm',
      target: { kind: 'file', changeId: change.id, path: file.path },
      tip: file.path,
      dates: changeDate,
    });
  });

  if (files.length > 4) {
    cards.push({
      id: 'files-more',
      zone: 'execute',
      title: `其余 ${files.length - 4} 个改动文件`,
      sub: '在提交详情中查看完整文件列表与增删行统计',
      icon: ic(FileTextOutlined),
      style: box(398, 236, 509, 66),
      className: 'has-drill',
      target: { kind: 'code', changeId: change.id },
      dates: changeDate,
    });
  } else {
    cards.push({
      id: 'commit-patch',
      zone: 'execute',
      title: `代码差异 · ${change.hasPatch ? '已附带统一 diff' : '未附代码差异'}`,
      sub: change.hasPatch ? '点击查看这次提交的真实代码改动（+ 新增 / − 删除）' : '登记代码变更时粘贴 git diff 后，可在这里查看差异',
      icon: ic(CodeOutlined),
      style: box(398, 236, 509, 72),
      className: 'has-drill',
      tone: change.hasPatch ? undefined : 'pending',
      target: change.hasPatch
        ? { kind: 'patch', changeId: change.id }
        : { kind: 'code', changeId: change.id },
      dates: changeDate,
    });
  }

  cards.push(
    {
      id: 'commit-status',
      zone: 'delivery',
      title: `提交状态 · ${CODE_STATE_LABEL(change.status)}`,
      sub: `${full(change.occurredAt)} · ${change.changedFiles} 个文件 +${change.insertedLines} −${change.deletedLines}`,
      icon: ic(SyncOutlined),
      style: box(985, 100, 280, 96),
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
      style: box(985, 214, 280, 88),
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
      style: box(985, 320, 280, 88),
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
      style: box(398, 472, 250, 58),
      className: 'sm',
      target: { kind: 'code', changeId: change.id },
      dates: changeDate,
    },
    {
      id: 'commit-summary',
      zone: 'flow',
      title: '变更说明',
      sub: change.summary ?? change.title,
      icon: ic(FileTextOutlined),
      style: box(664, 472, 248, 58),
      className: 'sm',
      target: { kind: 'code', changeId: change.id },
      tip: change.summary ?? change.title,
      dates: changeDate,
    },
  );

  const wires: WireSpec[] = [
    { d: 'M294 186 C312 186 312 232 324 236' },
    { d: 'M294 266 C308 266 314 252 324 250' },
    { d: 'M294 346 C312 346 312 264 324 258' },
    ...(visibleFiles.length > 0
      ? [
          { d: curve(378, 240, 398, 101), blue: true } as WireSpec,
          { d: curve(378, 250, 398, 101), thin: true } as WireSpec,
          { d: curve(914, 101, 985, 148), blue: true } as WireSpec,
          { d: curve(914, 150, 985, 258), thin: true } as WireSpec,
          { d: 'M1125 196 V320', thin: true } as WireSpec,
          { d: curve(560, 308, 523, 472), thin: true } as WireSpec,
          { d: curve(700, 308, 788, 472), thin: true } as WireSpec,
        ]
      : []),
  ];

  return {
    key: `commit-${change.id}`,
    regions,
    cards,
    wires,
    labels: [
      { text: '文件', x: 380, y: 186, blue: true },
      { text: '合并', x: 914, y: 140, blue: true },
      { text: '发布', x: 910, y: 236 },
    ],
    dots: visibleFiles.length > 0 ? ['M378 240 C386 240 390 140 398 101'] : [],
    shield: { left: 324, top: 219, icon: ic(BranchesOutlined), label: `提交 ${sha8(change.commitSha)}`, target: { kind: 'code', changeId: change.id } },
  };
}

/** 下钻一级：测试验收拓扑（验收轮次、验收清单、结论与反馈）。 */
export function buildTestCanvas(ctx: BuildContext): CanvasModel | null {
  const { task, bundle } = ctx;
  if (!task) return null;
  const regions: RegionSpec[] = [
    { zone: 'origin', tab: '1', name: '验收轮次', sub: '评审人 · 结论 · 评分', left: 10, top: 96, width: 300, height: 300 },
    { zone: 'execute', tab: '2', name: '验收清单', sub: `${bundle?.completionPercent ?? 0}% 完成 · ${bundle?.doneWeight ?? 0}/${bundle?.totalWeight ?? 0} 权重`, left: 380, top: 12, width: 545, height: 380 },
    { zone: 'delivery', tab: '3', name: '结论与反馈', sub: '验收评分 · 提出人反馈 · 实施前评估', left: 965, top: 30, width: 320, height: 480 },
    { zone: 'flow', tab: '4', name: '关联交付', sub: '代码变更 · 最终发布', left: 380, top: 425, width: 545, height: 120 },
  ];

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

  const cards: CardSpec[] = [];
  if (records.length > 0) {
    records.slice(-3).forEach((record, index) => {
      const pass = record.conclusion === 'PASS';
      cards.push({
        id: `review-${record.id}`,
        zone: 'origin',
        title: `第 ${record.reviewRound} 轮 · ${pass ? '验收通过' : '退回返工'}`,
        sub: `${record.reviewerName} · 质量 ${record.qualityScore}/5 · 完成度 ${record.completionPercent}%`,
        icon: ic(SafetyCertificateOutlined),
        style: box(26, 152 + index * 80, 268, 68),
        tone: pass ? 'green' : 'warn',
        target: { kind: 'test', recordId: record.id },
        tip: record.commentText ?? undefined,
        dates: ds(record.createdAt),
      });
    });
  } else {
    cards.push({
      id: 'review-empty',
      zone: 'origin',
      title: '暂无验收记录',
      sub: '执行人提交验收后，会生成验收轮次、评分和结论',
      icon: ic(SafetyCertificateOutlined),
      style: box(26, 152, 268, 68),
      tone: 'pending',
      target: { kind: 'test' },
    });
  }
  const usedSlots = Math.max(records.length, 1);
  if (usedSlots < 3) {
    cards.push({
      id: 'review-status',
      zone: 'origin',
      title: `当前状态 · ${sLabel}`,
      sub: task.status === 'REWORK' ? '等待执行人返工后重新提交验收' : '任务流转的最新状态',
      icon: ic(HistoryOutlined),
      style: box(26, 152 + usedSlots * 80, 268, 68),
      target: { kind: 'task' },
    });
  }
  if (usedSlots < 2) {
    cards.push({
      id: 'review-tester',
      zone: 'origin',
      title: `测试 / 验收人 · ${task.tester?.name ?? latestTest?.actorName ?? '待指定'}`,
      sub: task.tester?.title ?? '由项目验收人负责本轮验收',
      icon: ic(UserOutlined),
      style: box(26, 152 + (usedSlots + (usedSlots < 3 ? 1 : 0)) * 80, 268, 68),
      tone: task.tester ? undefined : 'pending',
      target: { kind: 'person', person: task.tester, role: '测试 / 验收' },
    });
  }

  const checklist = [...(bundle?.checklist ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  if (checklist.length === 0) {
    cards.push({
      id: 'checklist-empty',
      zone: 'execute',
      title: '暂未配置验收清单',
      sub: '验收人可在需求详情中维护验收项、权重与完成状态',
      icon: ic(CheckCircleOutlined),
      style: box(398, 64, 509, 74),
      tone: 'pending',
      target: { kind: 'test' },
    });
  }
  checklist.slice(0, 6).forEach((item, index) => {
    const left = index % 2 === 0 ? 398 : 664;
    const top = 64 + Math.floor(index / 2) * 84;
    cards.push({
      id: `checklist-${item.id}`,
      zone: 'execute',
      title: item.title,
      sub: `权重 ${item.weight} · ${item.done ? '已完成' : '未完成'}`,
      icon: ic(item.done ? CheckCircleOutlined : ClockCircleOutlined),
      style: box(left, top, 250, 72),
      className: 'sm',
      tone: item.done ? 'green' : 'pending',
      target: { kind: 'checklist', itemId: item.id },
      tip: item.title,
      dates: checklistDates,
    });
  });
  if (checklist.length > 6) {
    cards.push({
      id: 'checklist-more',
      zone: 'execute',
      title: `另有 ${checklist.length - 6} 项验收清单`,
      sub: '在验收详情抽屉中查看完整清单',
      icon: ic(CheckCircleOutlined),
      style: box(398, 316, 509, 58),
      className: 'has-drill',
      target: { kind: 'test' },
      dates: checklistDates,
    });
    if (checklist.length === 6) {
      // 保持布局稳定，不会到这里
    }
  }

  cards.push(
    {
      id: 'test-conclusion',
      zone: 'delivery',
      title: latestRecord ? `验收结论 · ${latestRecord.conclusion === 'PASS' ? '通过' : '退回返工'}` : '验收结论 · 待验收',
      sub: latestRecord
        ? `${latestRecord.reviewerName} · 质量 ${latestRecord.qualityScore}/5 · 完成度 ${latestRecord.completionPercent}%`
        : '暂无验收记录',
      icon: ic(SafetyCertificateOutlined),
      style: box(985, 100, 280, 96),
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
      style: box(985, 214, 280, 88),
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
      style: box(985, 320, 280, 88),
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
      style: box(398, 472, 250, 58),
      className: 'sm',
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
      style: box(664, 472, 248, 58),
      className: 'sm',
      tone: latestRelease ? 'green' : 'pending',
      drill: latestRelease ? { kind: 'release', releaseId: latestRelease.id } : undefined,
      target: { kind: 'release', releaseId: latestRelease?.id ?? null },
      dates: releaseDates,
    },
  );

  return {
    key: `test-${task.id}`,
    regions,
    cards,
    wires: [
      { d: 'M294 186 C312 186 312 232 324 236' },
      { d: 'M294 266 C308 266 314 252 324 250' },
      { d: 'M378 246 C414 246 446 186 487 168', blue: true },
      { d: 'M817 150 C860 150 916 132 985 148', blue: true },
      { d: 'M817 186 C870 206 930 242 985 256' },
      { d: 'M817 205 C872 240 930 322 985 362', thin: true },
      { d: 'M600 228 C588 320 523 380 523 472' },
      { d: 'M690 228 C740 330 788 392 788 472', thin: true },
      { d: 'M1125 196 V320', thin: true },
    ].slice(0, records.length > 0 ? 9 : 4),
    labels: [
      { text: '评分', x: 420, y: 200, blue: true },
      { text: '清单', x: 884, y: 140, blue: true },
      { text: '反馈', x: 900, y: 236 },
      { text: '评估', x: 900, y: 326, blue: true },
    ],
    dots: ['M378 246 C414 246 446 186 487 168'],
    shield: { left: 324, top: 219, icon: ic(SafetyCertificateOutlined), label: '测试 / 验收', target: { kind: 'test' } },
  };
}

/** 下钻一级：发布拓扑（发布主体、发布说明、关联提交与发布记录）。 */
export function buildReleaseCanvas(ctx: BuildContext): CanvasModel | null {
  const { task, bundle } = ctx;
  if (!task) return null;
  const release = task.releases.find((item) => item.id === ctx.releaseId) ?? task.releases[0];
  if (!release) return null;

  const regions: RegionSpec[] = [
    { zone: 'origin', tab: '1', name: '发布主体', sub: '版本 · 发布人 · 环境', left: 10, top: 96, width: 300, height: 300 },
    { zone: 'execute', tab: '2', name: '发布内容', sub: '发布说明 · 关联提交 · 所属任务', left: 380, top: 12, width: 545, height: 380 },
    { zone: 'delivery', tab: '3', name: '验证与反馈', sub: '验收结论 · 交付反馈 · 发布人', left: 965, top: 30, width: 320, height: 480 },
    { zone: 'flow', tab: '4', name: '发布记录', sub: `该任务共 ${task.releases.length} 次发布`, left: 380, top: 425, width: 545, height: 120 },
  ];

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

  const cards: CardSpec[] = [
    {
      id: 'rel-version',
      zone: 'origin',
      title: `版本 · ${release.releaseTag}`,
      sub: `${release.environment} · ${full(release.releasedAt)}`,
      icon: ic(RocketOutlined),
      style: box(26, 152, 268, 68),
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
      style: box(26, 232, 268, 68),
      target: { kind: 'person', person: publisherPerson, role: '发布人' },
      dates: releaseDate,
    },
    {
      id: 'rel-env',
      zone: 'origin',
      title: `环境 · ${release.environment}`,
      sub: `发布指向 · ${linkedChange ? sha8(linkedChange.commitSha) : '未关联提交'}`,
      icon: ic(DeploymentUnitOutlined),
      style: box(26, 312, 268, 68),
      target: { kind: 'release', releaseId: release.id },
      dates: releaseDate,
    },
    {
      id: 'rel-notes',
      zone: 'execute',
      title: '发布说明',
      sub: release.notes?.trim() || '登记发布时未填写说明',
      icon: ic(FileTextOutlined),
      style: box(487, 78, 330, 150),
      className: 'big',
      metric: { value: day(release.releasedAt), unit: '发布时间' },
      tags: [release.environment, release.releaseTag, linkedChange ? sha8(linkedChange.commitSha) : '未关联提交'],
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
      style: box(394, 258, 160, 86),
      className: 'sm',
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
      style: box(566, 258, 160, 86),
      className: 'sm',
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
      style: box(738, 258, 160, 86),
      className: 'sm',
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
      style: box(985, 100, 280, 96),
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
      style: box(985, 214, 280, 88),
      className: 'railed',
      metric: feedback ? { value: `${feedback.satisfactionScore}★`, unit: '满意度' } : { value: '—', unit: '待反馈' },
      tone: feedback ? undefined : 'pending',
      target: { kind: 'feedback' },
      tip: feedback?.commentText ?? undefined,
      dates: feedbackDates,
    },
    {
      id: 'rel-publisher-card',
      zone: 'delivery',
      title: `发布人 · ${release.publisherName}`,
      sub: `登记发布 · ${full(release.releasedAt)}`,
      icon: ic(UserOutlined),
      style: box(985, 320, 280, 88),
      className: 'railed',
      metric: { value: release.publisherName, unit: '发布人' },
      target: { kind: 'person', person: publisherPerson, role: '发布人' },
      dates: releaseDate,
    },
    {
      id: 'rel-history',
      zone: 'flow',
      title: `发布记录 · ${task.releases.length} 次`,
      sub: task.releases.map((item) => `${item.releaseTag}（${item.environment}）`).join(' · '),
      icon: ic(RocketOutlined),
      style: box(398, 472, 250, 58),
      className: 'sm',
      target: { kind: 'release', releaseId: release.id },
      dates: releaseDates,
    },
    {
      id: 'rel-tests',
      zone: 'flow',
      title: `验收轮次 · ${testRounds} 轮`,
      sub: latestTest ? `${latestTest.label} · ${day(latestTest.occurredAt)}` : '暂无验收记录',
      icon: ic(SafetyCertificateOutlined),
      style: box(664, 472, 248, 58),
      className: 'sm',
      tone: testTone(latestTest),
      target: { kind: 'test', recordId: latestTest?.recordId ?? null },
      dates: testDates,
    },
  ];

  const dots = linkedChange ? ['M378 246 C414 246 446 186 487 168', 'M750 308 C760 380 760 420 760 472'] : [];
  return {
    key: `release-${release.id}`,
    regions,
    cards,
    wires: [
      { d: 'M294 186 C312 186 312 232 324 236' },
      { d: 'M294 266 C308 266 314 252 324 250' },
      { d: 'M294 346 C312 346 312 264 324 258' },
      { d: 'M378 246 C414 246 446 186 487 168', blue: true },
      { d: 'M817 150 C860 150 916 132 985 148', blue: true },
      { d: 'M817 186 C870 206 930 242 985 256' },
      { d: 'M817 205 C872 240 930 322 985 362', thin: true },
      { d: 'M600 228 C588 320 523 380 523 472' },
      { d: 'M690 228 C740 330 788 392 788 472', thin: true },
      { d: 'M1125 196 V320', thin: true },
    ],
    labels: [
      { text: '关联', x: 420, y: 200, blue: true },
      { text: '验收', x: 884, y: 140, blue: true },
      { text: '反馈', x: 900, y: 236 },
      { text: '记录', x: 730, y: 352, blue: true },
    ],
    dots,
    shield: { left: 324, top: 219, icon: ic(RocketOutlined), label: `发布 ${release.releaseTag}`, target: { kind: 'release', releaseId: release.id } },
  };
}

/** 下钻一级：员工 HR 流程拓扑（员工档案、HR 流程事件、员工目录同步）。 */
export function buildHrCanvas(ctx: BuildContext): CanvasModel {
  const { employee, hrEvents } = ctx;
  const regions: RegionSpec[] = [
    { zone: 'origin', tab: '1', name: '员工档案', sub: '姓名 · 岗位 · 部门', left: 10, top: 96, width: 300, height: 300 },
    { zone: 'execute', tab: '2', name: 'HR 流程', sub: `${hrEvents.filter((e) => e.source === 'HR').length} 条人事流程 · 入转调离 / 权限`, left: 380, top: 12, width: 545, height: 380 },
    { zone: 'delivery', tab: '3', name: '员工目录同步', sub: `${hrEvents.filter((e) => e.source === 'DIRECTORY').length} 条目录与账号事件`, left: 965, top: 30, width: 320, height: 480 },
    { zone: 'flow', tab: '4', name: '流程状态', sub: '已完成 · 待处理', left: 380, top: 425, width: 545, height: 120 },
  ];

  const hrList = hrEvents.filter((event) => event.source === 'HR');
  const dirList = hrEvents.filter((event) => event.source === 'DIRECTORY');
  const completed = hrEvents.filter((event) => event.status === 'COMPLETED').length;
  const pending = hrEvents.filter((event) => event.status === 'PENDING' || event.status === 'IN_PROGRESS').length;
  const pendingEvent = [...hrList, ...dirList].find((event) => event.status === 'PENDING' || event.status === 'IN_PROGRESS');

  const stateLabel = employee.status === 'ACTIVE' ? '在职' : employee.status;
  const cards: CardSpec[] = [
    {
      id: 'hr-employee',
      zone: 'origin',
      title: `员工 · ${employee.name}`,
      sub: `${employee.employeeNo} · ${stateLabel}`,
      icon: ic(IdcardOutlined),
      style: box(26, 152, 268, 68),
      target: { kind: 'hrSummary' },
    },
    {
      id: 'hr-title',
      zone: 'origin',
      title: `岗位 · ${employee.title ?? '未分配'}`,
      sub: employee.department ?? '未分配部门',
      icon: ic(SolutionOutlined),
      style: box(26, 232, 268, 68),
      target: { kind: 'hrSummary' },
    },
    {
      id: 'hr-dept',
      zone: 'origin',
      title: `部门 · ${employee.department ?? '未分配'}`,
      sub: `${stateLabel} · 员工目录 ${dirList.length} 条记录`,
      icon: ic(TeamOutlined),
      style: box(26, 312, 268, 68),
      target: { kind: 'hrSummary' },
    },
  ];

  const eventCard = (
    event: HrWorkflowEventNode,
    key: string,
    zone: string,
    style: CSSProperties,
    className?: string,
    withMetric = false,
  ): CardSpec => {
    const done = event.status === 'COMPLETED';
    return {
      id: key,
      zone,
      title: event.title,
      sub: `${hrStatusLabel(event.status)} · ${event.actorName ?? 'HR 系统'} · ${day(event.occurredAt)}`,
      icon: ic(done ? CheckCircleOutlined : ClockCircleOutlined),
      style,
      className,
      tone: done ? 'green' : 'pending',
      metric: withMetric ? { value: day(event.occurredAt), unit: hrStatusLabel(event.status) } : undefined,
      target: { kind: 'hrEvent', eventKey: `${event.source}-${event.id}` },
      tip: event.detail ?? event.title,
      dates: ds(event.occurredAt),
    };
  };

  if (hrList.length === 0) {
    cards.push({
      id: 'hr-empty',
      zone: 'execute',
      title: '暂无 HR 流程事件',
      sub: '人事流程会随入职、调动、权限申请等事项同步到这里',
      icon: ic(TeamOutlined),
      style: box(398, 64, 509, 74),
      tone: 'pending',
      target: { kind: 'hrSummary' },
    });
  } else {
    hrList.slice(0, 6).forEach((event, index) => {
      const left = index % 2 === 0 ? 398 : 664;
      const top = 64 + Math.floor(index / 2) * 84;
      cards.push(eventCard(event, `hr-event-${event.id}`, 'execute', box(left, top, 250, 74), 'sm'));
    });
    if (hrList.length > 6) {
      cards.push({
        id: 'hr-more',
        zone: 'execute',
        title: `其余 ${hrList.length - 6} 条 HR 流程`,
        sub: '在抽屉中查看完整 HR 流程记录',
        icon: ic(TeamOutlined),
        style: box(398, 316, 509, 58),
        className: 'has-drill',
        target: { kind: 'hrSummary' },
        dates: hrList.slice(6).map((event) => event.occurredAt),
      });
    }
  }

  if (dirList.length === 0) {
    cards.push({
      id: 'dir-empty',
      zone: 'delivery',
      title: '暂无目录同步记录',
      sub: '员工建档、角色同步、外部账号绑定会记录在这里',
      icon: ic(SyncOutlined),
      style: box(985, 100, 280, 96),
      tone: 'pending',
      target: { kind: 'hrSummary' },
    });
  } else {
    dirList.slice(0, 3).forEach((event, index) => {
      cards.push(eventCard(event, `dir-event-${event.id}`, 'delivery', box(985, 100 + index * 108, 280, 88), 'railed', true));
    });
    if (dirList.length > 3) {
      cards.push({
        id: 'dir-more',
        zone: 'delivery',
        title: `其余 ${dirList.length - 3} 条目录事件`,
        sub: '员工目录同步历史',
        icon: ic(SyncOutlined),
        style: box(985, 100 + 3 * 108, 280, 68),
        className: 'has-drill',
        target: { kind: 'hrSummary' },
        dates: dirList.slice(3).map((event) => event.occurredAt),
      });
    }
  }

  cards.push(
    {
      id: 'hr-done',
      zone: 'flow',
      title: `已完成 · ${completed} 条`,
      sub: `共 ${hrEvents.length} 条人事与目录事件`,
      icon: ic(CheckCircleOutlined),
      style: box(398, 472, 250, 58),
      className: 'sm',
      tone: completed > 0 ? 'green' : 'pending',
      target: { kind: 'hrSummary' },
      dates: hrEvents.filter((event) => event.status === 'COMPLETED').map((event) => event.occurredAt),
    },
    {
      id: 'hr-pending',
      zone: 'flow',
      title: `待处理 · ${pending} 条`,
      sub: pending > 0 ? `${pendingEvent?.title ?? '待办流程'} · 等待经办` : '暂无待办流程',
      icon: ic(ClockCircleOutlined),
      style: box(664, 472, 248, 58),
      className: 'sm',
      tone: pending > 0 ? 'warn' : 'pending',
      target: pendingEvent ? { kind: 'hrEvent', eventKey: `${pendingEvent.source}-${pendingEvent.id}` } : { kind: 'hrSummary' },
      dates: hrEvents
        .filter((event) => event.status === 'PENDING' || event.status === 'IN_PROGRESS')
        .map((event) => event.occurredAt),
    },
  );

  const wires: WireSpec[] = [
    { d: 'M294 186 C312 186 312 232 324 236' },
    { d: 'M294 266 C308 266 314 252 324 250' },
    { d: 'M294 346 C312 346 312 264 324 258' },
  ];
  if (hrList.length > 0) {
    wires.push(
      { d: curve(378, 246, 398, 101), blue: true },
      { d: curve(650, 101, 985, 148), blue: true },
      { d: curve(700, 180, 985, 258), thin: true },
      { d: 'M1125 196 V320', thin: true },
      { d: curve(560, 260, 523, 472), thin: true },
      { d: curve(720, 260, 788, 472), thin: true },
    );
  }
  return {
    key: `hr-${employee.id}`,
    regions,
    cards,
    wires,
    labels: [
      { text: '流程', x: 418, y: 200, blue: true },
      { text: '目录', x: 906, y: 140, blue: true },
      { text: '同步', x: 900, y: 236 },
      { text: '状态', x: 730, y: 352, blue: true },
    ],
    dots: hrList.length > 0 ? ['M378 246 C386 246 390 140 398 101'] : [],
    shield: { left: 324, top: 219, icon: ic(IdcardOutlined), label: `${employee.name} · ${employee.employeeNo}`, target: { kind: 'hrSummary' } },
  };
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