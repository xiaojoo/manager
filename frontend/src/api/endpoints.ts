import { http } from './http';
import type {
  AcceptanceConclusion,
  AttachmentResponse,
  AttachmentScope,
  AuditLogResponse,
  AuthMeResponse,
  CodeChangePayload,
  DashboardOverviewResponse,
  DepartmentResponse,
  DevUserOption,
  EmployeeResponse,
  EmployeeWorkflowTopologyResponse,
  EvaluationBundleResponse,
  ExternalAccountResponse,
  ExternalProvider,
  NotificationResponse,
  OutboxEventResponse,
  OutboxStatus,
  PageResult,
  PermissionConfigResponse,
  PlatformRole,
  ProjectDetailResponse,
  ProjectGroupResponse,
  ProjectResponse,
  ProjectRole,
  ReleasePayload,
  RequirementAction,
  RequirementActivityResponse,
  RequirementCommentResponse,
  RequirementDetailResponse,
  RequirementPriority,
  RequirementStatus,
  RequirementSummaryResponse,
  RequirementType,
  TaskHallApprovePayload,
  TaskHallCommentPayload,
  TaskHallCreatePayload,
  TaskHallOverviewResponse,
  TaskHallRejectPayload,
  TaskHallSubmitPayload,
  TaskHallTaskResponse,
} from './types';

// ------------------------------------------------------------------ 认证

export const authApi = {
  devUsers: () => http.get<DevUserOption[]>('/auth/dev-users'),
  me: (devUser?: string) => http.get<AuthMeResponse>('/auth/me', undefined, devUser),
};

// ------------------------------------------------------------------ 组织与员工

export interface EmployeeQuery {
  keyword?: string;
  departmentId?: number;
  status?: 'ACTIVE' | 'DISABLED';
  page?: number;
  size?: number;
}

export interface CreateEmployeePayload {
  employeeNo: string;
  name: string;
  email?: string;
  title?: string;
  departmentId: number;
}

export interface UpdateEmployeePayload {
  name: string;
  email?: string;
  title?: string;
  departmentId: number;
}

export const identityApi = {
  departments: () => http.get<DepartmentResponse[]>('/departments'),
  createDepartment: (payload: { code: string; name: string; parentId?: number | null }) =>
    http.post<DepartmentResponse>('/departments', payload),
  updateDepartment: (id: number, payload: { name: string; parentId?: number | null }) =>
    http.put<DepartmentResponse>(`/departments/${id}`, payload),
  deactivateDepartment: (id: number) => http.post<DepartmentResponse>(`/departments/${id}/deactivate`),

  projectGroups: () => http.get<ProjectGroupResponse[]>('/project-groups'),
  createProjectGroup: (payload: { name: string; parentId?: number | null }) =>
    http.post<ProjectGroupResponse>('/project-groups', payload),
  updateProjectGroup: (id: number, payload: { name: string; parentId?: number | null }) =>
    http.put<ProjectGroupResponse>(`/project-groups/${id}`, payload),
  addProjectGroupMember: (id: number, employeeId: number) =>
    http.post<ProjectGroupResponse>(`/project-groups/${id}/members`, { employeeId }),
  removeProjectGroupMember: (id: number, employeeId: number) =>
    http.delete<ProjectGroupResponse>(`/project-groups/${id}/members/${employeeId}`),

  employees: (query: EmployeeQuery) => http.get<PageResult<EmployeeResponse>>('/employees', { ...query }),
  employee: (id: number) => http.get<EmployeeResponse>(`/employees/${id}`),
  createEmployee: (payload: CreateEmployeePayload) => http.post<EmployeeResponse>('/employees', payload),
  updateEmployee: (id: number, payload: UpdateEmployeePayload) =>
    http.put<EmployeeResponse>(`/employees/${id}`, payload),
  disableEmployee: (id: number, reason?: string) =>
    http.post<EmployeeResponse>(`/employees/${id}/disable`, reason ? { reason } : {}),
  enableEmployee: (id: number) => http.post<EmployeeResponse>(`/employees/${id}/enable`),
  updatePlatformRoles: (id: number, platformRoles: PlatformRole[]) =>
    http.put<EmployeeResponse>(`/employees/${id}/platform-roles`, { platformRoles }),

  externalAccounts: (employeeId: number) =>
    http.get<ExternalAccountResponse[]>(`/employees/${employeeId}/external-accounts`),
  bindExternalAccount: (
    employeeId: number,
    payload: { provider: ExternalProvider; tenantId: string; externalUserId: string; displayName?: string },
  ) => http.post<ExternalAccountResponse>(`/employees/${employeeId}/external-accounts`, payload),
  unbindExternalAccount: (bindingId: number) => http.delete<void>(`/external-accounts/${bindingId}`),
};

// ------------------------------------------------------------------ 项目与成员

export interface CreateProjectPayload {
  code: string;
  name: string;
  description?: string;
  projectGroupId?: number | null;
  initialAdminId: number;
  attachmentIds?: number[];
}

