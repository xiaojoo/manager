# 企业管理平台 API 文档

- Base URL：`http://localhost:8080`，业务接口统一以 `/api` 为前缀
- 内容类型：`application/json`
- 认证（开发模式）：请求头 `X-Dev-User: <员工号>`（大写，如 `ZHANGWEI`）；不带头时回退到 `app.security.dev-default-user`（dev 配置为 `ADMIN`）。生产 `oidc` 模式使用 `Authorization: Bearer <Keycloak JWT>`。

## 统一约定

成功响应：

```json
{ "code": "OK", "message": "success", "data": { }, "timestamp": "2026-12-18T02:30:00Z" }
```

错误响应（HTTP 状态码 + 同样结构）：

| HTTP | code | 说明 |
| --- | --- | --- |
| 400 | `VALIDATION_FAILED` | 参数校验失败，`details.fields` 给出字段级错误 |
| 401 | `UNAUTHORIZED` | 未登录、账号停用或不存在 |
| 403 | `FORBIDDEN` | 无权限 |
| 404 | `NOT_FOUND` | 资源不存在 |
| 409 | `CONFLICT` | 状态冲突 / 唯一约束冲突 |

分页响应 `PageResult<T>`：`{ items, page, size, total, totalPages }`（`page` 从 0 开始）。

## 枚举

- `RequirementStatus`：`DRAFT`、`SUBMITTED`、`TRIAGE`、`OPEN`、`IN_PROGRESS`、`ON_HOLD`、`REWORK`、`IN_REVIEW`、`DONE`、`REJECTED`、`CANCELLED`
- `Priority`：`LOW`、`MEDIUM`、`HIGH`、`URGENT`
- `RequirementType`：`FEATURE`、`ENHANCEMENT`、`DEFECT`
- `ProjectRole`：`PROJECT_ADMIN`、`PROJECT_MANAGER`、`ACCEPTOR`、`EXECUTOR`
- `PlatformRole`：`PLATFORM_ADMIN`、`ORG_ADMIN`
- `AcceptanceConclusion`：`PASS`、`REWORK`
- `AttachmentScope`：`REQUIREMENT`（新建需求附件）、`ACCEPTANCE`（验收/测试通过附件）
- `ExternalProvider`：`WECOM`、`DINGTALK`、`FEISHU`、`KEYCLOAK_UPSTREAM`、`HR`、`LDAP`、`DISCOURSE`
- `OutboxStatus`：`PENDING`、`SENT`、`FAILED`

---

