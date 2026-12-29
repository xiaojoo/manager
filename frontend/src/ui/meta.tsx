import { Tag } from 'antd';
import dayjs from 'dayjs';
import type {
  AcceptanceConclusion,
  ExternalProvider,
  OutboxStatus,
  PlatformRole,
  ProjectRole,
  RequirementAction,
  RequirementPriority,
  RequirementStatus,
  RequirementType,
} from '../api/types';

type Meta = { label: string; color: string };

export const STATUS_META: Record<RequirementStatus, Meta> = {
  DRAFT: { label: '草稿', color: 'default' },
  SUBMITTED: { label: '已提交', color: 'blue' },
  TRIAGE: { label: '待分诊', color: 'gold' },
  OPEN: { label: '待领取', color: 'cyan' },
  IN_PROGRESS: { label: '进行中', color: 'geekblue' },
  IN_REVIEW: { label: '待验收', color: 'purple' },
  DONE: { label: '已完成', color: 'green' },
  REJECTED: { label: '已拒绝', color: 'red' },
  ON_HOLD: { label: '已挂起', color: 'orange' },
  REWORK: { label: '返工中', color: 'volcano' },
  CANCELLED: { label: '已取消', color: 'default' },
};

export const PRIORITY_META: Record<RequirementPriority, Meta> = {
  LOW: { label: '低', color: 'default' },
  MEDIUM: { label: '中', color: 'blue' },
  HIGH: { label: '高', color: 'orange' },
  URGENT: { label: '紧急', color: 'red' },
};

export const TYPE_META: Record<RequirementType, Meta> = {
  FEATURE: { label: '功能', color: 'geekblue' },
  ENHANCEMENT: { label: '优化', color: 'cyan' },
  DEFECT: { label: '缺陷', color: 'magenta' },
};

export const PROJECT_ROLE_META: Record<ProjectRole, Meta> = {
  PROJECT_ADMIN: { label: '项目管理员', color: 'gold' },
  PROJECT_MANAGER: { label: '项目经理', color: 'blue' },
  ACCEPTOR: { label: '验收人', color: 'purple' },
  EXECUTOR: { label: '执行人', color: 'default' },
};

export const PLATFORM_ROLE_META: Record<PlatformRole, Meta> = {
  PLATFORM_ADMIN: { label: '平台管理员', color: 'volcano' },
  ORG_ADMIN: { label: '组织管理员', color: 'blue' },
};

export const PROVIDER_META: Record<ExternalProvider, string> = {
  WECOM: '企业微信',
  DINGTALK: '钉钉',
  FEISHU: '飞书',
  KEYCLOAK_UPSTREAM: 'Keycloak 上游',
  HR: 'HR 主数据',
  LDAP: 'LDAP',
  DISCOURSE: 'Discourse',
};

export const CONCLUSION_META: Record<AcceptanceConclusion, Meta> = {
  PASS: { label: '验收通过', color: 'green' },
  REWORK: { label: '退回返工', color: 'volcano' },
};

export const OUTBOX_META: Record<OutboxStatus, Meta> = {
  PENDING: { label: '待投递', color: 'gold' },
  SENT: { label: '已投递', color: 'green' },
  FAILED: { label: '投递失败', color: 'red' },
};

export const ACTION_LABEL: Record<RequirementAction, string> = {
  EDIT: '编辑需求',
  SUBMIT: '提交需求',
  WITHDRAW: '撤回为草稿',
  START_TRIAGE: '开始分诊',
  ACCEPT_POOL: '接受到待领取池',
  ASSIGN: '分派执行人',
  REJECT: '拒绝需求',
  HOLD: '挂起需求',
  RESUME: '恢复工作',
  CLAIM: '领取需求',
  UPDATE_PROGRESS: '登记工时',
  SUBMIT_ACCEPTANCE: '提交验收',
  ACCEPT_PASS: '验收通过',
  ACCEPT_REWORK: '退回返工',
  CONFIRM_AI_COMPLETE: '确认 AI 评估并结单',
  CLOSE_MANUALLY: '主动关闭',
  REOPEN: '重新打开',
  CANCEL: '取消需求',
  TRANSFER: '转派需求',
  COMMENT: '发表评论',
  EDIT_EVALUATION: '编辑实施前评估',
  EDIT_CHECKLIST: '编辑验收清单',
};

export const ACTIVITY_META: Record<string, string> = {
  CREATED: '创建需求',
  UPDATED: '更新需求',
  COMMENTED: '发表评论',
  STATUS_CHANGED: '状态变更',
  CLAIMED: '领取需求',
  ASSIGNED: '分派需求',
  PROGRESS_UPDATED: '登记工时',
  TRANSFERRED: '转派需求',
  REOPENED: '重新打开',
};

export function formatDateTime(value?: string | null): string {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '—';
}

export function formatDate(value?: string | null): string {
  return value ? dayjs(value).format('YYYY-MM-DD') : '—';
}

export function StatusTag({ status }: { status: RequirementStatus }) {
  const meta = STATUS_META[status] ?? { label: status, color: 'default' };
  return <Tag color={meta.color}>{meta.label}</Tag>;
}

export function PriorityTag({ priority }: { priority: RequirementPriority }) {
  const meta = PRIORITY_META[priority] ?? { label: priority, color: 'default' };
  return <Tag color={meta.color}>{meta.label}</Tag>;
}

export function TypeTag({ type }: { type: RequirementType }) {
  const meta = TYPE_META[type] ?? { label: type, color: 'default' };
  return <Tag color={meta.color}>{meta.label}</Tag>;
}

export function ProjectRoleTag({ role }: { role: ProjectRole | null }) {
  if (!role) return <Tag>非成员</Tag>;
  const meta = PROJECT_ROLE_META[role] ?? { label: role, color: 'default' };
  return <Tag color={meta.color}>{meta.label}</Tag>;
}

export function PlatformRoleTags({ roles }: { roles: PlatformRole[] }) {
  if (!roles || roles.length === 0) return <span className="muted">普通员工</span>;
  return (
    <>
      {roles.map((role) => {
        const meta = PLATFORM_ROLE_META[role];
        return (
          <Tag key={role} color={meta?.color}>
            {meta?.label ?? role}
          </Tag>
        );
      })}
    </>
  );
}