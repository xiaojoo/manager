/** 与后端 DTO 对应的 TypeScript 类型（字段名与后端 record 保持一致）。 */

export type PlatformRole = 'PLATFORM_ADMIN' | 'ORG_ADMIN';
export type ProjectRole = 'PROJECT_ADMIN' | 'PROJECT_MANAGER' | 'ACCEPTOR' | 'EXECUTOR';
export type ProjectStatus = 'ACTIVE' | 'ARCHIVED';
export type EmployeeStatus = 'ACTIVE' | 'DISABLED';

export type RequirementStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'TRIAGE'
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'IN_REVIEW'
  | 'DONE'
  | 'REJECTED'
  | 'ON_HOLD'
  | 'REWORK'
  | 'CANCELLED';

export type RequirementType = 'FEATURE' | 'ENHANCEMENT' | 'DEFECT';
export type RequirementPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type RequirementAction =
  | 'EDIT'
  | 'SUBMIT'
  | 'WITHDRAW'
  | 'START_TRIAGE'
  | 'ACCEPT_POOL'
  | 'ASSIGN'
  | 'REJECT'
  | 'HOLD'
  | 'RESUME'
  | 'CLAIM'
  | 'UPDATE_PROGRESS'
  | 'SUBMIT_ACCEPTANCE'
  | 'ACCEPT_PASS'
  | 'ACCEPT_REWORK'
  | 'CONFIRM_AI_COMPLETE'
  | 'CLOSE_MANUALLY'
  | 'REOPEN'
  | 'CANCEL'
  | 'TRANSFER'
  | 'COMMENT'
  | 'EDIT_EVALUATION'
  | 'EDIT_CHECKLIST';

export type AcceptanceConclusion = 'PASS' | 'REWORK';
export type ExternalProvider =
  | 'WECOM'
  | 'DINGTALK'
  | 'FEISHU'
  | 'KEYCLOAK_UPSTREAM'
  | 'HR'
  | 'LDAP'
  | 'DISCOURSE';
export type OutboxStatus = 'PENDING' | 'SENT' | 'FAILED';

export interface PageResult<T> {
  items: T[];
  page: number;
  size: number;
  total: number;
  totalPages: number;
}

export interface DevUserOption {
  id: number;
  employeeNo: string;
  name: string;
  title: string | null;
  departmentName: string | null;
  platformRoles: PlatformRole[];
}

export interface AuthMeResponse {
  employeeId: number;
  employeeNo: string;
  name: string;
  title: string | null;
  departmentName: string | null;
  platformRoles: PlatformRole[];
  authMode: string;
}

export interface DepartmentResponse {
  id: number;
  code: string;
  name: string;
  parentId: number | null;
  active: boolean;
  employeeCount: number;
  createdAt: string;
}

export interface EmployeeResponse {
  id: number;
  employeeNo: string;
  name: string;
  email: string | null;
  title: string | null;
  departmentId: number | null;
  departmentName: string | null;
  status: EmployeeStatus;
  platformRoles: PlatformRole[];
  createdAt: string;
}

export interface ExternalAccountResponse {
  id: number;
  employeeId: number;
  provider: ExternalProvider;
  tenantId: string;
  externalUserId: string;
  displayName: string | null;
  boundAt: string;
}