export const projectApi = {
  list: () => http.get<ProjectResponse[]>('/projects'),
  get: (projectId: number) => http.get<ProjectDetailResponse>(`/projects/${projectId}`),
  create: (payload: CreateProjectPayload) => http.post<ProjectDetailResponse>('/projects', payload),
  update: (projectId: number, payload: { name: string; description?: string; projectGroupId?: number | null; attachmentIds?: number[] }) =>
    http.put<ProjectDetailResponse>(`/projects/${projectId}`, payload),
  addMember: (projectId: number, payload: { employeeId: number; role: ProjectRole }) =>
    http.post(`/projects/${projectId}/members`, payload),
  changeMemberRole: (projectId: number, employeeId: number, role: ProjectRole) =>
    http.put(`/projects/${projectId}/members/${employeeId}`, { role }),
  removeMember: (projectId: number, employeeId: number) =>
    http.delete<void>(`/projects/${projectId}/members/${employeeId}`),
};

// ------------------------------------------------------------------ 需求

export interface RequirementQuery {
  projectId?: number;
  statuses?: RequirementStatus[];
  priority?: RequirementPriority;
  assigneeId?: number;
  requesterId?: number;
  keyword?: string;
  overdue?: boolean;
  unassigned?: boolean;
  page?: number;
  size?: number;
  sort?: string;
}

export interface RequirementFormPayload {
  projectId?: number;
  title: string;
  description?: string;
  requirementType: RequirementType;
  priority: RequirementPriority;
  businessOwnerId?: number | null;
  dueDate?: string | null;
  acceptanceCriteria?: string;
  parentRequirementId?: number | null;
  attachmentIds?: number[];
}

// ------------------------------------------------------------------ 附件

export const attachmentApi = {
  upload: (file: File, scope: AttachmentScope) => {
    const form = new FormData();
    form.append('file', file);
    return http.upload<AttachmentResponse>('/attachments', form, { scope });
  },
  content: (id: number) => http.blob(`/attachments/${id}/content`),
};

const ACTION_PATHS: Partial<Record<RequirementAction, string>> = {
  SUBMIT: 'submit',
  WITHDRAW: 'withdraw',
  START_TRIAGE: 'triage',
  ACCEPT_POOL: 'accept-pool',
  CLAIM: 'claim',
  RESUME: 'resume',
  SUBMIT_ACCEPTANCE: 'submit-acceptance',
};

export const requirementApi = {
  search: (query: RequirementQuery) => http.get<PageResult<RequirementSummaryResponse>>('/requirements', { ...query }),
  get: (id: number) => http.get<RequirementDetailResponse>(`/requirements/${id}`),
  create: (payload: RequirementFormPayload) => http.post<RequirementDetailResponse>('/requirements', payload),
  update: (id: number, payload: Omit<RequirementFormPayload, 'projectId'>) =>
    http.put<RequirementDetailResponse>(`/requirements/${id}`, payload),
  simpleAction: (id: number, action: RequirementAction) => {
    const path = ACTION_PATHS[action];
    if (!path) throw new Error(`不支持的命令：${action}`);
    return http.post<RequirementDetailResponse>(`/requirements/${id}/${path}`);
  },
  reasonAction: (id: number, action: 'reject' | 'hold' | 'reopen' | 'cancel', reason: string) =>
    http.post<RequirementDetailResponse>(`/requirements/${id}/${action}`, { reason }),
  assign: (id: number, assigneeId: number) =>
    http.post<RequirementDetailResponse>(`/requirements/${id}/assign`, { assigneeId }),
  transfer: (id: number, assigneeId: number, reason: string) =>
    http.post<RequirementDetailResponse>(`/requirements/${id}/transfer`, { assigneeId, reason }),
  logProgress: (id: number, hours: number, note?: string) =>
    http.post<RequirementDetailResponse>(`/requirements/${id}/progress`, { hours, note }),
  claimRequirement: (id: number, autoCloseOnAiComplete: boolean) =>
    http.post<RequirementDetailResponse>(`/requirements/${id}/claim`, { autoCloseOnAiComplete }),
  submitAcceptance: (id: number, payload: { note?: string; attachmentIds?: number[] }) =>
    http.post<RequirementDetailResponse>(`/requirements/${id}/submit-acceptance`, payload),
  confirmAiComplete: (id: number) =>
    http.post<RequirementDetailResponse>(`/requirements/${id}/confirm-ai-complete`),
  manualClose: (id: number, payload: { note?: string; attachmentIds?: number[] }) =>
    http.post<RequirementDetailResponse>(`/requirements/${id}/manual-close`, payload),
  comments: (id: number) => http.get<RequirementCommentResponse[]>(`/requirements/${id}/comments`),
  addComment: (id: number, body: string) =>
    http.post<RequirementCommentResponse>(`/requirements/${id}/comments`, { body }),
  activities: (id: number) => http.get<RequirementActivityResponse[]>(`/requirements/${id}/activities`),
};

// ------------------------------------------------------------------ 评估与验收

