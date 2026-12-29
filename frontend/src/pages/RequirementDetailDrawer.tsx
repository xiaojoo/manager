import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  App,
  Avatar,
  Button,
  Checkbox,
  DatePicker,
  Descriptions,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Progress,
  Rate,
  Select,
  Skeleton,
  Space,
  Tabs,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { Link } from 'react-router-dom';
import {
  attachmentApi,
  evaluationApi,
  projectApi,
  requirementApi,
  type RequirementFormPayload,
} from '../api/endpoints';
import { describeError } from '../api/http';
import type {
  AcceptanceConclusion,
  EvaluationBundleResponse,
  ProjectMemberResponse,
  RequirementAction,
  RequirementActivityResponse,
  RequirementCommentResponse,
  RequirementDetailResponse,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import AttachmentPicker from '../components/AttachmentPicker';
import AttachmentList from '../components/AttachmentList';
import {
  ACTION_LABEL,
  ACTIVITY_META,
  CONCLUSION_META,
  PriorityTag,
  STATUS_META,
  StatusTag,
  TypeTag,
  formatDateTime,
} from '../ui/meta';

const { TextArea } = Input;

interface Props {
  open: boolean;
  requirementId: number | null;
  onClose: () => void;
  onChanged: () => void;
}

type DialogState =
  | { kind: 'edit' }
  | { kind: 'assign' }
  | { kind: 'transfer' }
  | { kind: 'reason'; action: 'reject' | 'hold' | 'reopen' | 'cancel' }
  | { kind: 'progress' }
  | { kind: 'evaluation' }
  | { kind: 'accept'; conclusion: AcceptanceConclusion }
  | { kind: 'submitAcceptance' }
  | { kind: 'manualClose' }
  | null;

interface ChecklistDraft {
  title: string;
  weight: number;
  done: boolean;
}

const SIMPLE_ACTIONS: RequirementAction[] = [
  'SUBMIT',
  'WITHDRAW',
  'START_TRIAGE',
  'ACCEPT_POOL',
  'RESUME',
];
const REASON_ACTIONS: Array<'reject' | 'hold' | 'reopen' | 'cancel'> = ['reject', 'hold', 'reopen', 'cancel'];
const PRIMARY_ACTIONS = new Set<RequirementAction>([
  'SUBMIT',
  'START_TRIAGE',
  'ACCEPT_POOL',
  'CLAIM',
  'RESUME',
  'SUBMIT_ACCEPTANCE',
]);
const DANGER_ACTIONS = new Set<RequirementAction>(['REJECT', 'CANCEL']);

export default function RequirementDetailDrawer({ open, requirementId, onClose, onChanged }: Props) {
  const { message, modal } = App.useApp();
  const { me, version } = useAuth();
  const [detail, setDetail] = useState<RequirementDetailResponse | null>(null);
  const [bundle, setBundle] = useState<EvaluationBundleResponse | null>(null);
  const [members, setMembers] = useState<ProjectMemberResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('detail');
  const [comments, setComments] = useState<RequirementCommentResponse[]>([]);
  const [activities, setActivities] = useState<RequirementActivityResponse[]>([]);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [dialogSubmitting, setDialogSubmitting] = useState(false);
  const [acceptFiles, setAcceptFiles] = useState<File[]>([]);
  const [materialFiles, setMaterialFiles] = useState<File[]>([]);
  const [manualCloseFiles, setManualCloseFiles] = useState<File[]>([]);
  const claimAutoCloseRef = useRef(false);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [checklistDraft, setChecklistDraft] = useState<ChecklistDraft[]>([]);
  const [checklistDirty, setChecklistDirty] = useState(false);
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [feedbackForm] = Form.useForm<{ satisfactionScore: number; timelinessScore: number; comment?: string }>();
  const [dialogForm] = Form.useForm();

  const loadAll = useCallback(
    async (id: number) => {
      setLoading(true);
      setError(null);
      try {
        const current = await requirementApi.get(id);
        setDetail(current);
        const [evalBundle, project] = await Promise.all([
          evaluationApi.bundle(id).catch(() => null),
          projectApi.get(current.projectId).catch(() => null),
        ]);
        setBundle(evalBundle);
        setMembers(project ? project.members.filter((m) => m.active) : []);
      } catch (err) {
        setError(describeError(err));
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // 打开或切换需求时加载详情
  useEffect(() => {
    if (open && requirementId != null) {
      setActiveTab('detail');
      setDetail(null);
      setBundle(null);
      setComments([]);
      setActivities([]);
      setChecklistDirty(false);
      void loadAll(requirementId);
    }
  }, [open, requirementId, loadAll]);

  // 评估包变化时同步清单草稿
  useEffect(() => {
    if (bundle) {
      setChecklistDraft(
        bundle.checklist.map((item) => ({ title: item.title, weight: item.weight, done: item.done })),
      );
      setChecklistDirty(false);
    }
  }, [bundle]);

  const loadComments = useCallback(async (id: number) => {
    try {
      setComments(await requirementApi.comments(id));
    } catch (err) {
      message.error(describeError(err));
    }
  }, [message]);

  const loadActivities = useCallback(async (id: number) => {
    try {
      setActivities(await requirementApi.activities(id));
    } catch (err) {
      message.error(describeError(err));
    }
  }, [message]);

  // 切换身份（开发模式切换员工号）时，在不关闭抽屉的前提下静默刷新数据与可执行动作
  const versionRef = useRef(version);
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  useEffect(() => {
    if (versionRef.current === version) return;
    versionRef.current = version;
    if (!open || requirementId == null) return;
    void loadAll(requirementId);
    if (activeTabRef.current === 'comments') void loadComments(requirementId);
    if (activeTabRef.current === 'activities') void loadActivities(requirementId);
  }, [version, open, requirementId, loadAll, loadComments, loadActivities]);

  useEffect(() => {
    if (!open || requirementId == null) return;
    if (activeTab === 'comments' && comments.length === 0) void loadComments(requirementId);
    if (activeTab === 'activities' && activities.length === 0) void loadActivities(requirementId);
  }, [open, requirementId, activeTab, comments.length, activities.length, loadComments, loadActivities]);

  const refreshAll = useCallback(async () => {
    if (requirementId == null) return;
    await loadAll(requirementId);
    if (activeTab === 'comments') await loadComments(requirementId);
    if (activeTab === 'activities') await loadActivities(requirementId);
    onChanged();
  }, [requirementId, loadAll, activeTab, loadComments, loadActivities, onChanged]);

  const runSimpleAction = useCallback(
    async (action: RequirementAction) => {
      if (requirementId == null) return;
      try {
        await requirementApi.simpleAction(requirementId, action);
        message.success(`${ACTION_LABEL[action]}成功`);
        await refreshAll();
      } catch (err) {
        message.error(describeError(err));
      }
    },
    [requirementId, message, refreshAll],
  );

  const openDialog = (next: DialogState) => {
    setDialog(next);
  };

  // Modal 的 destroyOnHidden 会在关闭时卸载 Form，因此等 dialog 状态更新、表单挂载后再回填初始值
  useEffect(() => {
    if (!dialog) return;
    dialogForm.resetFields();
    if (dialog.kind === 'evaluation' && bundle?.evaluation) {
      dialogForm.setFieldsValue({
        businessValue: bundle.evaluation.businessValue,
        urgency: bundle.evaluation.urgency,
        effortDays: bundle.evaluation.effortDays,
      });
    }
    if (dialog.kind === 'edit' && detail) {
      dialogForm.setFieldsValue({
        title: detail.title,
        description: detail.description,
        requirementType: detail.requirementType,
        priority: detail.priority,
        businessOwnerId: detail.businessOwnerId,
        dueDate: detail.dueDate ? dayjs(detail.dueDate) : null,
        acceptanceCriteria: detail.acceptanceCriteria,
      });
    }
    if (dialog.kind === 'accept') {
      dialogForm.setFieldsValue({ qualityScore: 4 });
      setAcceptFiles([]);
    }
    if (dialog.kind === 'submitAcceptance') {
      setMaterialFiles([]);
    }
    if (dialog.kind === 'manualClose') {
      setManualCloseFiles([]);
    }
    // 仅在打开/切换弹窗类型时回填
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog]);

  const submitDialog = async () => {
    if (!dialog || requirementId == null) return;
    try {
      const values = await dialogForm.validateFields();
      setDialogSubmitting(true);
      switch (dialog.kind) {
        case 'edit': {
          const payload: Omit<RequirementFormPayload, 'projectId'> = {
            title: values.title,
            description: values.description,
            requirementType: values.requirementType,
            priority: values.priority,
            businessOwnerId: values.businessOwnerId ?? null,
            dueDate: values.dueDate ? (values.dueDate as Dayjs).format('YYYY-MM-DD') : null,
            acceptanceCriteria: values.acceptanceCriteria,
          };
          await requirementApi.update(requirementId, payload);
          message.success('需求已更新');
          break;
        }
        case 'assign':
          await requirementApi.assign(requirementId, values.assigneeId);
          message.success('需求已分派');
          break;
        case 'transfer':
          await requirementApi.transfer(requirementId, values.assigneeId, values.reason);
          message.success('需求已转派');
          break;
        case 'reason':
          await requirementApi.reasonAction(requirementId, dialog.action, values.reason);
          message.success(`${ACTION_LABEL[reasonActionToUi(dialog.action)]}成功`);
          break;
        case 'progress':
          await requirementApi.logProgress(requirementId, values.hours, values.note);
          message.success('工时已登记');
          break;
        case 'evaluation':
          await evaluationApi.saveEvaluation(requirementId, {
            businessValue: values.businessValue,
            urgency: values.urgency,
            effortDays: values.effortDays,
          });
          message.success('实施前评估已保存');
          break;
        case 'accept': {
          const attachmentIds: number[] = [];
          for (const file of acceptFiles) {
            const uploaded = await attachmentApi.upload(file, 'ACCEPTANCE');
            attachmentIds.push(uploaded.id);
          }
          await evaluationApi.decideAcceptance(requirementId, {
            conclusion: dialog.conclusion,
            qualityScore: values.qualityScore,
            comment: values.comment?.trim() || undefined,
            attachmentIds,
          });
          message.success(dialog.conclusion === 'PASS' ? '验收通过，需求已完成' : '已退回返工');
          break;
        }
        case 'submitAcceptance': {
          const attachmentIds: number[] = [];
          for (const file of materialFiles) {
            const uploaded = await attachmentApi.upload(file, 'REQUIREMENT_DELIVERY');
            attachmentIds.push(uploaded.id);
          }
          await requirementApi.submitAcceptance(requirementId, {
            note: values.materialNote?.trim() || undefined,
            attachmentIds,
          });
          message.success('验收材料已提交，已完成 AI 完成度评估');
          break;
        }
        case 'manualClose': {
          const note = values.closeNote?.trim() || '';
          if (!note && manualCloseFiles.length === 0) {
            message.warning('主动关闭需填写描述或上传附件');
            return;
          }
          const attachmentIds: number[] = [];
          for (const file of manualCloseFiles) {
            const uploaded = await attachmentApi.upload(file, 'REQUIREMENT_DELIVERY');
            attachmentIds.push(uploaded.id);
          }
          await requirementApi.manualClose(requirementId, {
            note: note || undefined,
            attachmentIds,
          });
          message.success('需求已主动关闭');
          break;
        }
      }
      setDialog(null);
      await refreshAll();
    } catch (err) {
      if (err && typeof err === 'object' && 'errorFields' in err) return;
      message.error(describeError(err));
    } finally {
      setDialogSubmitting(false);
    }
  };

  const submitComment = async () => {
    if (requirementId == null || !commentText.trim()) return;
    setSubmittingComment(true);
    try {
      await requirementApi.addComment(requirementId, commentText.trim());
      setCommentText('');
      message.success('评论已发布');
      await loadComments(requirementId);
      await loadActivities(requirementId);
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setSubmittingComment(false);
    }
  };

  const saveChecklist = async () => {
    if (requirementId == null) return;
    for (const item of checklistDraft) {
      if (!item.title.trim()) {
        message.warning('验收条目名称不能为空');
        return;
      }
    }
    setSavingChecklist(true);
    try {
      const result = await evaluationApi.saveChecklist(
        requirementId,
        checklistDraft.map((item, index) => ({ ...item, title: item.title.trim(), sortOrder: index })),
      );
      setBundle(result);
      setChecklistDirty(false);
      message.success('验收清单已更新');
      onChanged();
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setSavingChecklist(false);
    }
  };

  const submitFeedback = async () => {
    if (requirementId == null) return;
    try {
      const values = await feedbackForm.validateFields();
      const result = await evaluationApi.submitFeedback(requirementId, {
        satisfactionScore: values.satisfactionScore,
        timelinessScore: values.timelinessScore,
        comment: values.comment?.trim() || undefined,
      });
      setBundle(result);
      message.success('反馈已提交');
      onChanged();
    } catch (err) {
      if (err && typeof err === 'object' && 'errorFields' in err) return;
      message.error(describeError(err));
    }
  };

  const actions = detail?.viewerActions ?? [];
  const barActions = actions.filter(
    (a) => !['ACCEPT_PASS', 'ACCEPT_REWORK', 'COMMENT', 'EDIT_EVALUATION', 'EDIT_CHECKLIST'].includes(a),
  );
  const activeMembers = useMemo(() => members.filter((m) => m.active), [members]);
  const checklistTotal = checklistDraft.reduce((sum, item) => sum + (item.weight || 0), 0);
  const checklistDone = checklistDraft.filter((i) => i.done).reduce((sum, item) => sum + (item.weight || 0), 0);
  const draftPercent = checklistTotal > 0 ? Math.round((checklistDone * 1000) / checklistTotal) / 10 : 0;

  const involved = detail && me && (
    [detail.requesterId, detail.assigneeId, detail.businessOwnerId].includes(me.employeeId)
    || bundle?.acceptanceRecords.some((review) => review.reviewerId === me.employeeId)
    || activities.some((entry) => entry.actorId === me.employeeId)
  );
  const workflowEmployeeId = me?.platformRoles.length
    ? detail?.assigneeId ?? detail?.requesterId
    : involved ? me?.employeeId : null;
  const drawerTitle = detail ? (
    <div style={{ paddingRight: 12 }}>
      <Space size={8} wrap style={{ marginBottom: 6 }}>
        <StatusTag status={detail.status} />
        <PriorityTag priority={detail.priority} />
        <TypeTag type={detail.requirementType} />
        {detail.overdue && <Tag color="red">已逾期</Tag>}
        <span className="muted" style={{ fontSize: 12 }}>
          #{detail.id} · {detail.projectName}（{detail.projectCode}）
        </span>
        {workflowEmployeeId && (
          <Link style={{ fontSize: 13 }} to={`/topology?employeeId=${workflowEmployeeId}&requirementId=${detail.id}`}>
            查看工作流拓扑
          </Link>
        )}
      </Space>
      <Typography.Title level={4} style={{ margin: 0, fontSize: 17 }}>
        {detail.title}
      </Typography.Title>
    </div>
  ) : (
    '需求详情'
  );

  const dialogTitle = !dialog
    ? ''
    : dialog.kind === 'edit'
      ? '编辑需求'
      : dialog.kind === 'assign'
        ? '分派执行人'
        : dialog.kind === 'transfer'
          ? '转派需求'
          : dialog.kind === 'reason'
            ? ACTION_LABEL[reasonActionToUi(dialog.action)]
            : dialog.kind === 'progress'
              ? '登记工时与进度'
              : dialog.kind === 'evaluation'
                ? '编辑实施前评估'
                : dialog.kind === 'submitAcceptance'
                  ? '提交验收材料'
                  : dialog.kind === 'manualClose'
                    ? '主动关闭需求'
                    : dialog.conclusion === 'PASS'
                      ? '验收通过'
                      : '退回返工';

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        size={820}
        title={drawerTitle}
        destroyOnHidden
        styles={{ body: { paddingTop: 12 } }}
      >
        {loading && !detail ? (
          <Skeleton active paragraph={{ rows: 10 }} />
        ) : error ? (
          <Alert type="error" showIcon title="加载需求失败" description={error} />
        ) : detail ? (
          <>
            {barActions.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                {barActions.map((action) => {
                  const label = ACTION_LABEL[action];
                  const common = {
                    size: 'small' as const,
                    type: PRIMARY_ACTIONS.has(action) ? ('primary' as const) : ('default' as const),
                    danger: DANGER_ACTIONS.has(action),
                  };
                  if (action === 'CLAIM') {
                    return (
                      <Button
                        key={action}
                        {...common}
                        onClick={() => {
                          claimAutoCloseRef.current = false;
                          modal.confirm({
                            title: `确认${label}？`,
                            centered: true,
                            okText: '确认领取',
                            cancelText: '取消',
                            content: (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 6 }}>
                                <span>领取后请上传代码、截图、文档等交付材料，系统将结合代码仓库进行 AI 完成度评估。</span>
                                <Checkbox
                                  onChange={(event) => { claimAutoCloseRef.current = event.target.checked; }}
                                >
                                  任务评估完成后自动关闭（AI 评估达标后会发消息给开发者，确认后结单）
                                </Checkbox>
                              </div>
                            ),
                            onOk: async () => {
                              if (requirementId == null) return;
                              await requirementApi.claimRequirement(requirementId, claimAutoCloseRef.current);
                              message.success('领取需求成功');
                              await refreshAll();
                            },
                          });
                        }}
                      >
                        {label}
                      </Button>
                    );
                  }
                  if (action === 'SUBMIT_ACCEPTANCE') {
                    return (
                      <Button key={action} {...common} onClick={() => openDialog({ kind: 'submitAcceptance' })}>
                        {label}
                      </Button>
                    );
                  }
                  if (action === 'CLOSE_MANUALLY') {
                    return (
                      <Button key={action} {...common} onClick={() => openDialog({ kind: 'manualClose' })}>
                        {label}
                      </Button>
                    );
                  }
                  if (action === 'CONFIRM_AI_COMPLETE') {
                    return (
                      <Button
                        key={action}
                        type="primary"
                        size="small"
                        onClick={() => {
                          if (requirementId == null) return;
                          modal.confirm({
                            title: '确认 AI 评估结果并结单？',
                            centered: true,
                            okText: '确认结单',
                            cancelText: '再看看',
                            content: detail
                              ? `AI 评估完成度为 ${detail.aiCompletionPercent ?? 0}%，确认后需求将进入「已完成」。`
                              : undefined,
                            onOk: async () => {
                              if (requirementId == null) return;
                              await requirementApi.confirmAiComplete(requirementId);
                              message.success('已确认 AI 评估结果并结单');
                              await refreshAll();
                            },
                          });
                        }}
                      >
                        {label}
                      </Button>
                    );
                  }
                  if (SIMPLE_ACTIONS.includes(action)) {
                    return (
                      <Button
                        key={action}
                        {...common}
                        onClick={() => {
                          modal.confirm({
                            title: `确认${label}？`,
                            centered: true,
                            okText: '确认',
                            cancelText: '取消',
                            okButtonProps: { danger: DANGER_ACTIONS.has(action) },
                            onOk: () => runSimpleAction(action),
                          });
                        }}
                      >
                        {label}
                      </Button>
                    );
                  }
                  if (action === 'EDIT') {
                    return (
                      <Button key={action} {...common} onClick={() => openDialog({ kind: 'edit' })}>
                        {label}
                      </Button>
                    );
                  }
                  if (action === 'ASSIGN') {
                    return (
                      <Button key={action} {...common} onClick={() => openDialog({ kind: 'assign' })}>
                        {label}
                      </Button>
                    );
                  }
                  if (action === 'TRANSFER') {
                    return (
                      <Button key={action} {...common} onClick={() => openDialog({ kind: 'transfer' })}>
                        {label}
                      </Button>
                    );
                  }
                  if (action === 'UPDATE_PROGRESS') {
                    return (
                      <Button key={action} {...common} onClick={() => openDialog({ kind: 'progress' })}>
                        {label}
                      </Button>
                    );
                  }
                  if (REASON_ACTIONS.includes(action as 'reject' | 'hold' | 'reopen' | 'cancel')) {
                    return (
                      <Button
                        key={action}
                        {...common}
                        onClick={() => openDialog({ kind: 'reason', action: action as 'reject' | 'hold' | 'reopen' | 'cancel' })}
                      >
                        {label}
                      </Button>
                    );
                  }
                  return null;
                })}
              </div>
            )}

            <Tabs
              activeKey={activeTab}
              onChange={setActiveTab}
              items={[
                {
                  key: 'detail',
                  label: '详情',
                  children: (
                    <>
                      <Descriptions column={2} size="small" bordered>
                        <Descriptions.Item label="所属项目">
                          {detail.projectName} <span className="muted mono">{detail.projectCode}</span>
                        </Descriptions.Item>
                        <Descriptions.Item label="当前状态">
                          <StatusTag status={detail.status} />
                          {detail.holdPreviousStatus && (
                            <span className="muted" style={{ marginLeft: 6, fontSize: 12 }}>
                              挂起前：{STATUS_META[detail.holdPreviousStatus].label}
                            </span>
                          )}
                        </Descriptions.Item>
                        <Descriptions.Item label="提出人">{detail.requesterName ?? '—'}</Descriptions.Item>
                        <Descriptions.Item label="业务负责人">{detail.businessOwnerName ?? '—'}</Descriptions.Item>
                        <Descriptions.Item label="当前执行人">{detail.assigneeName ?? '待领取 / 待分配'}</Descriptions.Item>
                        <Descriptions.Item label="截止日期">
                          {detail.dueDate ? (
                            <span style={{ color: detail.overdue ? '#c43d3d' : undefined, fontWeight: detail.overdue ? 600 : 400 }}>
                              {detail.dueDate}
                              {detail.overdue ? '（已逾期）' : ''}
                            </span>
                          ) : (
                            '—'
                          )}
                        </Descriptions.Item>
                        <Descriptions.Item label="已登记工时">{Number(detail.spentHours ?? 0)} 小时</Descriptions.Item>
                        <Descriptions.Item label="创建人">{detail.createdByName ?? '—'}</Descriptions.Item>
                        <Descriptions.Item label="创建时间">{formatDateTime(detail.createdAt)}</Descriptions.Item>
                        <Descriptions.Item label="提交时间">{formatDateTime(detail.submittedAt)}</Descriptions.Item>
                        <Descriptions.Item label="开始时间">{formatDateTime(detail.startedAt)}</Descriptions.Item>
                        <Descriptions.Item label="完成时间">{formatDateTime(detail.completedAt)}</Descriptions.Item>
                      </Descriptions>
                      <div className="detail-section-title">需求描述</div>
                      <div className="pre-block">{detail.description || '（未填写）'}</div>
                      <div className="detail-section-title">验收标准</div>
                      <div className="pre-block">{detail.acceptanceCriteria || '（未填写）'}</div>
                      <div className="detail-section-title">任务层级</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5 }}>
                        <div>
                          上级任务：{detail.parentRequirementId
                            ? <span>#{detail.parentRequirementId} {detail.parentRequirementTitle ?? ''}</span>
                            : <span className="muted">无（顶层任务）</span>}
                        </div>
                        <div>
                          下级任务：{detail.childRequirementCount > 0
                            ? <span>已完成 {detail.completedChildRequirementCount} / {detail.childRequirementCount}（主任务需全部子任务完成后才能结束）</span>
                            : <span className="muted">无</span>}
                        </div>
                      </div>
                      <div className="detail-section-title">AI 完成度评估与交付材料</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
                        <div>
                          自动关闭：{detail.autoCloseOnAiComplete
                            ? '已开启（AI 评估达标后通知开发者确认结单）'
                            : <span className="muted">未开启</span>}
                        </div>
                        {detail.aiEvaluationStatus ? (
                          <>
                            <div>
                              AI 评估状态：{detail.aiEvaluationStatus === 'COMPLETED'
                                ? `已完成（${detail.aiCompletionPercent ?? 0}%）`
                                : detail.aiEvaluationStatus === 'UNAVAILABLE'
                                  ? '待接入（代码仓库 / AI 接口尚未对接）'
                                  : detail.aiEvaluationStatus}
                              {detail.aiEvaluatedAt ? ` · ${formatDateTime(detail.aiEvaluatedAt)}` : ''}
                            </div>
                            {detail.aiCompletionPercent != null && (
                              <Progress percent={detail.aiCompletionPercent} size="small" />
                            )}
                            {detail.aiEvaluationSummary && (
                              <div className="pre-block">{detail.aiEvaluationSummary}</div>
                            )}
                            {detail.aiConfirmPending && (
                              <Alert
                                type="info"
                                showIcon
                                title="AI 评估已完成，等待开发者确认后更改状态"
                              />
                            )}
                          </>
                        ) : (
                          <div className="muted">尚未进行 AI 完成度评估，开发者提交验收材料后自动触发。</div>
                        )}
                        {detail.materialNote && (
                          <div className="pre-block">开发者交付说明：{detail.materialNote}</div>
                        )}
                        {(detail.deliveryAttachments?.length ?? 0) > 0 && (
                          <AttachmentList attachments={detail.deliveryAttachments} emptyText="" />
                        )}
                      </div>
                      <div className="detail-section-title">需求附件</div>
                      <AttachmentList attachments={detail.attachments ?? []} emptyText="暂无需求附件" />
                    </>
                  ),
                },
                {
                  key: 'evaluation',
                  label: '评估与验收',
                  children: bundle ? (
                    <div>
                      <div className="detail-section-title" style={{ marginTop: 0 }}>
                        实施前评估
                        {bundle.canEditEvaluation && (
                          <Button size="small" style={{ marginLeft: 'auto' }} onClick={() => openDialog({ kind: 'evaluation' })}>
                            编辑评估
                          </Button>
                        )}
                      </div>
                      {bundle.evaluation ? (
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(3, 1fr)',
                            gap: 12,
                            background: 'var(--surface-soft)',
                            border: '1px solid var(--line)',
                            borderRadius: 9,
                            padding: '12px 14px',
                          }}
                        >
                          <div>
                            <div className="muted" style={{ fontSize: 12 }}>业务价值</div>
                            <Rate disabled value={bundle.evaluation.businessValue} style={{ fontSize: 14 }} />
                          </div>
                          <div>
                            <div className="muted" style={{ fontSize: 12 }}>紧急度</div>
                            <Rate disabled value={bundle.evaluation.urgency} style={{ fontSize: 14 }} />
                          </div>
                          <div>
                            <div className="muted" style={{ fontSize: 12 }}>工作量估算</div>
                            <div style={{ fontWeight: 700, fontSize: 16 }}>{Number(bundle.evaluation.effortDays)} 人天</div>
                          </div>
                          <div className="muted" style={{ fontSize: 11.5, gridColumn: '1 / -1' }}>
                            维护人 {bundle.evaluation.createdByName ?? '—'} · 更新于 {formatDateTime(bundle.evaluation.updatedAt)}
                          </div>
                        </div>
                      ) : (
                        <div className="muted" style={{ fontSize: 12.5 }}>
                          暂无实施前评估{bundle.canEditEvaluation ? '，可点击右上角「编辑评估」补充。' : '。'}
                        </div>
                      )}

                      <div className="detail-section-title">
                        加权验收清单
                        <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>
                          完成度 {draftPercent}%（{checklistDone}/{checklistTotal} 权重）
                        </span>
                      </div>
                      <Progress
                        percent={draftPercent}
                        size="small"
                        strokeColor={{ from: '#4a86f5', to: '#22c07a' }}
                        style={{ marginBottom: 10 }}
                      />
                      {checklistDraft.length === 0 ? (
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无验收条目" />
                      ) : (
                        <div className="stack" style={{ gap: 8 }}>
                          {checklistDraft.map((item, index) => (
                            <div
                              key={index}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                padding: '6px 10px',
                                border: '1px solid var(--line)',
                                borderRadius: 7,
                                background: 'var(--surface)',
                              }}
                            >
                              <Checkbox
                                checked={item.done}
                                disabled={!bundle.canEditChecklist}
                                onChange={(e) => {
                                  const next = [...checklistDraft];
                                  next[index] = { ...item, done: e.target.checked };
                                  setChecklistDraft(next);
                                  setChecklistDirty(true);
                                }}
                              />
                              {bundle.canEditChecklist ? (
                                <>
                                  <Input
                                    value={item.title}
                                    onChange={(e) => {
                                      const next = [...checklistDraft];
                                      next[index] = { ...item, title: e.target.value };
                                      setChecklistDraft(next);
                                      setChecklistDirty(true);
                                    }}
                                  />
                                  <InputNumber
                                    min={1}
                                    max={100}
                                    value={item.weight}
                                    style={{ width: 84 }}
                                    addonAfter="权重"
                                    onChange={(value) => {
                                      const next = [...checklistDraft];
                                      next[index] = { ...item, weight: Number(value ?? 1) };
                                      setChecklistDraft(next);
                                      setChecklistDirty(true);
                                    }}
                                  />
                                  <Button
                                    size="small"
                                    type="text"
                                    danger
                                    onClick={() => {
                                      setChecklistDraft(checklistDraft.filter((_, i) => i !== index));
                                      setChecklistDirty(true);
                                    }}
                                  >
                                    删除
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <span style={{ flex: 1, textDecoration: item.done ? 'line-through' : undefined, color: item.done ? 'var(--ink3)' : undefined }}>
                                    {item.title}
                                  </span>
                                  <Tag>权重 {item.weight}</Tag>
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {bundle.canEditChecklist && (
                        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                          <Button
                            size="small"
                            onClick={() => {
                              setChecklistDraft([...checklistDraft, { title: '', weight: 10, done: false }]);
                              setChecklistDirty(true);
                            }}
                          >
                            添加条目
                          </Button>
                          <Button size="small" type="primary" loading={savingChecklist} disabled={!checklistDirty} onClick={() => void saveChecklist()}>
                            保存清单
                          </Button>
                          {checklistDirty && (
                            <Button
                              size="small"
                              onClick={() => {
                                setChecklistDraft(
                                  bundle.checklist.map((item) => ({ title: item.title, weight: item.weight, done: item.done })),
                                );
                                setChecklistDirty(false);
                              }}
                            >
                              撤销修改
                            </Button>
                          )}
                        </div>
                      )}

                      <div className="detail-section-title">验收记录</div>
                      {bundle.acceptanceRecords.length === 0 ? (
                        <div className="muted" style={{ fontSize: 12.5 }}>暂无验收记录</div>
                      ) : (
                        <div className="stack" style={{ gap: 8 }}>
                          {bundle.acceptanceRecords.map((record) => (
                            <div
                              key={record.id}
                              style={{ border: '1px solid var(--line)', borderRadius: 7, padding: '8px 12px', background: 'var(--surface)' }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <Tag>第 {record.reviewRound} 轮</Tag>
                                <Tag color={CONCLUSION_META[record.conclusion].color}>{CONCLUSION_META[record.conclusion].label}</Tag>
                                <span className="muted" style={{ fontSize: 12 }}>
                                  验收质量评分
                                </span>
                                <Rate disabled value={record.qualityScore} style={{ fontSize: 12 }} />
                                <span className="muted" style={{ fontSize: 12, marginLeft: 'auto' }}>
                                  {record.reviewerName} · {formatDateTime(record.createdAt)}
                                </span>
                              </div>
                              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                                清单完成度 {Number(record.completionPercent)}%
                              </div>
                              {record.commentText && <div style={{ marginTop: 4 }}>{record.commentText}</div>}
                              {record.attachments && record.attachments.length > 0 && (
                                <div style={{ marginTop: 8 }}>
                                  <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
                                    {record.conclusion === 'PASS' ? '测试通过附件' : '返工附件'}
                                  </div>
                                  <AttachmentList attachments={record.attachments} compact />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {bundle.canAccept && (
                        <div
                          style={{
                            marginTop: 12,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            padding: '10px 12px',
                            background: 'var(--blue-soft-bg)',
                            borderRadius: 7,
                          }}
                        >
                          <span style={{ fontWeight: 600 }}>当前待验收：</span>
                          <Button type="primary" onClick={() => openDialog({ kind: 'accept', conclusion: 'PASS' })}>
                            验收通过
                          </Button>
                          <Button danger onClick={() => openDialog({ kind: 'accept', conclusion: 'REWORK' })}>
                            退回返工
                          </Button>
                        </div>
                      )}

                      <div className="detail-section-title">提出人反馈</div>
                      {bundle.feedback ? (
                        <div style={{ border: '1px solid var(--line)', borderRadius: 7, padding: '10px 12px', background: 'var(--surface)' }}>
                          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
                            <span>
                              满意度 <Rate disabled value={bundle.feedback.satisfactionScore} style={{ fontSize: 13 }} />
                            </span>
                            <span>
                              及时性 <Rate disabled value={bundle.feedback.timelinessScore} style={{ fontSize: 13 }} />
                            </span>
                          </div>
                          {bundle.feedback.commentText && <div style={{ marginTop: 6 }}>{bundle.feedback.commentText}</div>}
                          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                            {bundle.feedback.requesterName} · {formatDateTime(bundle.feedback.createdAt)}
                          </div>
                        </div>
                      ) : bundle.canSubmitFeedback ? (
                        <Form form={feedbackForm} layout="vertical" initialValues={{ satisfactionScore: 5, timelinessScore: 4 }}>
                          <Space size={24} wrap>
                            <Form.Item name="satisfactionScore" label="满意度" rules={[{ required: true, message: '请选择满意度' }]} style={{ marginBottom: 8 }}>
                              <Rate />
                            </Form.Item>
                            <Form.Item name="timelinessScore" label="及时性" rules={[{ required: true, message: '请选择及时性' }]} style={{ marginBottom: 8 }}>
                              <Rate />
                            </Form.Item>
                          </Space>
                          <Form.Item name="comment" label="反馈意见" style={{ marginBottom: 8 }}>
                            <TextArea rows={2} maxLength={1000} placeholder="仅用于需求质量与协作改进，不直接关联绩效" />
                          </Form.Item>
                          <Button type="primary" onClick={() => void submitFeedback()}>
                            提交反馈
                          </Button>
                        </Form>
                      ) : (
                        <div className="muted" style={{ fontSize: 12.5 }}>
                          暂无反馈。仅需求提出人可在需求完成后提交一次反馈。
                        </div>
                      )}
                    </div>
                  ) : (
                    <Skeleton active />
                  ),
                },
                {
                  key: 'comments',
                  label: '评论',
                  children: (
                    <div>
                      {comments.length === 0 ? (
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无评论" />
                      ) : (
                        <div>
                          {comments.map((item) => (
                            <div
                              key={item.id}
                              style={{
                                display: 'flex',
                                gap: 10,
                                padding: '10px 0',
                                borderBottom: '1px solid var(--line2)',
                              }}
                            >
                              <Avatar size={30} style={{ flex: 'none' }}>
                                {item.authorName?.slice(0, 1)}
                              </Avatar>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontWeight: 600 }}>
                                  {item.authorName}
                                  <span className="muted" style={{ fontWeight: 400, fontSize: 11.5, marginLeft: 8 }}>
                                    {formatDateTime(item.createdAt)}
                                  </span>
                                </div>
                                <div style={{ whiteSpace: 'pre-wrap', color: 'var(--ink2)', marginTop: 3 }}>{item.body}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      <div style={{ marginTop: 12 }}>
                        <TextArea
                          rows={3}
                          maxLength={2000}
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder="写下你的评论或补充说明…"
                        />
                        <div
                          style={{
                            marginTop: 8,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            gap: 10,
                          }}
                        >
                          <span className="muted" style={{ fontSize: 12, lineHeight: 1 }}>
                            {commentText.length} / 2000
                          </span>
                          <Button type="primary" loading={submittingComment} disabled={!commentText.trim()} onClick={() => void submitComment()}>
                            发布评论
                          </Button>
                        </div>
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'activities',
                  label: '动态',
                  children: activities.length === 0 ? (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无动态" />
                  ) : (
                    <Timeline
                      items={activities.map((item) => ({
                        color: item.toStatus === 'DONE' ? 'green' : item.toStatus === 'REJECTED' ? 'red' : 'blue',
                        content: (
                          <div>
                            <div>
                              <strong>{item.actorName}</strong>{' '}
                              <span className="muted">{ACTIVITY_META[item.activityType] ?? item.activityType}</span>
                              {item.fromStatus && item.toStatus && item.fromStatus !== item.toStatus && (
                                <span style={{ marginLeft: 6 }}>
                                  <StatusTag status={item.fromStatus} />
                                  →
                                  <StatusTag status={item.toStatus} />
                                </span>
                              )}
                            </div>
                            <div style={{ marginTop: 2 }}>{item.detail}</div>
                            <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                              {formatDateTime(item.createdAt)}
                            </div>
                          </div>
                        ),
                      }))}
                    />
                  ),
                },
              ]}
            />
          </>
        ) : null}
      </Drawer>

      <Modal
        open={dialog !== null}
        title={dialogTitle}
        onCancel={() => { if (!dialogSubmitting) setDialog(null); }}
        onOk={() => void submitDialog()}
        okText="确认"
        cancelText="取消"
        confirmLoading={dialogSubmitting}
        centered
        okButtonProps={{ danger: dialog?.kind === 'accept' && dialog.conclusion === 'REWORK' }}
        destroyOnHidden
      >
        <Form form={dialogForm} layout="vertical">
          {dialog?.kind === 'edit' && (
            <>
              <Form.Item name="title" label="需求标题" rules={[{ required: true, message: '请输入需求标题' }]}>
                <Input maxLength={160} />
              </Form.Item>
              <Form.Item name="description" label="需求描述">
                <TextArea rows={3} maxLength={4000} />
              </Form.Item>
              <Space size={16} style={{ display: 'flex' }}>
                <Form.Item name="requirementType" label="需求类型" rules={[{ required: true }]} style={{ flex: 1 }}>
                  <Select
                    options={[
                      { value: 'FEATURE', label: '功能' },
                      { value: 'ENHANCEMENT', label: '优化' },
                      { value: 'DEFECT', label: '缺陷' },
                    ]}
                  />
                </Form.Item>
                <Form.Item name="priority" label="优先级" rules={[{ required: true }]} style={{ flex: 1 }}>
                  <Select
                    options={[
                      { value: 'URGENT', label: '紧急' },
                      { value: 'HIGH', label: '高' },
                      { value: 'MEDIUM', label: '中' },
                      { value: 'LOW', label: '低' },
                    ]}
                  />
                </Form.Item>
              </Space>
              <Space size={16} style={{ display: 'flex' }}>
                <Form.Item name="businessOwnerId" label="业务负责人" style={{ flex: 1 }}>
                  <Select
                    allowClear
                    placeholder="可选"
                    options={activeMembers.map((m) => ({ value: m.employeeId, label: `${m.name}（${m.role}）` }))}
                  />
                </Form.Item>
                <Form.Item name="dueDate" label="截止日期" style={{ flex: 1 }}>
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
              </Space>
              <Form.Item name="acceptanceCriteria" label="验收标准">
                <TextArea rows={3} maxLength={4000} />
              </Form.Item>
            </>
          )}

          {dialog?.kind === 'assign' && (
            <Form.Item name="assigneeId" label="执行人" rules={[{ required: true, message: '请选择执行人' }]}>
              <Select
                placeholder="选择同一项目的有效成员"
                options={activeMembers.map((m) => ({ value: m.employeeId, label: `${m.name}（${m.employeeNo}）· ${m.role}` }))}
              />
            </Form.Item>
          )}

          {dialog?.kind === 'transfer' && (
            <>
              <Form.Item name="assigneeId" label="接收人" rules={[{ required: true, message: '请选择接收人' }]}>
                <Select
                  placeholder="选择同一项目的有效成员"
                  options={activeMembers
                    .filter((m) => m.employeeId !== detail?.assigneeId)
                    .map((m) => ({ value: m.employeeId, label: `${m.name}（${m.employeeNo}）· ${m.role}` }))}
                />
              </Form.Item>
              <Form.Item name="reason" label="转派理由" rules={[{ required: true, message: '请填写转派理由' }]}>
                <TextArea rows={3} maxLength={500} />
              </Form.Item>
            </>
          )}

          {dialog?.kind === 'reason' && (
            <Form.Item
              name="reason"
              label={dialog.action === 'reopen' ? '重新打开理由' : dialog.action === 'hold' ? '挂起理由' : dialog.action === 'reject' ? '拒绝理由' : '取消理由'}
              rules={[{ required: true, message: '请填写理由' }]}
            >
              <TextArea rows={3} maxLength={500} />
            </Form.Item>
          )}

          {dialog?.kind === 'progress' && (
            <>
              <Form.Item name="hours" label="本次工时（小时）" rules={[{ required: true, message: '请填写工时' }]}>
                <InputNumber min={0.25} max={24} step={0.25} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="note" label="进度说明">
                <TextArea rows={3} maxLength={500} placeholder="本次完成了什么…" />
              </Form.Item>
            </>
          )}

          {dialog?.kind === 'evaluation' && (
            <>
              <Space size={16} style={{ display: 'flex' }}>
                <Form.Item name="businessValue" label="业务价值（1-5）" rules={[{ required: true }]} style={{ flex: 1 }}>
                  <InputNumber min={1} max={5} precision={0} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="urgency" label="紧急度（1-5）" rules={[{ required: true }]} style={{ flex: 1 }}>
                  <InputNumber min={1} max={5} precision={0} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="effortDays" label="工作量估算（人天）" rules={[{ required: true }]} style={{ flex: 1 }}>
                  <InputNumber min={0.25} max={9999} step={0.25} precision={2} style={{ width: '100%' }} />
                </Form.Item>
              </Space>
            </>
          )}

          {dialog?.kind === 'submitAcceptance' && (
            <>
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 12 }}
                title="上传代码、截图、文档等交付材料，系统将结合关联代码仓库调用 AI 判定完成度（代码仓库与 AI 接口暂为 TODO 占位）。"
              />
              <Form.Item name="materialNote" label="交付说明">
                <TextArea rows={3} maxLength={2000} placeholder="说明完成了哪些内容、交付物位置与验收方式" />
              </Form.Item>
              <Form.Item label="交付材料（代码、截图、文档等）" style={{ marginBottom: 4 }}>
                <AttachmentPicker
                  files={materialFiles}
                  onChange={setMaterialFiles}
                  disabled={dialogSubmitting}
                  hint="支持图片/常用文档，单个不超过 20MB，最多 10 个；提交后用于 AI 完成度评估与人工验收"
                />
              </Form.Item>
            </>
          )}

          {dialog?.kind === 'manualClose' && (
            <>
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 12 }}
                title="主动关闭后需求将进入「已完成」。请填写关闭描述，或上传交付附件（至少填写一项）；主任务存在未完成的下级任务时无法关闭。"
              />
              <Form.Item name="closeNote" label="关闭描述">
                <TextArea rows={3} maxLength={2000} placeholder="说明关闭原因、完成情况或交付物位置" />
              </Form.Item>
              <Form.Item label="附件（图片、文档等）" style={{ marginBottom: 4 }}>
                <AttachmentPicker
                  files={manualCloseFiles}
                  onChange={setManualCloseFiles}
                  disabled={dialogSubmitting}
                  hint="支持图片/常用文档，单个不超过 20MB，最多 10 个；与关闭描述至少填写一项"
                />
              </Form.Item>
            </>
          )}

          {dialog?.kind === 'accept' && (
            <>
              <Alert
                type={dialog.conclusion === 'PASS' ? 'success' : 'warning'}
                showIcon
                style={{ marginBottom: 12 }}
                title={
                  dialog.conclusion === 'PASS'
                    ? '通过后需求将进入「已完成」，提出人可提交完成反馈。'
                    : '退回后需求进入「返工中」，执行人需根据意见整改并重新提交验收。'
                }
              />
              <Form.Item name="qualityScore" label="验收质量评分（1-5）" rules={[{ required: true, message: '请填写质量评分' }]}>
                <InputNumber min={1} max={5} precision={0} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item
                name="comment"
                label={dialog.conclusion === 'PASS' ? '验收意见' : '退回原因（必填）'}
                rules={dialog.conclusion === 'REWORK' ? [{ required: true, message: '退回返工必须填写理由' }] : []}
              >
                <TextArea rows={3} maxLength={1000} />
              </Form.Item>
              <Form.Item
                label={dialog.conclusion === 'PASS' ? '测试通过附件（图片、文档）' : '返工说明附件（图片、文档）'}
                style={{ marginBottom: 4 }}
              >
                <AttachmentPicker
                  files={acceptFiles}
                  onChange={setAcceptFiles}
                  disabled={dialogSubmitting}
                  hint={
                    dialog.conclusion === 'PASS'
                      ? '可上传或按 Ctrl+V 粘贴测试截图、验收报告等图片/文档，图片/PDF/TXT 可预览，单个不超过 20MB，最多 10 个'
                      : '可上传或按 Ctrl+V 粘贴问题截图或返工说明文档，图片/PDF/TXT 可预览，单个不超过 20MB，最多 10 个'
                  }
                />
              </Form.Item>
            </>
          )}
        </Form>
      </Modal>
    </>
  );
}

function reasonActionToUi(action: 'reject' | 'hold' | 'reopen' | 'cancel'): RequirementAction {
  switch (action) {
    case 'reject':
      return 'REJECT';
    case 'hold':
      return 'HOLD';
    case 'reopen':
      return 'REOPEN';
    default:
      return 'CANCEL';
  }
}