## 认证

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/auth/me` | 当前登录员工：`employeeId, employeeNo, name, title, departmentName, platformRoles, authMode` |
| GET | `/api/auth/dev-users` | 仅 dev 模式：可供切换的演示账号列表（无需登录头） |

## 组织与员工（identity）

| 方法 | 路径 | 权限 | 请求 / 说明 |
| --- | --- | --- | --- |
| GET | `/api/departments` | 登录 | 部门列表（含 `active`、`employeeCount`） |
| POST | `/api/departments` | ORG_ADMIN | `{ code, name, parentId? }`，code 唯一 |
| PUT | `/api/departments/{id}` | ORG_ADMIN | `{ name, parentId? }`，禁止形成环 |
| POST | `/api/departments/{id}/deactivate` | ORG_ADMIN | 停用部门；存在在职员工或启用子部门时拒绝 |
| GET | `/api/employees` | 登录 | 查询参数：`keyword`、`departmentId`、`status(ACTIVE\|DISABLED)`、`page`、`size` |
| GET | `/api/employees/{id}` | 登录 | 员工详情 |
| POST | `/api/employees` | ORG_ADMIN | `{ employeeNo, name, email?, title?, departmentId }`，employeeNo 自动转大写且唯一 |
| PUT | `/api/employees/{id}` | ORG_ADMIN | `{ name, email?, title?, departmentId }` |
| POST | `/api/employees/{id}/disable` | ORG_ADMIN | `{ reason? }`，不可停用自己 |
| POST | `/api/employees/{id}/enable` | ORG_ADMIN | 启用员工 |
| PUT | `/api/employees/{id}/platform-roles` | PLATFORM_ADMIN | `{ platformRoles: PlatformRole[] }` |
| GET | `/api/employees/{employeeId}/external-accounts` | 登录 | 该员工的外部账号绑定列表 |
| POST | `/api/employees/{employeeId}/external-accounts` | ORG_ADMIN | `{ provider, tenantId, externalUserId, displayName? }`；同 provider+tenantId+externalUserId 仅可绑定一名员工 |
| DELETE | `/api/external-accounts/{bindingId}` | ORG_ADMIN | 解绑外部账号 |

## 岗位与平台角色权限点配置（permission）

| 方法 | 路径 | 权限 | 请求 / 说明 |
| --- | --- | --- | --- |
| GET | `/api/permission-config` | 登录 | 返回权限点目录与配置：`points`（`code,name,category,description,sortOrder`）、`defaultJobPermissionCodes`（默认岗位兜底，员工岗位为空或未匹配时使用）、`jobs`（`title,employeeCount,permissionCodes`）、`roles`（`role,label,permissionCodes`） |
| PUT | `/api/permission-config/jobs` | PLATFORM_ADMIN / ORG_ADMIN | `{ title?: string \| null, permissionCodes: string[] }`；整体替换该岗位已开通权限点；`title` 为空表示默认岗位（兜底） |
| PUT | `/api/permission-config/platform-roles/{role}` | PLATFORM_ADMIN | `{ permissionCodes: string[] }`；`role` 取 `PLATFORM_ADMIN` / `ORG_ADMIN`，整体替换该平台角色已开通权限点 |

- 权限点目录由 Flyway 初始化（22 项，按 `需求 / 协作 / 交付 / 项目 / 治理 / 组织` 分类），岗位与平台角色的初始勾选值与既有展示一致；未知权限点编码或未知平台角色返回 400。
- 保存操作记录审计日志（`JOB_PERMISSIONS_UPDATED` / `PLATFORM_ROLE_PERMISSIONS_UPDATED`），并返回更新后的全量配置。
- 当前配置用于「成员与权限 → 权限配置」页面以及工作流拓扑「岗位与权限」视图的展示；接口级业务授权仍沿用既有平台角色 / 项目角色校验，尚未按权限点逐项拦截。

## 项目与成员（project）

| 方法 | 路径 | 权限 | 请求 / 说明 |
| --- | --- | --- | --- |
| GET | `/api/projects` | 登录 | 当前用户可见项目（平台管理员可见全部，`myRole` 可为 null） |
| POST | `/api/projects` | ORG_ADMIN / PLATFORM_ADMIN | `{ code, name, description?, initialAdminId, attachmentIds?: number[] }`，创建人自动加入；初始管理员成为 `PROJECT_ADMIN`；项目附件先通过上传接口以 `scope=PROJECT` 暂存 |
| GET | `/api/projects/{projectId}` | 项目成员 / 治理管理员 | 项目详情：`attachments、members、canManageMembers、canEditProject、myRole` |
| PUT | `/api/projects/{projectId}` | 项目管理员 / 治理管理员 | `{ name, description?, attachmentIds?: number[] }`，可修改项目基本信息并追加项目资料附件 |
| POST | `/api/projects/{projectId}/members` | 项目管理员 | `{ employeeId, role }`，员工须在职 |
| PUT | `/api/projects/{projectId}/members/{employeeId}` | 项目管理员 | `{ role }`，不能移除/降级最后一名项目管理员 |
| DELETE | `/api/projects/{projectId}/members/{employeeId}` | 项目管理员 | 移除成员（逻辑退出，保留历史审计与需求引用） |

## 需求（requirement）

| 方法 | 路径 | 请求 / 说明 |
| --- | --- | --- |
| GET | `/api/requirements` | 查询参数：`projectId`、`statuses`（多值）、`priority`、`assigneeId`、`requesterId`、`keyword`、`overdue`、`unassigned`、`page`、`size`、`sort=字段,方向`（字段：`id/createdAt/updatedAt/dueDate/priority/status/title`，默认 `createdAt,desc`） |
| POST | `/api/requirements` | 创建草稿：`{ projectId, title, description?, requirementType, priority, businessOwnerId?, dueDate?(YYYY-MM-DD), acceptanceCriteria?, attachmentIds?: number[] }`，须为项目成员；先调用附件上传接口取得 `attachmentIds` |
| GET | `/api/requirements/{id}` | 详情，含 `viewerActions`（当前用户可执行动作列表）与 `attachments`（需求新建附件） |
| PUT | `/api/requirements/{id}` | 编辑：`{ title, description?, requirementType, priority, businessOwnerId?, dueDate?, acceptanceCriteria? }` |
| POST | `/api/requirements/{id}/submit` | 草稿 → `SUBMITTED`（无 body） |
| POST | `/api/requirements/{id}/withdraw` | `SUBMITTED` → `DRAFT` |
| POST | `/api/requirements/{id}/triage` | `SUBMITTED` → `TRIAGE`（项目经理/项目管理员） |
| POST | `/api/requirements/{id}/accept-pool` | `TRIAGE` → `OPEN`（待领取池） |
| POST | `/api/requirements/{id}/reject` | `{ reason }`（必填）→ `REJECTED` |
| POST | `/api/requirements/{id}/hold` | `{ reason }`（必填）→ `ON_HOLD`，记录挂起前状态 |
| POST | `/api/requirements/{id}/resume` | 从 `ON_HOLD` 恢复到挂起前状态（无 body） |
| POST | `/api/requirements/{id}/claim` | 执行人原子领取 `OPEN` 需求 → `IN_PROGRESS`；并发下仅一人成功 |
| POST | `/api/requirements/{id}/assign` | `{ assigneeId }`，项目管理员/经理分派执行人 |
| POST | `/api/requirements/{id}/progress` | `{ hours: 0.25–24, note? }`，登记工时并记录动态 |
| POST | `/api/requirements/{id}/submit-acceptance` | `IN_PROGRESS` / `REWORK` → `IN_REVIEW` |
| POST | `/api/requirements/{id}/reopen` | `{ reason }` → 重新打开为进行中（从 `DONE`/`REJECTED`/`CANCELLED` 等） |
| POST | `/api/requirements/{id}/cancel` | `{ reason }` → `CANCELLED` |
| POST | `/api/requirements/{id}/transfer` | `{ assigneeId, reason }`，转派给其他在职项目成员 |
| GET | `/api/requirements/{id}/comments` | 评论列表 |
| POST | `/api/requirements/{id}/comments` | `{ body }` 发表评论 |
| GET | `/api/requirements/{id}/activities` | 需求动态时间线（状态变更、领取、分派、工时、转派等） |

所有命令接口返回更新后的 `RequirementDetailResponse`，并写入审计日志与 Outbox 事件。

## 评估、验收与反馈（evaluation）

| 方法 | 路径 | 请求 / 说明 |
| --- | --- | --- |
| GET | `/api/requirements/{requirementId}/evaluation` | 返回 `EvaluationBundleResponse`：`evaluation、checklist、totalWeight、doneWeight、completionPercent、acceptanceRecords、feedback、canEditEvaluation、canEditChecklist、canAccept、canSubmitFeedback` |
| PUT | `/api/requirements/{requirementId}/evaluation` | `{ businessValue: 1–5, urgency: 1–5, effortDays: ≥0.25 }` |
| PUT | `/api/requirements/{requirementId}/checklist` | `{ items: [{ title, weight: 1–100, done, sortOrder? }] }`，整体替换并重算权重完成度 |
| POST | `/api/requirements/{requirementId}/acceptance` | `{ conclusion: PASS\|REWORK, qualityScore: 1–5, comment?, attachmentIds?: number[] }`；`REWORK` 时 `comment` 必填，需求退回 `REWORK` 且验收轮次 +1；`PASS`（测试通过）支持关联验收附件，附件随验收记录返回 `acceptanceRecords[].attachments` |
| POST | `/api/requirements/{requirementId}/feedback` | `{ satisfactionScore: 1–5, timelinessScore: 1–5, comment? }`，仅提出人在需求完成后可提交 |

## 附件（attachment）

| 方法 | 路径 | 权限 | 请求 / 说明 |
| --- | --- | --- | --- |
| POST | `/api/attachments?scope=PROJECT\|REQUIREMENT\|ACCEPTANCE` | 登录 | `multipart/form-data`，字段 `file`；支持图片（PNG/JPG/JPEG/GIF/WEBP/BMP）和文档（PDF/DOC/DOCX/XLS/XLSX/PPT/PPTX/TXT/MD/CSV/RTF），单个不超过 20MB。返回附件元数据 `{ id, originalName, contentType, sizeBytes, kind, scope, requirementId, acceptanceRecordId, uploadedBy, createdAt }` |
| GET | `/api/attachments/{id}/content` | 上传人（暂存附件）；绑定后为项目可读成员 | 下载/预览附件原始内容，响应 `Content-Disposition: inline` 并带 UTF-8 文件名 |

- 新建需求：先以 `scope=REQUIREMENT` 上传附件，再在 `POST /api/requirements` 传 `attachmentIds`（最多 10 个，只能绑定本人上传且未绑定的附件）。
- 测试通过/验收：以 `scope=ACCEPTANCE` 上传后，在 `POST /api/requirements/{id}/acceptance` 传 `attachmentIds`，附件绑定到本轮验收记录。
- **TODO（分布式文件存储）**：当前通过 `FileStorage` 端口由 `LocalFileStorage` 写入本机 `app.storage.local-root`（开发默认 `./data/uploads`）作为临时演示实现；后续接入 S3 / MinIO / OSS 等分布式对象存储，新增 `FileStorage` 实现并切换配置，业务层与接口无需变动。

## 员工工作流拓扑（topology）

| 方法 | 路径 | 权限 | 请求 / 说明 |
| --- | --- | --- | --- |
| GET | `/api/topology` | 本人，平台管理员、组织管理员可指定其他员工 | 可选 `employeeId`（默认本人）、`requirementId`。返回 `generatedAt`、`employee`、`tasks`、`hrEvents` |
| POST | `/api/topology/requirements/{id}/code-changes` | 项目执行人、项目经理、项目管理员 | `{commitSha, branchName, title, status, summary?, occurredAt?, files: [{path, insertedLines, deletedLines}], patch?}`，返回变更 ID |
| GET | `/api/topology/requirements/{id}/code-changes/{changeId}/patch` | 项目内的任务参与者、平台管理员、组织管理员 | 按需读取对应任务与提交的代码差异，`data` 为原始文本。无对应记录时返回 404 |
| POST | `/api/topology/requirements/{id}/releases` | 项目经理、项目管理员 | `{releaseTag, environment, codeChangeId?, notes?, releasedAt?}`，返回发布 ID |

- 工作流只包含调用人可见项目内该员工本人名下的需求：本人是发起人、业务负责人、当前执行人或曾执行人（分派/转派接收人）、验收人、代码作者。只做过分诊、接受到待领取池、分派他人、评论等流程操作的需求不计入。指定需求时仍应用相同范围。HR 数据来自员工目录操作摘要与 `hr_workflow_events`。
- `tasks[].participants` 按员工去重并列出兼任角色，`stages` 按时间排列。通过 `key` 与 `recordId` 可定位具体的验收、提交或发布，`releases[].codeChangeId` 对应同任务的 `codeChanges[].id`。任务重开保留历史记录，本轮待发布对应 `RELEASE/pending`。
- 提交哈希为 7 至 64 位十六进制，同一需求按大小写无关去重。提交状态为 `IN_PROGRESS`、`REVIEW`、`READY` 或 `MERGED`。每次提交提供 1 至 500 个唯一路径和非负增删行数。`patch` 是可选的统一差异文本，最多 262144 个字符。拓扑列表只返回 `hasPatch` 标志。
- 发布限已验收完成的需求，同一任务、环境及版本唯一。发布时间须晚于或等于本轮完成时间和关联提交时间。两类时间均使用 ISO 8601 带时区时间，省略时使用服务端当前时间。登记人分别作为代码作者、发布人，同事务记录需求审计。

## 通知（notification）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/notifications` | 查询参数：`unreadOnly`、`page`、`size`；仅返回当前用户通知 |
| GET | `/api/notifications/unread-count` | 返回 `{ count }` |
| POST | `/api/notifications/{id}/read` | 标记单条已读 |
| POST | `/api/notifications/read-all` | 全部标为已读 |

## 审计与 Outbox（audit / notification）

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/audit-logs` | PLATFORM_ADMIN / ORG_ADMIN | 查询参数：`resourceType`、`resourceId`、`projectId`、`actorId`、`action`、`page`、`size`；返回含 `summary、beforeData、afterData、reason、occurredAt` |
| GET | `/api/admin/outbox` | PLATFORM_ADMIN | 查询参数：`status`、`page`、`size` |
| POST | `/api/admin/outbox/{id}/retry` | PLATFORM_ADMIN | 重置为 `PENDING` 并清空尝试次数；`PENDING` 状态返回 409 |

## 报表（report）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/reports/overview?days=14` | 总览数据：`projectCount、total、open、done、completedInPeriod、overdue、completionRate、byStatus、byPriority、throughput[]、projects[]、workload[]`；按当前用户可见项目范围统计 |

## 其他

| 路径 | 说明 |
| --- | --- |
| `GET /actuator/health` | 健康检查 |
| `GET /actuator/info` | 应用信息 |