export const evaluationApi = {
  bundle: (requirementId: number) =>
    http.get<EvaluationBundleResponse>(`/requirements/${requirementId}/evaluation`),
  saveEvaluation: (requirementId: number, payload: { businessValue: number; urgency: number; effortDays: number }) =>
    http.put<EvaluationBundleResponse>(`/requirements/${requirementId}/evaluation`, payload),
  saveChecklist: (
    requirementId: number,
    items: Array<{ title: string; weight: number; done: boolean; sortOrder?: number }>,
  ) => http.put<EvaluationBundleResponse>(`/requirements/${requirementId}/checklist`, { items }),
  decideAcceptance: (
    requirementId: number,
    payload: { conclusion: AcceptanceConclusion; qualityScore: number; comment?: string; attachmentIds?: number[] },
  ) => http.post<EvaluationBundleResponse>(`/requirements/${requirementId}/acceptance`, payload),
  submitFeedback: (
    requirementId: number,
    payload: { satisfactionScore: number; timelinessScore: number; comment?: string },
  ) => http.post<EvaluationBundleResponse>(`/requirements/${requirementId}/feedback`, payload),
};

// ------------------------------------------------------------------ 通知

export const notificationApi = {
  list: (params: { unreadOnly?: boolean; page?: number; size?: number }, devUser?: string) =>
    http.get<PageResult<NotificationResponse>>('/notifications', { ...params }, devUser),
  unreadCount: (devUser?: string) => http.get<{ count: number }>('/notifications/unread-count', undefined, devUser),
  markRead: (id: number, devUser?: string) =>
    http.post<NotificationResponse>(`/notifications/${id}/read`, undefined, undefined, devUser),
  markAllRead: (devUser?: string) =>
    http.post<void>('/notifications/read-all', undefined, undefined, devUser),
};

// ------------------------------------------------------------------ 审计 / Outbox / 报表

export interface AuditQuery {
  resourceType?: string;
  resourceId?: number;
  projectId?: number;
  actorId?: number;
  action?: string;
  page?: number;
  size?: number;
}

export const auditApi = {
  search: (query: AuditQuery) => http.get<PageResult<AuditLogResponse>>('/audit-logs', { ...query }),
  outbox: (query: { status?: OutboxStatus; page?: number; size?: number }) =>
    http.get<PageResult<OutboxEventResponse>>('/admin/outbox', { ...query }),
  retryOutbox: (id: number) => http.post<OutboxEventResponse>(`/admin/outbox/${id}/retry`),
};

export const reportApi = {
  overview: (days: number) => http.get<DashboardOverviewResponse>('/reports/overview', { days }),
};

export const topologyApi = {
  employeeWorkflow: (employeeId?: number, requirementId?: number) =>
    http.get<EmployeeWorkflowTopologyResponse>('/topology', { employeeId, requirementId }),
  codePatch: (id: number, changeId: number) =>
    http.get<string>(`/topology/requirements/${id}/code-changes/${changeId}/patch`),
  registerChange: (id: number, payload: CodeChangePayload) =>
    http.post<number>(`/topology/requirements/${id}/code-changes`, payload),
  registerRelease: (id: number, payload: ReleasePayload) =>
    http.post<number>(`/topology/requirements/${id}/releases`, payload),
};

// ------------------------------------------------------------------ 任务大厅

export const taskHallApi = {
  overview: () => http.get<TaskHallOverviewResponse>('/task-hall'),
  create: (payload: TaskHallCreatePayload) => http.post<TaskHallTaskResponse>('/task-hall', payload),
  detail: (id: number) => http.get<TaskHallTaskResponse>(`/task-hall/tasks/${id}`),
  claim: (id: number) => http.post<TaskHallTaskResponse>(`/task-hall/tasks/${id}/claim`),
  submit: (id: number, payload: TaskHallSubmitPayload) =>
    http.post<TaskHallTaskResponse>(`/task-hall/tasks/${id}/submit`, payload),
  appendDelivery: (id: number, payload: TaskHallSubmitPayload) =>
    http.post<TaskHallTaskResponse>(`/task-hall/tasks/${id}/append`, payload),
  addComment: (id: number, payload: TaskHallCommentPayload) =>
    http.post<TaskHallTaskResponse>(`/task-hall/tasks/${id}/comments`, payload),
  setCommentsClosed: (id: number, closed: boolean) =>
    http.post<TaskHallTaskResponse>(`/task-hall/tasks/${id}/comments/status`, { closed }),
  approve: (id: number, payload: TaskHallApprovePayload) =>
    http.post<TaskHallTaskResponse>(`/task-hall/tasks/${id}/approve`, payload),
  reject: (id: number, payload: TaskHallRejectPayload) =>
    http.post<TaskHallTaskResponse>(`/task-hall/tasks/${id}/reject`, payload),
  close: (id: number) => http.post<TaskHallTaskResponse>(`/task-hall/tasks/${id}/close`),
};

// ------------------------------------------------------------------ 权限点配置

export const permissionApi = {
  config: () => http.get<PermissionConfigResponse>('/permission-config'),
  saveJob: (title: string | null, permissionCodes: string[]) =>
    http.put<PermissionConfigResponse>('/permission-config/jobs', { title, permissionCodes }),
  saveRole: (role: PlatformRole, permissionCodes: string[]) =>
    http.put<PermissionConfigResponse>(`/permission-config/platform-roles/${role}`, { permissionCodes }),
};
