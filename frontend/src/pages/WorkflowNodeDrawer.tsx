import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Modal } from 'antd';
import { useNavigate } from 'react-router-dom';
import {
  ApartmentOutlined,
  AuditOutlined,
  CheckCircleOutlined,
  CheckSquareOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  CloseOutlined,
  CodeOutlined,
  CopyOutlined,
  EditOutlined,
  ExperimentOutlined,
  FieldTimeOutlined,
  FileTextOutlined,
  IdcardOutlined,
  InboxOutlined,
  InfoCircleOutlined,
  MessageOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  PlusCircleOutlined,
  ProjectOutlined,
  RedoOutlined,
  RightOutlined,
  RocketOutlined,
  RollbackOutlined,
  SafetyCertificateOutlined,
  ScheduleOutlined,
  SendOutlined,
  SolutionOutlined,
  StopOutlined,
  SwapOutlined,
  SyncOutlined,
  TeamOutlined,
  UserOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { topologyApi } from '../api/endpoints';
import { describeError } from '../api/http';
import type {
  EmployeeWorkflowTopologyResponse,
  EvaluationBundleResponse,
  HrWorkflowEventNode,
  ProjectResponse,
  WorkflowStageNode,
  WorkflowTaskNode,
} from '../api/types';
import { PROJECT_ROLE_META, PRIORITY_META } from '../ui/meta';
import DeliveryForm from './DeliveryForm';
import { extractFilePatch, hrStatusLabel, statusLabel } from './workflowCanvas';
import type { DrillState, NodeTarget } from './workflowCanvas';

export interface DrawerContext {
  employee: EmployeeWorkflowTopologyResponse['employee'];
  workflow: EmployeeWorkflowTopologyResponse | null;
  task: WorkflowTaskNode | null;
  bundle: EvaluationBundleResponse | null;
  projects: ProjectResponse[];
  admin: boolean;
  canRegisterCode: boolean;
  canRegisterRelease: boolean;
}

interface Props {
  target: NodeTarget | null;
  ctx: DrawerContext;
  onClose: () => void;
  onTarget: (target: NodeTarget) => void;
  onDrill: (drill: DrillState) => void;
  onOpenEmployee: (employeeId: number, keepTaskId?: number) => void;
  onSaved: () => void;
  toast: (text: string) => void;
}

interface ViewData {
  dtype: string;
  title: string;
  icon: ReactNode;
  wide?: boolean;
  desc?: string | null;
  kv: Array<[string, ReactNode]>;
  sections?: Array<{ title: string; node: ReactNode }>;
  note?: string;
  copy?: { text: string; label: string };
  primary?: { label: string; run: () => void };
  actions?: ReactNode;
}

const CHANGE_STATUS: Record<string, string> = {
  IN_PROGRESS: '开发中',
  READY: '待评审',
  REVIEW: '评审中',
  MERGED: '已合并',
};

const full = (value?: string | null) => (value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '—');

function lineKind(line: string): string {
  if (line.startsWith('diff --git') || line.startsWith('--- ') || line.startsWith('+++ ') || line.startsWith('new file') || line.startsWith('index ')) {
    return 'header';
  }
  if (line.startsWith('@@')) return '@@';
  if (line.startsWith('+')) return '+';
  if (line.startsWith('-')) return '-';
  return 'plain';
}

/** 交付动态流转明细左侧图标：按阶段类型与状态区分（待处理 / 返工 / 各业务动作） */
function stageIcon(stage: WorkflowStageNode): ReactNode {
  if (stage.state === 'pending') return <ClockCircleOutlined />;
  if (stage.state === 'rework') return <RollbackOutlined />;
  const label = stage.label ?? '';
  switch (stage.key) {
    case 'REQUEST':
      return <PlusCircleOutlined />;
    case 'CODE':
      return <CodeOutlined />;
    case 'RELEASE':
      return <RocketOutlined />;
    case 'TEST':
      return label.includes('退回') ? <RollbackOutlined /> : <CheckCircleOutlined />;
    case 'FEEDBACK_SUBMITTED':
      return <MessageOutlined />;
    case 'PROGRESS_UPDATED':
      return <FieldTimeOutlined />;
    case 'ASSIGNED':
      return <UserSwitchOutlined />;
    case 'CLAIMED':
      return <UserOutlined />;
    case 'TRANSFERRED':
      return <SwapOutlined />;
    case 'COMMENTED':
      return <MessageOutlined />;
    case 'WITHDRAWN':
      return <RollbackOutlined />;
    case 'REOPENED':
      return <RedoOutlined />;
    case 'UPDATED':
      return <EditOutlined />;
    case 'EVALUATION_SAVED':
      return <AuditOutlined />;
    case 'CHECKLIST_UPDATED':
      return <CheckSquareOutlined />;
    default:
      break;
  }
  if (label === '需求发起') return <PlusCircleOutlined />;
  if (label === '代码变更') return <CodeOutlined />;
  if (label === '发布' || label === '发布标记') return <RocketOutlined />;
  if (label === '交付反馈') return <MessageOutlined />;
  if (label === '登记工时') return <FieldTimeOutlined />;
  if (label === '分派任务') return <UserSwitchOutlined />;
  if (label === '领取任务') return <UserOutlined />;
  if (label === '转派任务') return <SwapOutlined />;
  if (label === '提交需求') return <SendOutlined />;
  if (label === '开始分诊') return <ScheduleOutlined />;
  if (label === '待领取') return <InboxOutlined />;
  if (label === '进行中') return <PlayCircleOutlined />;
  if (label === '提交验收') return <ExperimentOutlined />;
  if (label === '已完成') return <CheckCircleOutlined />;
  if (label === '已拒绝') return <StopOutlined />;
  if (label === '挂起') return <PauseCircleOutlined />;
  if (label === '返工') return <RollbackOutlined />;
  if (label === '取消') return <CloseCircleOutlined />;
  if (label === '草稿') return <FileTextOutlined />;
  return <CheckCircleOutlined />;
}

function PatchViewer({ taskId, changeId, path, hasPatch }: { taskId: number; changeId: number; path?: string; hasPatch: boolean }) {
  const [state, setState] = useState<{ loading: boolean; text?: string; error?: string }>({ loading: hasPatch });

  useEffect(() => {
    if (!hasPatch) {
      setState({ loading: false });
      return undefined;
    }
    let alive = true;
    setState({ loading: true });
    topologyApi
      .codePatch(taskId, changeId)
      .then((raw) => {
        if (!alive) return;
        const text = typeof raw === 'string' ? raw : String(raw ?? '');
        setState({ loading: false, text: path ? extractFilePatch(text, path) : text });
      })
      .catch((error) => {
        if (alive) setState({ loading: false, error: describeError(error) });
      });
    return () => {
      alive = false;
    };
  }, [taskId, changeId, path, hasPatch]);

  if (!hasPatch) {
    return <div className="hintline">这次提交登记时未附带统一 diff 补丁。</div>;
  }
  if (state.loading) {
    return <div className="hintline">正在从 PostgreSQL 加载代码差异……</div>;
  }
  if (state.error) {
    return <div className="hintline">代码差异加载失败：{state.error}</div>;
  }
  if (!state.text) {
    return <div className="hintline">没有可展示的代码差异。</div>;
  }
  return (
    <div className="wf-patch">
      <pre aria-label="代码差异">
        {state.text.split('\n').map((line, index) => (
          <span key={index} data-line={lineKind(line)}>
            {line || ' '}
            {'\n'}
          </span>
        ))}
      </pre>
    </div>
  );
}

export default function WorkflowNodeDrawer({ target, ctx, onClose, onTarget, onDrill, onOpenEmployee, onSaved, toast }: Props) {
  const navigate = useNavigate();
  const [modal, setModal] = useState<'code' | 'release' | null>(null);

  useEffect(() => {
    if (!target) setModal(null);
  }, [target]);

  const handleClose = () => {
    setModal(null);
    onClose();
  };

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`已复制${label}`);
    } catch {
      toast('复制失败，请手动选择文本');
    }
  };

  const { employee, workflow, task, bundle, projects, admin } = ctx;

  function buildView(): ViewData | null {
    if (!target) return null;

    if (target.kind === 'person') {
      const person = target.person;
      if (!person) {
        return {
          dtype: target.role,
          title: `${target.role} · 未记录`,
          icon: <UserOutlined />,
          desc: '这个环节还没有对应的人员记录，待流程继续流转后会自动补齐。',
          kv: [['环节', target.role]],
          note: '节点数据来自任务流转、代码提交、验收与发布记录。',
          primary: { label: '打开成员与权限', run: () => navigate('/org') },
        };
      }
      const keep = task && task.participants.some((p) => p.id === person.id) ? task.id : undefined;
      return {
        dtype: '参与人 · 组织角色',
        title: person.name,
        icon: <UserOutlined />,
        desc: `${person.role} · ${person.title ?? '员工'}`,
        kv: [
          ['姓名', person.name],
          ['工号', person.employeeNo ?? '—'],
          ['岗位', person.title ?? '—'],
          ['职责', person.role],
          ['当前任务', task ? `#${task.id} ${task.title}` : '—'],
        ],
        note: '切换员工后会保留当前任务上下文，可直接查看该员工在这项任务里的上下游关系。',
        copy: person.employeeNo ? { text: person.employeeNo, label: '工号' } : undefined,
        primary: admin
          ? { label: `查看 ${person.name} 的工作流`, run: () => onOpenEmployee(person.id, keep) }
          : { label: '打开成员与权限', run: () => navigate('/org') },
      };
    }

    if (target.kind === 'project') {
      const p = task ? projects.find((item) => item.id === task.projectId) : undefined;
      if (!task) return null;
      const role = p?.myRole ? PROJECT_ROLE_META[p.myRole]?.label ?? p.myRole : '平台管理员';
      return {
        dtype: '所属项目',
        title: p?.name ?? task.projectName ?? `项目 #${task.projectId}`,
        icon: <ProjectOutlined />,
        desc: p?.description ?? '任务归属的项目与交付上下文。',
        kv: [
          ['项目编码', p?.code ?? task.projectCode ?? '—'],
          ['项目名称', p?.name ?? task.projectName ?? '—'],
          ['我的角色', role],
          ['项目成员', p ? `${p.memberCount} 人` : '—'],
          ['当前任务', `#${task.id} ${task.title}`],
        ],
        note: '项目成员与角色变更会记录在审计日志中。',
        copy: { text: p?.code ?? task.projectCode ?? String(task.projectId), label: '项目编码' },
        primary: { label: '打开项目列表', run: () => navigate('/projects') },
      };
    }

    if (target.kind === 'task') {
      if (!task) return null;
      const sLabel = statusLabel(task.status);
      const pLabel = PRIORITY_META[task.priority]?.label ?? task.priority;
      const latestRelease = task.releases[0];
      const late = task.stages.filter((stage) => !!stage.occurredAt).slice(-8).reverse();
      return {
        dtype: '任务核心',
        title: task.title,
        icon: <ApartmentOutlined />,
        desc: `${task.projectName ?? '未归属项目'} · 任务 #${task.id} · ${task.projectCode ?? ''}`,
        kv: [
          ['状态', sLabel],
          ['优先级', `${pLabel}优先级`],
          ['登记工时', `${task.spentHours} 小时`],
          ['发起时间', full(task.createdAt)],
          ['完成时间', task.completedAt ? full(task.completedAt) : '—'],
          ['发起者', task.requester ? `${task.requester.name}（${task.requester.title ?? '员工'}）` : '—'],
          ['业务负责人', task.businessOwner ? task.businessOwner.name : '—'],
          ['当前执行人', task.assignee ? task.assignee.name : '待分派'],
          ['测试 / 验收', task.tester ? task.tester.name : '暂无验收记录'],
          ['最终发布', latestRelease ? `${latestRelease.releaseTag} · ${latestRelease.environment} · ${latestRelease.publisherName}` : '未登记发布'],
        ],
        sections: [
          {
            title: `交付动态 · ${late.length} 条`,
            node: (
              <div className="wf-list">
                {late.map((stage, index) => (
                  <button type="button" className="wf-row" key={`${stage.key}-${index}`} onClick={() => onTarget({ kind: 'stages', stageRecordId: stage.recordId })}>
                    <span className="ic">{stage.state === 'rework' ? <ClockCircleOutlined /> : <CheckCircleOutlined />}</span>
                    <span className="info">
                      <strong>{stage.label}</strong>
                      <small>
                        {stage.actorName ?? '系统'} · {full(stage.occurredAt)}
                        {stage.detail ? ` · ${stage.detail}` : ''}
                      </small>
                    </span>
                  </button>
                ))}
              </div>
            ),
          },
        ],
        note: '以上全部字段与动态来自 PostgreSQL 中的需求、活动、验收、代码提交与发布记录。',
        copy: { text: `REQ-${task.id}`, label: '需求编号' },
        primary: { label: '打开完整需求', run: () => navigate(`/requirements?open=${task.id}&projectId=${task.projectId}`) },
      };
    }

    if (target.kind === 'participants') {
      if (!task) return null;
      return {
        dtype: '协作网络',
        title: `参与者 · ${task.participants.length} 人`,
        icon: <TeamOutlined />,
        desc: '发起者、业务负责人、执行人、代码作者、验收人、分派人、发布人等角色共同构成这项任务的协作网络。',
        kv: [
          ['任务', `#${task.id} ${task.title}`],
          ['参与人数', `${task.participants.length} 人`],
          ['当前执行人', task.assignee?.name ?? '待分派'],
          ['测试 / 验收', task.tester?.name ?? '暂无验收记录'],
        ],
        sections: [
          {
            title: '成员与职责',
            node: (
              <div className="wf-people">
                {task.participants.map((person) => (
                  <div className="wf-person" key={person.id}>
                    <span className="av">{person.name.slice(0, 1)}</span>
                    <div className="info">
                      <strong>{person.name}</strong>
                      <small>
                        {person.role} · {person.title ?? '员工'}
                        {person.employeeNo ? ` · ${person.employeeNo}` : ''}
                      </small>
                    </div>
                    {admin && (
                      <button type="button" className="link" onClick={() => onOpenEmployee(person.id, task.id)}>
                        <SwapOutlined /> 查看工作流
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ),
          },
        ],
        note: '点击成员右侧的「查看工作流」，会在保留当前任务的情况下切换到该员工的工作流拓扑。',
        primary: { label: '返回任务核心', run: () => onTarget({ kind: 'task' }) },
      };
    }

    if (target.kind === 'codeList') {
      if (!task) return null;
      const merged = task.codeChanges.filter((c) => c.status === 'MERGED').length;
      const reviewing = task.codeChanges.filter((c) => c.status === 'READY' || c.status === 'REVIEW').length;
      const developing = task.codeChanges.filter((c) => c.status === 'IN_PROGRESS').length;
      return {
        dtype: '代码变更',
        title: `${task.codeChanges.length} 个提交 · ${task.projectName ?? '项目'}`,
        icon: <CodeOutlined />,
        desc: `代码变更事实来自 PostgreSQL 的提交记录：已合并 ${merged} 个，评审中 ${reviewing} 个，开发中 ${developing} 个。`,
        actions: ctx.canRegisterCode && (
          <div className="wf-drawer-actions">
            <button type="button" className="mini-btn primary" onClick={() => setModal('code')}>
              <CodeOutlined /> 登记代码变更
            </button>
          </div>
        ),
        kv: [
          ['所属任务', `#${task.id} ${task.title}`],
          ['提交数量', `${task.codeChanges.length} 个`],
          ['改动文件', `${task.codeChanges.reduce((s, c) => s + c.changedFiles, 0)} 个`],
          ['增删行', `+${task.codeChanges.reduce((s, c) => s + c.insertedLines, 0)} −${task.codeChanges.reduce((s, c) => s + c.deletedLines, 0)}`],
        ],
        sections: task.codeChanges.length > 0
          ? [
              {
                title: '提交记录',
                node: (
                  <div className="wf-list">
                    {task.codeChanges.map((change) => (
                      <button type="button" className="wf-row" key={change.id} onClick={() => onTarget({ kind: 'code', changeId: change.id })}>
                        <span className="ic"><CodeOutlined /></span>
                        <span className="info">
                          <strong>{change.commitSha.slice(0, 8)} · {change.title}</strong>
                          <small>
                            {change.authorName} · {change.branchName} · {change.changedFiles} 个文件 +{change.insertedLines} −{change.deletedLines} · {full(change.occurredAt)}
                          </small>
                        </span>
                        <span className="rt">{CHANGE_STATUS[change.status] ?? change.status}</span>
                      </button>
                    ))}
                  </div>
                ),
              },
            ]
          : [],
        note: '点击「下钻代码变更拓扑」进入下一级画布，可继续下钻到某次提交的改动文件与代码差异。',
        copy: { text: `#${task.id}`, label: '任务编号' },
        primary: { label: '下钻代码变更拓扑', run: () => onDrill({ kind: 'code-list' }) },
      };
    }

    if (target.kind === 'patch') {
      if (!task) return null;
      const change = task.codeChanges.find((item) => item.id === target.changeId);
      if (!change) return null;
      return {
        dtype: `代码差异 · ${change.commitSha.slice(0, 8)}`,
        title: change.title,
        icon: <CodeOutlined />,
        wide: true,
        desc: change.summary ?? change.title,
        kv: [
          ['提交', <code className="hash" key="sha">{change.commitSha}</code>],
          ['分支', change.branchName],
          ['作者', change.authorName],
          ['涉及文件', `${change.changedFiles} 个 · +${change.insertedLines} −${change.deletedLines}`],
        ],
        sections: [
          {
            title: '统一差异（git diff）',
            node: <PatchViewer taskId={task.id} changeId={change.id} hasPatch={change.hasPatch} />,
          },
        ],
        note: '代码差异为登记代码变更时一并保存的原始补丁文本。',
        copy: { text: change.commitSha, label: '提交哈希' },
        primary: { label: '打开所属提交', run: () => onTarget({ kind: 'code', changeId: change.id }) },
      };
    }

    if (target.kind === 'code') {
      if (!task) return null;
      const change = task.codeChanges.find((item) => item.id === target.changeId);
      if (!change) return null;
      const release = task.releases.find((item) => item.codeChangeId === change.id) ?? null;
      const files = change.files ?? [];
      return {
        dtype: `代码变更 · ${change.commitSha.slice(0, 8)}`,
        title: change.title,
        icon: <CodeOutlined />,
        desc: change.summary ?? '该提交未填写变更说明。',
        kv: [
          ['提交哈希', <code className="hash" key="sha">{change.commitSha}</code>],
          ['分支', change.branchName],
          ['状态', CHANGE_STATUS[change.status] ?? change.status],
          ['作者', change.authorName],
          ['提交时间', full(change.occurredAt)],
          ['改动文件', `${change.changedFiles} 个`],
          ['增删行', `+${change.insertedLines} 新增 · −${change.deletedLines} 删除`],
          ['关联发布', release ? `${release.releaseTag} · ${release.environment}` : '未关联发布'],
        ],
        sections: [
          ...(files.length > 0
            ? [
                {
                  title: `改动文件 · ${files.length} 个`,
                  node: (
                    <div className="wf-list">
                      {files.map((file) => (
                        <button type="button" className="wf-file" key={file.path} onClick={() => onTarget({ kind: 'file', changeId: change.id, path: file.path })}>
                          <FileTextOutlined />
                          <code>{file.path}</code>
                          <span>
                            <b className="wf-added">+{file.insertedLines}</b> <b className="wf-removed">−{file.deletedLines}</b>
                          </span>
                        </button>
                      ))}
                    </div>
                  ),
                },
              ]
            : []),
          ...(release
            ? [
                {
                  title: '关联发布',
                  node: (
                    <div className="wf-list">
                      <button type="button" className="wf-row" onClick={() => onTarget({ kind: 'release', releaseId: release.id })}>
                        <span className="ic"><RocketOutlined /></span>
                        <span className="info">
                          <strong>{release.releaseTag}</strong>
                          <small>{release.publisherName} · {release.environment} · {full(release.releasedAt)}</small>
                        </span>
                      </button>
                    </div>
                  ),
                },
              ]
            : []),
          {
            title: '代码差异',
            node: <PatchViewer taskId={task.id} changeId={change.id} hasPatch={change.hasPatch} />,
          },
        ],
        note: '点击「下钻提交文件拓扑」可查看这次提交在画布中的「提交 → 改动文件 → 代码差异」关系。',
        copy: { text: change.commitSha, label: '提交哈希' },
        primary: { label: '下钻提交文件拓扑', run: () => onDrill({ kind: 'commit', changeId: change.id }) },
      };
    }

    if (target.kind === 'file') {
      if (!task) return null;
      const change = task.codeChanges.find((item) => item.id === target.changeId);
      const file = change?.files?.find((item) => item.path === target.path);
      if (!change || !file) return null;
      const base = file.path.split('/').pop() ?? file.path;
      return {
        dtype: `改动文件 · ${change.commitSha.slice(0, 8)}`,
        title: base,
        icon: <FileTextOutlined />,
        wide: true,
        desc: file.path,
        kv: [
          ['完整路径', <code className="hash" key="path">{file.path}</code>],
          ['新增行', <b className="wf-added" key="add">+{file.insertedLines}</b>],
          ['删除行', <b className="wf-removed" key="del">−{file.deletedLines}</b>],
          ['所属提交', `${change.commitSha.slice(0, 8)} · ${change.title}`],
          ['作者', change.authorName],
          ['分支', change.branchName],
        ],
        sections: [
          {
            title: '文件代码差异',
            node: <PatchViewer taskId={task.id} changeId={change.id} path={file.path} hasPatch={change.hasPatch} />,
          },
        ],
        note: '文件级差异从该提交的统一补丁中按文件路径切分而来。',
        copy: { text: file.path, label: '文件路径' },
        primary: { label: '打开所属提交', run: () => onTarget({ kind: 'code', changeId: change.id }) },
      };
    }

    if (target.kind === 'test') {
      if (!task) return null;
      const records = [...(bundle?.acceptanceRecords ?? [])].sort((a, b) => a.reviewRound - b.reviewRound);
      const record = records.find((item) => item.id === target.recordId) ?? records[records.length - 1] ?? null;
      const latestTest = [...task.stages].reverse().find((stage) => stage.key === 'TEST') ?? null;
      return {
        dtype: '测试 / 验收',
        title: record
          ? `第 ${record.reviewRound} 轮 · ${record.conclusion === 'PASS' ? '验收通过' : '退回返工'}`
          : latestTest?.label ?? '测试 / 验收',
        icon: <SafetyCertificateOutlined />,
        desc: record?.commentText ?? latestTest?.detail ?? '暂无验收记录，验收人提交验收结论后会在这里展示评分、完成度与评语。',
        kv: record
          ? [
              ['验收人', record.reviewerName],
              ['验收轮次', `第 ${record.reviewRound} 轮`],
              ['结论', record.conclusion === 'PASS' ? '验收通过' : '退回返工'],
              ['质量评分', `${record.qualityScore} / 5`],
              ['清单完成度', `${record.completionPercent}%`],
              ['验收时间', full(record.createdAt)],
              ['任务状态', statusLabel(task.status)],
            ]
          : [
              ['任务状态', statusLabel(task.status)],
              ['验收轮次', '暂无'],
              ['清单完成度', `${bundle?.completionPercent ?? 0}%`],
            ],
        sections: [
          ...(records.length > 0
            ? [
                {
                  title: `验收轮次 · ${records.length} 轮`,
                  node: (
                    <div className="wf-list">
                      {records.map((item) => (
                        <button type="button" className="wf-row" key={item.id} onClick={() => onTarget({ kind: 'test', recordId: item.id })}>
                          <span className="ic">{item.conclusion === 'PASS' ? <CheckCircleOutlined /> : <ClockCircleOutlined />}</span>
                          <span className="info">
                            <strong>第 {item.reviewRound} 轮 · {item.conclusion === 'PASS' ? '验收通过' : '退回返工'}</strong>
                            <small>{item.reviewerName} · 质量 {item.qualityScore}/5 · 完成度 {item.completionPercent}% · {full(item.createdAt)}</small>
                            {item.commentText && <small>{item.commentText}</small>}
                          </span>
                        </button>
                      ))}
                    </div>
                  ),
                },
              ]
            : []),
          ...((bundle?.checklist?.length ?? 0) > 0
            ? [
                {
                  title: `验收清单 · ${bundle?.doneWeight ?? 0}/${bundle?.totalWeight ?? 0} 权重`,
                  node: (
                    <div className="wf-list">
                      {[...(bundle?.checklist ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id).map((item) => (
                        <button type="button" className="wf-row" key={item.id} onClick={() => onTarget({ kind: 'checklist', itemId: item.id })}>
                          <span className="ic">{item.done ? <CheckCircleOutlined /> : <ClockCircleOutlined />}</span>
                          <span className="info">
                            <strong>{item.title}</strong>
                            <small>权重 {item.weight} · {item.done ? '已完成' : '未完成'}</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  ),
                },
              ]
            : []),
        ],
        note: '验收轮次来自验收记录表，验收清单与完成度来自评估模块的实时汇总。',
        copy: record ? { text: `ROUND-${record.id}`, label: '验收记录编号' } : undefined,
        primary: { label: '下钻测试验收拓扑', run: () => onDrill({ kind: 'test' }) },
      };
    }

    if (target.kind === 'checklist') {
      if (!task) return null;
      const item = bundle?.checklist?.find((entry) => entry.id === target.itemId);
      if (!item) return null;
      return {
        dtype: '验收清单项',
        title: item.title,
        icon: <CheckCircleOutlined />,
        desc: item.done ? '该验收项已完成，并通过验收人确认。' : '该验收项尚未完成，验收前需要执行人补齐。',
        kv: [
          ['权重', String(item.weight)],
          ['状态', item.done ? '已完成' : '未完成'],
          ['排序', String(item.sortOrder)],
          ['所属任务', `#${task.id} ${task.title}`],
          ['清单完成度', `${bundle?.completionPercent ?? 0}%`],
        ],
        note: '验收清单由验收人在需求详情中维护，验收评分时按已完成权重计算完成度。',
        copy: { text: `ITEM-${item.id}`, label: '清单项编号' },
        primary: { label: '下钻测试验收拓扑', run: () => onDrill({ kind: 'test' }) },
      };
    }

    if (target.kind === 'feedback') {
      if (!task) return null;
      const fb = bundle?.feedback ?? null;
      return {
        dtype: '交付反馈',
        title: fb ? `满意 ${fb.satisfactionScore} 分 · 及时 ${fb.timelinessScore} 分` : '暂无交付反馈',
        icon: <MessageOutlined />,
        desc: fb ? (fb.commentText ?? '发起人未填写文字反馈。') : '验收完成后由需求发起人提交反馈，记录满意度与及时性评分。',
        kv: fb
          ? [
              ['提出人', fb.requesterName],
              ['满意度', `${fb.satisfactionScore} / 5`],
              ['及时性', `${fb.timelinessScore} / 5`],
              ['反馈时间', full(fb.createdAt)],
              ['所属任务', `#${task.id} ${task.title}`],
            ]
          : [['所属任务', `#${task.id} ${task.title}`], ['任务状态', statusLabel(task.status)]],
        note: '反馈评分与评语直接用于交付质量复盘。',
        copy: fb ? { text: `REQ-${task.id}-FEEDBACK`, label: '反馈编号' } : undefined,
        primary: { label: '下钻测试验收拓扑', run: () => onDrill({ kind: 'test' }) },
      };
    }

    if (target.kind === 'evaluation') {
      if (!task) return null;
      const ev = bundle?.evaluation ?? null;
      return {
        dtype: '实施前评估',
        title: ev ? `价值 ${ev.businessValue} · 紧急 ${ev.urgency}` : '暂无实施前评估',
        icon: <SolutionOutlined />,
        desc: ev ? '需求实施前的业务价值、紧急度与工作量估算，用于排期与优先级判断。' : '该项目尚未填写实施前评估。',
        kv: ev
          ? [
              ['业务价值', `${ev.businessValue} / 5`],
              ['紧急度', `${ev.urgency} / 5`],
              ['工作量估算', `${ev.effortDays} 人天`],
              ['评估人', ev.createdByName ?? '—'],
              ['更新时间', full(ev.updatedAt)],
            ]
          : [['所属任务', `#${task.id} ${task.title}`]],
        note: '评估值保存在需求的实施前评估记录中。',
        copy: ev ? { text: `REQ-${task.id}-EVAL`, label: '评估编号' } : undefined,
        primary: { label: '下钻测试验收拓扑', run: () => onDrill({ kind: 'test' }) },
      };
    }

    if (target.kind === 'release') {
      if (!task) return null;
      const release = task.releases.find((item) => item.id === target.releaseId) ?? task.releases[0];
      if (!release) {
        return {
          dtype: '最终发布',
          title: '暂无发布记录',
          icon: <RocketOutlined />,
          desc: '任务验收通过后，由项目经理登记发布版本、发布环境、关联提交与发布说明。',
          actions: ctx.canRegisterRelease && task.status === 'DONE' && (
            <div className="wf-drawer-actions">
              <button type="button" className="mini-btn primary" onClick={() => setModal('release')}>
                <RocketOutlined /> 登记发布
              </button>
            </div>
          ),
          kv: [
              ['所属任务', `#${task.id} ${task.title}`],
              ['任务状态', statusLabel(task.status)],
              ['验收完成时间', task.completedAt ? full(task.completedAt) : '—'],
              ['代码提交', `${task.codeChanges.length} 个`],
            ],
          note: task.status === 'DONE'
            ? '该任务已验收完成，尚未登记发布记录。'
            : '只有已验收完成的任务可以登记发布。',
          copy: { text: `REQ-${task.id}`, label: '需求编号' },
          primary: { label: '打开完整需求', run: () => navigate(`/requirements?open=${task.id}&projectId=${task.projectId}`) },
        };
      }
      const change = task.codeChanges.find((item) => item.id === release.codeChangeId) ?? null;
      const records = [...(bundle?.acceptanceRecords ?? [])];
      const feedback = bundle?.feedback ?? null;
      return {
        dtype: '最终发布',
        title: release.releaseTag,
        icon: <RocketOutlined />,
        desc: release.notes ?? '登记发布时未填写发布说明。',
        actions: ctx.canRegisterRelease && task.status === 'DONE' && (
          <div className="wf-drawer-actions">
            <button type="button" className="mini-btn primary" onClick={() => setModal('release')}>
              <RocketOutlined /> 登记发布
            </button>
          </div>
        ),
        kv: [
          ['发布版本', release.releaseTag],
          ['发布环境', release.environment],
          ['发布人', release.publisherName],
          ['发布时间', full(release.releasedAt)],
          ['关联提交', change ? `${change.commitSha.slice(0, 8)} · ${change.title}` : '未关联代码提交'],
          ['所属任务', `#${task.id} ${task.title}`],
          ['验收记录', records.length > 0 ? `${records.length} 轮 · 最近 ${records[records.length - 1].conclusion === 'PASS' ? '通过' : '退回返工'}` : '暂无'],
          ['交付反馈', feedback ? `满意 ${feedback.satisfactionScore} / 及时 ${feedback.timelinessScore}` : '暂无'],
        ],
        sections: [
          ...(change
            ? [
                {
                  title: '关联提交与改动文件',
                  node: (
                    <div className="wf-list">
                      <button type="button" className="wf-row" onClick={() => onTarget({ kind: 'code', changeId: change.id })}>
                        <span className="ic"><CodeOutlined /></span>
                        <span className="info">
                          <strong>{change.commitSha.slice(0, 8)} · {change.title}</strong>
                          <small>{change.authorName} · {change.branchName} · {change.changedFiles} 个文件 +{change.insertedLines} −{change.deletedLines}</small>
                        </span>
                      </button>
                      {(change.files ?? []).map((file) => (
                        <button type="button" className="wf-file" key={file.path} onClick={() => onTarget({ kind: 'file', changeId: change.id, path: file.path })}>
                          <FileTextOutlined />
                          <code>{file.path}</code>
                          <span>
                            <b className="wf-added">+{file.insertedLines}</b> <b className="wf-removed">−{file.deletedLines}</b>
                          </span>
                        </button>
                      ))}
                    </div>
                  ),
                },
              ]
            : []),
          ...(task.releases.length > 1
            ? [
                {
                  title: `同任务发布记录 · ${task.releases.length} 次`,
                  node: (
                    <div className="wf-list">
                      {task.releases.map((item) => (
                        <button type="button" className="wf-row" key={item.id} onClick={() => onTarget({ kind: 'release', releaseId: item.id })}>
                          <span className="ic"><RocketOutlined /></span>
                          <span className="info">
                            <strong>{item.releaseTag}</strong>
                            <small>{item.publisherName} · {item.environment} · {full(item.releasedAt)}</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  ),
                },
              ]
            : []),
        ],
        note: '发布记录由项目经理在验收通过后登记；发布时间不得早于验收完成时间和关联提交时间。',
        copy: { text: release.releaseTag, label: '版本标识' },
        primary: { label: '下钻发布拓扑', run: () => onDrill({ kind: 'release', releaseId: release.id }) },
      };
    }

    if (target.kind === 'stages') {
      if (!task) return null;
      const stages = task.stages;
      const focus = target.stageRecordId != null ? stages.find((stage) => stage.recordId === target.stageRecordId) : null;
      return {
        dtype: '交付动态',
        title: `共 ${stages.length} 步流转`,
        icon: <CheckCircleOutlined />,
        desc: focus?.detail ?? '按发生时间记录需求从发起到验收、反馈与发布的全部真实动态。',
        kv: [
          ['所属任务', `#${task.id} ${task.title}`],
          ['当前状态', statusLabel(task.status)],
          ['最近更新', stages.length > 0 ? full(stages[stages.length - 1].occurredAt ?? stages[stages.length - 2]?.occurredAt) : '—'],
        ],
        sections: [
          {
            title: '流转明细',
            node: (
              <div className="wf-list">
                {[...stages].reverse().map((stage, index) => (
                  <div className="wf-row" key={`${stage.key}-${index}`} style={{ cursor: 'default' }}>
                    <span className={`ic ${stage.state}`}>{stageIcon(stage)}</span>
                    <span className="info">
                      <strong>{stage.label}</strong>
                      <small>
                        {stage.actorName ?? '系统'} · {full(stage.occurredAt)}
                        {stage.detail ? ` · ${stage.detail}` : ''}
                      </small>
                    </span>
                  </div>
                ))}
              </div>
            ),
          },
        ],
        note: '时间线由需求活动、验收记录、代码提交、评估、反馈和发布记录合并排序生成。',
        copy: { text: `REQ-${task.id}`, label: '需求编号' },
        primary: { label: '打开完整需求', run: () => navigate(`/requirements?open=${task.id}&projectId=${task.projectId}`) },
      };
    }

    if (target.kind === 'hrSummary') {
      const events = workflow?.hrEvents ?? [];
      const hrList = events.filter((event) => event.source === 'HR');
      const dirList = events.filter((event) => event.source === 'DIRECTORY');
      const pending = events.filter((event) => event.status !== 'COMPLETED').length;
      return {
        dtype: 'HR 流程',
        title: `${employee.name} · ${employee.employeeNo}`,
        icon: <IdcardOutlined />,
        desc: `${employee.title ?? '员工'} · ${employee.department ?? '未分配部门'} · ${employee.status === 'ACTIVE' ? '在职' : employee.status}`,
        kv: [
          ['姓名', employee.name],
          ['工号', employee.employeeNo],
          ['岗位', employee.title ?? '—'],
          ['部门', employee.department ?? '—'],
          ['人事流程', `${hrList.length} 条`],
          ['员工目录同步', `${dirList.length} 条`],
          ['待处理事项', `${pending} 条`],
        ],
        sections: [
          {
            title: `HR 流程 · ${hrList.length} 条`,
            node: (
              <div className="wf-list">
                {hrList.length === 0 && <span className="hintline">暂无人事流程记录。</span>}
                {hrList.map((event) => (
                  <button type="button" className="wf-row" key={`hr-${event.id}`} onClick={() => onTarget({ kind: 'hrEvent', eventKey: `HR-${event.id}` })}>
                    <span className="ic">{event.status === 'COMPLETED' ? <CheckCircleOutlined /> : <ClockCircleOutlined />}</span>
                    <span className="info">
                      <strong>{event.title}</strong>
                      <small>{event.detail ?? '—'} · {event.actorName ?? 'HR 系统'} · {full(event.occurredAt)}</small>
                    </span>
                    <span className={`stat ${event.status === 'COMPLETED' ? 'done' : 'wait'}`}>{hrStatusLabel(event.status)}</span>
                  </button>
                ))}
              </div>
            ),
          },
          {
            title: `员工目录同步 · ${dirList.length} 条`,
            node: (
              <div className="wf-list">
                {dirList.length === 0 && <span className="hintline">暂无员工目录同步记录。</span>}
                {dirList.map((event) => (
                  <button type="button" className="wf-row" key={`dir-${event.id}`} onClick={() => onTarget({ kind: 'hrEvent', eventKey: `DIRECTORY-${event.id}` })}>
                    <span className="ic"><SyncOutlined /></span>
                    <span className="info">
                      <strong>{event.title}</strong>
                      <small>{event.detail ?? '—'} · {event.actorName ?? '平台'} · {full(event.occurredAt)}</small>
                    </span>
                    <span className="stat done">{hrStatusLabel(event.status)}</span>
                  </button>
                ))}
              </div>
            ),
          },
        ],
        note: 'HR 流程来自人事事件记录，员工目录来自平台账号与组织审计事件。',
        copy: { text: employee.employeeNo, label: '工号' },
        primary: { label: '下钻 HR 流程拓扑', run: () => onDrill({ kind: 'hr' }) },
      };
    }

    if (target.kind === 'hrEvent') {
      const event: HrWorkflowEventNode | undefined = (workflow?.hrEvents ?? []).find(
        (item) => `${item.source}-${item.id}` === target.eventKey,
      );
      if (!event) return null;
      const isHr = event.source === 'HR';
      return {
        dtype: isHr ? 'HR 流程' : '员工目录同步',
        title: event.title,
        icon: isHr ? <TeamOutlined /> : <SyncOutlined />,
        desc: event.detail ?? '该记录没有补充说明。',
        kv: [
          ['状态', hrStatusLabel(event.status)],
          ['来源', isHr ? 'HR 流程' : '员工目录'],
          ['经办人', event.actorName ?? (isHr ? 'HR 系统' : '平台自动记录')],
          ['发生时间', full(event.occurredAt)],
          ['员工', `${employee.name}（${employee.employeeNo}）`],
        ],
        note: isHr ? '人事流程状态更新后会同步到员工工作流拓扑中。' : '员工目录记录来自平台审计日志中的员工与账号事件。',
        copy: { text: `${event.source}-${event.id}`, label: '记录标识' },
        primary: { label: '下钻 HR 流程拓扑', run: () => onDrill({ kind: 'hr' }) },
      };
    }

    return null;
  }

  const view = buildView();

  return (
    <>
      <aside className={`drawer${target && view ? ' open' : ''}${view?.wide ? ' wide' : ''}`} aria-label="节点详情">
        {target && view && (
          <>
            <div className="d-head">
              <div className="dtype">
                <i />
                <span>{view.dtype}</span>
              </div>
              <div className="d-title">
                <h2>{view.title}</h2>
                <button type="button" className="d-close" aria-label="关闭详情" onClick={handleClose}>
                  <CloseOutlined />
                </button>
              </div>
            </div>
            <div className="d-body">
              {view.desc && <div className="d-desc">{view.desc}</div>}
              {view.actions}
              {view.kv.length > 0 && (
                <div className="d-sec">
                  <h4>事实与字段</h4>
                  {view.kv.map(([key, value], index) => (
                    <div className="kv" key={`${key}-${index}`}>
                      <span className="k">{key}</span>
                      <span className="v">{value}</span>
                    </div>
                  ))}
                </div>
              )}
              {view.sections?.map((section) => (
                <div className="d-sec" key={section.title}>
                  <h4>{section.title}</h4>
                  {section.node}
                </div>
              ))}
              {view.note && (
                <div className="d-note">
                  <span className="topology-icon">
                    <InfoCircleOutlined />
                  </span>
                  <span>{view.note}</span>
                </div>
              )}
            </div>
            <div className="d-foot">
              {view.copy ? (
                <button type="button" className="btn" onClick={() => copy(view.copy!.text, view.copy!.label)}>
                  <span className="topology-icon">
                    <CopyOutlined />
                  </span>
                  复制{view.copy.label}
                </button>
              ) : (
                <button type="button" className="btn" onClick={handleClose}>
                  关闭
                </button>
              )}
              {view.primary && (
                <button type="button" className="btn primary" onClick={view.primary.run}>
                  {view.primary.label}
                  <span className="topology-icon">
                    <RightOutlined />
                  </span>
                </button>
              )}
            </div>
          </>
        )}
      </aside>
      {task && modal && (
        <Modal
          open
          title={modal === 'code' ? '登记代码变更' : '登记发布'}
          footer={null}
          destroyOnHidden
          width={640}
          onCancel={() => setModal(null)}
        >
          <DeliveryForm
            kind={modal}
            task={task}
            onClose={() => setModal(null)}
            onSaved={() => {
              setModal(null);
              onSaved();
            }}
          />
        </Modal>
      )}
    </>
  );
}