export interface ProjectResponse {
  id: number;
  code: string;
  name: string;
  description: string | null;
  projectGroupId: number | null;
  projectGroupName: string | null;
  status: ProjectStatus;
  myRole: ProjectRole | null;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectMemberResponse {
  id: number;
  employeeId: number;
  employeeNo: string | null;
  name: string;
  title: string | null;
  role: ProjectRole;
  active: boolean;
  joinedAt: string;
  leftAt: string | null;
}

export interface ProjectDetailResponse {
  id: number;
  code: string;
  name: string;
  description: string | null;
  projectGroupId: number | null;
  projectGroupName: string | null;
  status: ProjectStatus;
  myRole: ProjectRole | null;
  canManageMembers: boolean;
  canEditProject: boolean;
  attachments: AttachmentResponse[];
  members: ProjectMemberResponse[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectGroupMemberResponse {
  employeeId: number;
  employeeNo: string | null;
  name: string;
  title: string | null;
}

export interface ProjectGroupResponse {
  id: number;
  name: string;
  parentId: number | null;
  memberCount: number;
  members: ProjectGroupMemberResponse[];
  createdAt: string;
}

export interface RequirementSummaryResponse {
  id: number;
  projectId: number;
  projectCode: string | null;
  projectName: string | null;
  projectGroupName: string | null;
  title: string;
  requirementType: RequirementType;
  priority: RequirementPriority;
  status: RequirementStatus;
  requesterId: number | null;
  requesterName: string | null;
  businessOwnerId: number | null;
  businessOwnerName: string | null;
  assigneeId: number | null;
  assigneeName: string | null;
  dueDate: string | null;
  overdue: boolean;
  spentHours: number;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

export type AttachmentScope = 'PROJECT' | 'REQUIREMENT' | 'REQUIREMENT_DELIVERY' | 'ACCEPTANCE' | 'TASK_HALL' | 'TASK_HALL_COMMENT';
export type AttachmentKind = 'IMAGE' | 'DOCUMENT';

export interface AttachmentResponse {
  id: number;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  kind: AttachmentKind;
  scope: AttachmentScope;
  requirementId: number | null;
  acceptanceRecordId: number | null;
  uploadedBy: number | null;
  createdAt: string;
}

export interface RequirementDetailResponse extends RequirementSummaryResponse {
  description: string | null;
  acceptanceCriteria: string | null;
  holdPreviousStatus: RequirementStatus | null;
  duplicateOfId: number | null;
  createdBy: number | null;
  createdByName: string | null;
  viewerActions: RequirementAction[];
  attachments: AttachmentResponse[];
  parentRequirementId: number | null;
  parentRequirementTitle: string | null;
  childRequirementCount: number;
  completedChildRequirementCount: number;
  autoCloseOnAiComplete: boolean;
  aiCompletionPercent: number | null;
  aiEvaluationStatus: string | null;
  aiEvaluationSummary: string | null;
  aiEvaluatedAt: string | null;
  aiConfirmPending: boolean;
  aiConfirmedAt: string | null;
  materialNote: string | null;
  materialsSubmittedAt: string | null;
  deliveryAttachments: AttachmentResponse[];
}

export interface RequirementCommentResponse {
  id: number;
  requirementId: number;
  authorId: number;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface RequirementActivityResponse {
  id: number;
  requirementId: number;
  actorId: number;
  actorName: string;
  activityType: string;
  fromStatus: RequirementStatus | null;
  toStatus: RequirementStatus | null;
  detail: string;
  createdAt: string;
}

export interface EvaluationResponse {
  requirementId: number;
  businessValue: number;
  urgency: number;
  effortDays: number;
  createdBy: number | null;
  createdByName: string | null;
  updatedAt: string;
}

export interface ChecklistItemResponse {
  id: number;
  requirementId: number;
  title: string;
  weight: number;
  done: boolean;
  sortOrder: number;
}

export interface AcceptanceRecordResponse {
  id: number;
  requirementId: number;
  reviewerId: number;
  reviewerName: string;
  reviewRound: number;
  conclusion: AcceptanceConclusion;
  qualityScore: number;
  completionPercent: number;
  commentText: string | null;
  createdAt: string;
  attachments: AttachmentResponse[];
}

export interface FeedbackResponse {
  id: number;
  requirementId: number;
  requesterId: number;
  requesterName: string;
  satisfactionScore: number;
  timelinessScore: number;
  commentText: string | null;
  createdAt: string;
}

export interface EvaluationBundleResponse {
  requirementId: number;
  evaluation: EvaluationResponse | null;
  checklist: ChecklistItemResponse[];
  totalWeight: number;
  doneWeight: number;
  completionPercent: number;
  acceptanceRecords: AcceptanceRecordResponse[];
  feedback: FeedbackResponse | null;
  canEditEvaluation: boolean;
  canEditChecklist: boolean;
  canAccept: boolean;
  canSubmitFeedback: boolean;
}

export interface NotificationResponse {
  id: number;
  recipientId: number;
  notificationType: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  sentAt: string | null;
  createdAt: string;
}

export interface OutboxEventResponse {
  id: number;
  aggregateType: string;
  aggregateId: number;
  eventType: string;
  payload: string;
  status: OutboxStatus;
  attempts: number;
  availableAt: string;
  processedAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogResponse {
  id: number;
  actorId: number | null;
  actorName: string | null;
  action: string;
  resourceType: string;
  resourceId: number | null;
  projectId: number | null;
  summary: string;
  beforeData: string | null;
  afterData: string | null;
  reason: string | null;
  occurredAt: string;
}

export interface DailyPoint {
  date: string;
  created: number;
  completed: number;
}

export interface ProjectOverview {
  id: number;
  code: string;
  name: string;
  status: ProjectStatus;
  total: number;
  done: number;
  inProgress: number;
  open: number;
  overdue: number;
}

export interface WorkloadItem {
  employeeId: number;
  employeeNo: string;
  name: string;
  title: string | null;
  activeCount: number;
}

export interface DashboardOverviewResponse {
  generatedAt: string;
  days: number;
  from: string;
  to: string;
  projectCount: number;
  total: number;
  open: number;
  done: number;
  completedInPeriod: number;
  overdue: number;
  completionRate: number;
  byStatus: Partial<Record<RequirementStatus, number>>;
  byPriority: Partial<Record<RequirementPriority, number>>;
  byType: Partial<Record<string, number>>;
  throughput: DailyPoint[];
  projects: ProjectOverview[];
  workload: WorkloadItem[];
}

export interface EmployeeWorkflowTopologyResponse {
  generatedAt: string;
  employee: {
    id: number;
    employeeNo: string;
    name: string;
    title: string | null;
    department: string | null;
    status: EmployeeStatus;
    platformRoles?: string[];
  };
  tasks: WorkflowTaskNode[];
  hrEvents: HrWorkflowEventNode[];
}

export interface WorkflowPersonNode {
  id: number;
  employeeNo: string | null;
  name: string;
  title: string | null;
  role: string;
}

export interface WorkflowStageNode {
  key: string;
  recordId: number | null;
  label: string;
  state: 'done' | 'pending' | 'rework';
  actorName: string | null;
  occurredAt: string | null;
  detail: string | null;
}

export interface CodeFileNode {
  path: string;
  insertedLines: number;
  deletedLines: number;
}

export interface CodeChangePayload {
  commitSha: string;
  branchName: string;
  title: string;
  summary: string | null;
  status: 'IN_PROGRESS' | 'READY' | 'REVIEW' | 'MERGED';
  files: CodeFileNode[];
  patch?: string;
  occurredAt?: string;
}

export interface CodeChangeNode extends Omit<CodeChangePayload, 'status' | 'patch'> {
  id: number;
  hasPatch: boolean;
  changedFiles: number;
  insertedLines: number;
  deletedLines: number;
  status: string;
  authorName: string;
  occurredAt: string;
}

export interface ReleasePayload {
  codeChangeId: number | null;
  releaseTag: string;
  environment: string;
  notes: string | null;
  releasedAt?: string;
}

export interface ReleaseNode extends ReleasePayload {
  id: number;
  publisherName: string;
  releasedAt: string;
}

export interface WorkflowTaskNode {
  id: number;
  projectId: number;
  projectCode: string | null;
  projectName: string | null;
  title: string;
  status: RequirementStatus;
  priority: RequirementPriority;
  spentHours: number;
  createdAt: string;
  completedAt: string | null;
  requester: WorkflowPersonNode | null;
  businessOwner: WorkflowPersonNode | null;
  assignee: WorkflowPersonNode | null;
  tester: WorkflowPersonNode | null;
  participants: WorkflowPersonNode[];
  stages: WorkflowStageNode[];
  codeChanges: CodeChangeNode[];
  releases: ReleaseNode[];
}

export interface HrWorkflowEventNode {
  id: number;
  source: 'DIRECTORY' | 'HR';
  eventType: string;
  title: string;
  detail: string | null;
  status: string;
  actorName: string | null;
  occurredAt: string;
}

export type TaskHallStatus = 'OPEN' | 'CLAIMED' | 'SUBMITTED' | 'APPROVED' | 'DONE';
export type TaskHallRarity = 'SHENG' | 'TIAN' | 'DI' | 'XUAN' | 'HUANG' | 'FAN';
export type TaskHallCategory = 'ENGINEERING' | 'TESTING' | 'OPERATIONS' | 'DATA' | 'DOCUMENTATION' | 'DESIGN';

export interface TaskHallEventResponse {
  id: number;
  type: 'PUBLISH' | 'CLAIM' | 'SUBMIT' | 'APPEND' | 'APPROVE' | 'REJECT' | 'CLOSE' | 'COMMENT_CLOSED' | 'COMMENT_OPENED';
  typeLabel: string;
  actorId: number | null;
  actorName: string;
  content: string;
  createdAt: string;
}

export interface TaskHallCommentResponse {
  id: number;
  authorId: number | null;
  authorName: string;
  content: string;
  rating: number | null;
  attachments: AttachmentResponse[];
  createdAt: string;
}

export interface TaskHallCommentPayload {
  content: string;
  rating?: number | null;
  attachmentIds?: number[];
}

export interface TaskHallSubmitPayload {
  note: string;
  attachmentIds: number[];
}

export interface TaskHallApprovePayload {
  score: number;
  note?: string;
}

export interface TaskHallRejectPayload {
  note: string;
}

export interface TaskHallCreatePayload {
  title: string;
  summary: string;
  description: string;
  requirements: string;
  category: TaskHallCategory;
  rarity: TaskHallRarity;
  rewardPoints: number;
  rewardTitle?: string | null;
  deadline: string;
}

export interface TaskHallTaskResponse {
  id: number;
  title: string;
  summary: string;
  description: string;
  requirements: string[];
  category: string;
  categoryLabel: string;
  rarity: TaskHallRarity;
  rarityLabel: string;
  rewardPoints: number;
  rewardTitle: string | null;
  deadline: string;
  remainingDays: number;
  status: TaskHallStatus;
  statusLabel: string;
  issuerName: string;
  claimerId: number | null;
  claimerName: string | null;
  claimedAt: string | null;
  completedAt: string | null;
  claimedByMe: boolean;
  claimable: boolean;
  issuedByMe: boolean;
  submissionNote: string | null;
  submittedAt: string | null;
  reviewNote: string | null;
  reviewScore: number | null;
  reviewedAt: string | null;
  closedAt: string | null;
  commentsClosed: boolean;
  canManageComments: boolean;
  attachments: AttachmentResponse[];
  events: TaskHallEventResponse[];
  comments: TaskHallCommentResponse[];
}

export interface TaskHallRankingResponse {
  rank: number;
  employeeId: number;
  name: string;
  employeeTitle: string;
  points: number;
  completedTasks: number;
  streakDays: number;
  honorTitle: string;
  isMe: boolean;
}

export interface TaskHallStatsResponse {
  totalCount: number;
  openCount: number;
  claimedCount: number;
  doneCount: number;
  openRewardPoints: number;
}

export interface TaskHallMeResponse {
  employeeId: number;
  name: string;
  rank: number;
  points: number;
  completedTasks: number;
  streakDays: number;
  honorTitle: string;
  claimedCount: number;
  inProgressCount: number;
}

export interface TaskHallOverviewResponse {
  tasks: TaskHallTaskResponse[];
  rankings: TaskHallRankingResponse[];
  stats: TaskHallStatsResponse;
  me: TaskHallMeResponse;
}

// ------------------------------------------------------------------ 权限点配置

export interface PermissionPoint {
  code: string;
  name: string;
  category: string;
  description: string | null;
  sortOrder: number;
}

export interface JobPermissionConfig {
  title: string;
  employeeCount: number;
  permissionCodes: string[];
}

export interface RolePermissionConfig {
  role: PlatformRole;
  label: string;
  permissionCodes: string[];
}

export interface PermissionConfigResponse {
  points: PermissionPoint[];
  defaultJobPermissionCodes: string[];
  jobs: JobPermissionConfig[];
  roles: RolePermissionConfig[];
}
