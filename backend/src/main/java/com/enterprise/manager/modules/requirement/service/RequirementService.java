package com.enterprise.manager.modules.requirement.service;

import com.enterprise.manager.common.api.PageResult;
import com.enterprise.manager.common.exception.BadRequestException;
import com.enterprise.manager.common.exception.ConflictException;
import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.attachment.api.AttachmentApi;
import com.enterprise.manager.modules.attachment.api.AttachmentResponse;
import com.enterprise.manager.modules.audit.api.AuditEntry;
import com.enterprise.manager.modules.audit.api.AuditRecorder;
import com.enterprise.manager.modules.identity.api.EmployeeRef;
import com.enterprise.manager.modules.identity.api.IdentityQueryApi;
import com.enterprise.manager.modules.notification.api.events.RequirementLifecycleEvent;
import com.enterprise.manager.modules.notification.api.events.RequirementLifecycleType;
import com.enterprise.manager.modules.project.api.ProjectAccessApi;
import com.enterprise.manager.modules.project.api.ProjectRef;
import com.enterprise.manager.modules.project.enums.ProjectRole;
import com.enterprise.manager.modules.project.enums.ProjectStatus;
import com.enterprise.manager.modules.requirement.api.RequirementCommandApi;
import com.enterprise.manager.modules.requirement.dto.AssignRequirementRequest;
import com.enterprise.manager.modules.requirement.dto.CreateCommentRequest;
import com.enterprise.manager.modules.requirement.dto.CreateRequirementRequest;
import com.enterprise.manager.modules.requirement.dto.LogProgressRequest;
import com.enterprise.manager.modules.requirement.dto.ReasonRequest;
import com.enterprise.manager.modules.requirement.dto.RequirementAction;
import com.enterprise.manager.modules.requirement.dto.RequirementActivityResponse;
import com.enterprise.manager.modules.requirement.dto.RequirementClaimRequest;
import com.enterprise.manager.modules.requirement.dto.RequirementCommentResponse;
import com.enterprise.manager.modules.requirement.dto.RequirementDetailResponse;
import com.enterprise.manager.modules.requirement.dto.RequirementManualCloseRequest;
import com.enterprise.manager.modules.requirement.dto.RequirementSubmitAcceptanceRequest;
import com.enterprise.manager.modules.requirement.dto.RequirementSummaryResponse;
import com.enterprise.manager.modules.requirement.dto.TransferRequirementRequest;
import com.enterprise.manager.modules.requirement.dto.UpdateRequirementRequest;
import com.enterprise.manager.modules.requirement.entity.Requirement;
import com.enterprise.manager.modules.requirement.entity.RequirementActivity;
import com.enterprise.manager.modules.requirement.entity.RequirementComment;
import com.enterprise.manager.modules.requirement.enums.ActivityType;
import com.enterprise.manager.modules.requirement.enums.RequirementPriority;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.modules.requirement.integration.AiCompletionClient;
import com.enterprise.manager.modules.requirement.integration.CodeRepositoryClient;
import com.enterprise.manager.modules.requirement.repository.RequirementActivityRepository;
import com.enterprise.manager.modules.requirement.repository.RequirementCommentRepository;
import com.enterprise.manager.modules.requirement.repository.RequirementRepository;
import com.enterprise.manager.security.CurrentUser;
import jakarta.persistence.criteria.Predicate;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataAccessException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** 需求服务：查询、编辑、完整工作流命令、评论与活动时间线。 */
@Service
public class RequirementService implements RequirementCommandApi {

    private static final Set<String> SORTABLE_FIELDS = Set.of(
            "id", "createdAt", "updatedAt", "dueDate", "priority", "status", "title");
    private static final int MAX_AMOUNT_SCALE = 2;
    private static final BigDecimal MAX_SPENT_HOURS = new BigDecimal("999999.99");
    private static final int AI_COMPLETE_THRESHOLD = 80;

    private final RequirementRepository requirementRepository;
    private final RequirementCommentRepository commentRepository;
    private final RequirementActivityRepository activityRepository;
    private final ProjectAccessApi projectAccessApi;
    private final IdentityQueryApi identityQueryApi;
    private final AuditRecorder auditRecorder;
    private final ApplicationEventPublisher eventPublisher;
    private final AttachmentApi attachmentApi;
    private final CodeRepositoryClient codeRepositoryClient;
    private final AiCompletionClient aiCompletionClient;

    public RequirementService(RequirementRepository requirementRepository,
                              RequirementCommentRepository commentRepository,
                              RequirementActivityRepository activityRepository,
                              ProjectAccessApi projectAccessApi,
                              IdentityQueryApi identityQueryApi,
                              AuditRecorder auditRecorder,
                              ApplicationEventPublisher eventPublisher,
                              AttachmentApi attachmentApi,
                              CodeRepositoryClient codeRepositoryClient,
                              AiCompletionClient aiCompletionClient) {
        this.requirementRepository = requirementRepository;
        this.commentRepository = commentRepository;
        this.activityRepository = activityRepository;
        this.projectAccessApi = projectAccessApi;
        this.identityQueryApi = identityQueryApi;
        this.auditRecorder = auditRecorder;
        this.eventPublisher = eventPublisher;
        this.attachmentApi = attachmentApi;
        this.codeRepositoryClient = codeRepositoryClient;
        this.aiCompletionClient = aiCompletionClient;
    }

    // ------------------------------------------------------------------ 查询

    @Transactional(readOnly = true)
    public PageResult<RequirementSummaryResponse> search(CurrentUser actor, Long projectId,
                                                         List<RequirementStatus> statuses,
                                                         RequirementPriority priority, Long assigneeId,
                                                         Long requesterId, String keyword, Boolean overdue,
                                                         Boolean unassigned, int page, int size, String sort) {
        return search(actor, null, projectId, statuses, priority, assigneeId, requesterId, keyword, overdue,
                unassigned, page, size, sort);
    }

    @Transactional(readOnly = true)
    public PageResult<RequirementSummaryResponse> search(CurrentUser actor, String viewUserNo, Long projectId,
                                                         List<RequirementStatus> statuses,
                                                         RequirementPriority priority, Long assigneeId,
                                                         Long requesterId, String keyword, Boolean overdue,
                                                         Boolean unassigned, int page, int size, String sort) {
        CurrentUser scopeActor = resolveViewActor(actor, viewUserNo);
        Set<Long> visibleProjectIds = projectAccessApi.findVisibleProjectIds(scopeActor.employeeId(),
                scopeActor.platformRoles());
        if (!scopeActor.employeeId().equals(actor.employeeId())) {
            // 查看他人信息时只能查看双方共同项目组（共同可见项目）下的需求
            Set<Long> loginVisibleIds = projectAccessApi.findVisibleProjectIds(actor.employeeId(),
                    actor.platformRoles());
            visibleProjectIds.retainAll(loginVisibleIds);
        }
        if (projectId != null && !visibleProjectIds.contains(projectId)) {
            throw new ForbiddenException("无权查看该项目下的需求");
        }
        if (visibleProjectIds.isEmpty()) {
            return PageResult.empty(Math.max(page, 0), Math.min(Math.max(size, 1), 100));
        }
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        Pageable pageable = PageRequest.of(safePage, safeSize, parseSort(sort));
        LocalDate today = LocalDate.now();
        String kw = keyword == null || keyword.isBlank() ? null : keyword.trim().toLowerCase(Locale.ROOT);

        Specification<Requirement> spec = (root, query, cb) -> cb.conjunction();
        if (projectId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("projectId"), projectId));
        } else {
            Set<Long> ids = visibleProjectIds;
            spec = spec.and((root, query, cb) -> root.get("projectId").in(ids));
        }
        if (statuses != null && !statuses.isEmpty()) {
            List<RequirementStatus> statusList = List.copyOf(statuses);
            spec = spec.and((root, query, cb) -> root.get("status").in(statusList));
        }
        if (priority != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("priority"), priority));
        }
        if (assigneeId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("assigneeId"), assigneeId));
        }
        if (requesterId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("requesterId"), requesterId));
        }
        if (kw != null) {
            String pattern = "%" + kw + "%";
            spec = spec.and((root, query, cb) -> {
                List<Predicate> any = new ArrayList<>();
                any.add(cb.like(cb.lower(root.get("title")), pattern));
                any.add(cb.like(cb.lower(root.get("description")), pattern));
                any.add(cb.like(cb.lower(root.get("acceptanceCriteria")), pattern));
                return cb.or(any.toArray(new Predicate[0]));
            });
        }
        if (Boolean.TRUE.equals(overdue)) {
            List<RequirementStatus> terminal = List.of(RequirementStatus.DONE, RequirementStatus.REJECTED,
                    RequirementStatus.CANCELLED);
            spec = spec.and((root, query, cb) -> cb.and(
                    cb.isNotNull(root.get("dueDate")),
                    cb.lessThan(root.get("dueDate"), today),
                    cb.not(root.get("status").in(terminal))));
        }
        if (Boolean.TRUE.equals(unassigned)) {
            spec = spec.and((root, query, cb) -> cb.isNull(root.get("assigneeId")));
        }

        Page<Requirement> result = requirementRepository.findAll(spec, pageable);
        Map<Long, ProjectRef> projects = projectAccessApi.findProjectsByIds(
                result.getContent().stream().map(Requirement::getProjectId).collect(java.util.stream.Collectors.toSet()));
        Map<Long, EmployeeRef> people = loadPeople(result.getContent());
        return PageResult.from(result, r -> toSummary(r, projects.get(r.getProjectId()), people));
    }

    @Transactional(readOnly = true)
    public RequirementDetailResponse get(Long id, CurrentUser actor) {
        return get(id, null, actor);
    }

    @Transactional(readOnly = true)
    public RequirementDetailResponse get(Long id, String viewUserNo, CurrentUser actor) {
        Requirement requirement = requireRequirement(id);
        requireSharedReadable(requirement, actor, viewUserNo);
        return toDetail(requirement, actor);
    }

    private void requireSharedReadable(Requirement requirement, CurrentUser actor, String viewUserNo) {
        CurrentUser scopeActor = resolveViewActor(actor, viewUserNo);
        requireReadable(requirement, scopeActor);
        if (!scopeActor.employeeId().equals(actor.employeeId())) {
            requireReadable(requirement, actor);
        }
    }

    @Transactional(readOnly = true)
    public List<RequirementCommentResponse> listComments(Long id, CurrentUser actor) {
        return listComments(id, null, actor);
    }

    @Transactional(readOnly = true)
    public List<RequirementCommentResponse> listComments(Long id, String viewUserNo, CurrentUser actor) {
        Requirement requirement = requireRequirement(id);
        requireSharedReadable(requirement, actor, viewUserNo);
        List<RequirementComment> comments = commentRepository.findByRequirementIdOrderByIdAsc(id);
        Set<Long> authorIds = new HashSet<>();
        comments.forEach(c -> authorIds.add(c.getAuthorId()));
        Map<Long, EmployeeRef> people = identityQueryApi.findAllById(authorIds);
        return comments.stream()
                .map(c -> new RequirementCommentResponse(c.getId(), c.getRequirementId(), c.getAuthorId(),
                        nameOf(people, c.getAuthorId()), c.getBody(), c.getCreatedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<RequirementActivityResponse> listActivities(Long id, CurrentUser actor) {
        return listActivities(id, null, actor);
    }

    @Transactional(readOnly = true)
    public List<RequirementActivityResponse> listActivities(Long id, String viewUserNo, CurrentUser actor) {
        Requirement requirement = requireRequirement(id);
        requireSharedReadable(requirement, actor, viewUserNo);
        List<RequirementActivity> activities = activityRepository.findByRequirementIdOrderByIdDesc(id);
        Set<Long> actorIds = new HashSet<>();
        activities.forEach(a -> actorIds.add(a.getActorId()));
        Map<Long, EmployeeRef> people = identityQueryApi.findAllById(actorIds);
        return activities.stream()
                .map(a -> new RequirementActivityResponse(a.getId(), a.getRequirementId(), a.getActorId(),
                        nameOf(people, a.getActorId()), a.getActivityType(), a.getFromStatus(), a.getToStatus(),
                        a.getDetail(), a.getCreatedAt()))
                .toList();
    }

    /** 右上角查看/筛选身份仅影响只读可见范围，写操作始终以登录账号 actor 为准。 */
    private CurrentUser resolveViewActor(CurrentUser actor, String viewUserNo) {
        if (viewUserNo == null || viewUserNo.isBlank()) {
            return actor;
        }
        String normalized = viewUserNo.trim().toUpperCase(Locale.ROOT);
        if (normalized.equals(actor.employeeNo())) {
            return actor;
        }
        return identityQueryApi.findByEmployeeNo(normalized)
                .filter(EmployeeRef::active)
                .map(ref -> new CurrentUser(ref.id(), ref.employeeNo(), ref.name(), ref.platformRoles()))
                .orElse(actor);
    }

    // ------------------------------------------------------------------ 创建与编辑

    @Transactional
    public RequirementDetailResponse create(CreateRequirementRequest request, CurrentUser actor) {
        ProjectRef project = projectAccessApi.requireProject(request.projectId());
        requireMembership(project.id(), actor);
        if (project.status() != ProjectStatus.ACTIVE) {
            throw new ConflictException("项目已归档，无法新增需求");
        }
        if (request.businessOwnerId() != null) {
            requireAssignableMember(project.id(), request.businessOwnerId());
        }
        Requirement requirement = new Requirement(project.id(), request.title().trim(), request.requirementType(),
                request.priority(), actor.employeeId(), actor.employeeId());
        requirement.setDescription(trimToNull(request.description()));
        requirement.setBusinessOwnerId(request.businessOwnerId());
        requirement.setDueDate(request.dueDate());
        requirement.setAcceptanceCriteria(trimToNull(request.acceptanceCriteria()));
        if (request.parentRequirementId() != null) {
            Requirement parent = requireRequirement(request.parentRequirementId());
            if (!parent.getProjectId().equals(project.id())) {
                throw new BadRequestException("上级任务必须属于同一项目");
            }
            requirement.setParentId(parent.getId());
        }
        requirement = requirementRepository.save(requirement);
        int attachmentCount = request.attachmentIds() == null ? 0 : new LinkedHashSet<>(request.attachmentIds()).size();
        attachmentApi.bindToRequirement(request.attachmentIds(), requirement.getId(), project.id(), actor.employeeId());

        activityRepository.save(new RequirementActivity(requirement.getId(), actor.employeeId(),
                ActivityType.CREATED, null, RequirementStatus.DRAFT,
                "创建需求草稿" + (attachmentCount > 0 ? "（含 " + attachmentCount + " 个附件）" : "")));
        audit(actor, "REQUIREMENT_CREATED", requirement, "创建需求「" + abbreviate(requirement.getTitle(), 80) + "」"
                + (attachmentCount > 0 ? "（含 " + attachmentCount + " 个附件）" : ""),
                null, snapshot(requirement), null);
        return toDetail(requirement, actor);
    }

    @Transactional
    public RequirementDetailResponse update(Long id, UpdateRequirementRequest request, CurrentUser actor) {
        Requirement requirement = requireRequirement(id);
        ProjectRole role = requireMembership(requirement, actor);
        if (!WorkflowPolicy.PRE_WORK_STATUSES.contains(requirement.getStatus())) {
            throw new ConflictException("当前状态不允许编辑需求内容（仅草稿、已提交、待分诊、待领取阶段可编辑）");
        }
        if (!(WorkflowPolicy.isLead(role) || WorkflowPolicy.isParticipant(requirement, actor.employeeId()))) {
            throw new ForbiddenException("仅需求提出人、业务负责人、项目管理员或项目经理可编辑需求");
        }
        if (request.businessOwnerId() != null) {
            requireAssignableMember(requirement.getProjectId(), request.businessOwnerId());
        }
        String before = snapshot(requirement);
        requirement.setTitle(request.title().trim());
        requirement.setDescription(trimToNull(request.description()));
        requirement.setRequirementType(request.requirementType());
        requirement.setPriority(request.priority());
        requirement.setBusinessOwnerId(request.businessOwnerId());
        requirement.setDueDate(request.dueDate());
        requirement.setAcceptanceCriteria(trimToNull(request.acceptanceCriteria()));
        if (request.parentRequirementId() != null) {
            if (request.parentRequirementId().equals(id)) {
                throw new BadRequestException("需求不能作为自己的上级任务");
            }
            Requirement parent = requireRequirement(request.parentRequirementId());
            if (!parent.getProjectId().equals(requirement.getProjectId())) {
                throw new BadRequestException("上级任务必须属于同一项目");
            }
            Requirement cursor = parent;
            int guard = 0;
            while (cursor != null && cursor.getParentId() != null && guard++ < 100) {
                if (cursor.getParentId().equals(id)) {
                    throw new BadRequestException("不能将下级任务设置为上级任务");
                }
                cursor = requireRequirement(cursor.getParentId());
            }
            requirement.setParentId(parent.getId());
        }
        activityRepository.save(new RequirementActivity(id, actor.employeeId(), ActivityType.UPDATED,
                requirement.getStatus(), requirement.getStatus(), "更新需求内容"));
        audit(actor, "REQUIREMENT_UPDATED", requirement, "更新需求「" + abbreviate(requirement.getTitle(), 80) + "」",
                before, snapshot(requirement), null);
        return toDetail(requirement, actor);
    }

    @Transactional
    public RequirementCommentResponse addComment(Long id, CreateCommentRequest request, CurrentUser actor) {
        Requirement requirement = requireRequirement(id);
        requireMembership(requirement, actor);
        String body = request.body().trim();
        RequirementComment comment = commentRepository.save(new RequirementComment(id, actor.employeeId(), body));
        activityRepository.save(new RequirementActivity(id, actor.employeeId(), ActivityType.COMMENTED,
                requirement.getStatus(), requirement.getStatus(), "评论：" + abbreviate(body, 200)));
        return new RequirementCommentResponse(comment.getId(), comment.getRequirementId(), comment.getAuthorId(),
                actor.name(), comment.getBody(), comment.getCreatedAt());
    }

    // ------------------------------------------------------------------ 工作流命令

    @Transactional
    public RequirementDetailResponse submit(Long id, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        ProjectRole role = requireMembership(req, actor);
        requireStatus(req, RequirementStatus.DRAFT, "仅草稿状态的需求可提交");
        if (!(WorkflowPolicy.isLead(role) || WorkflowPolicy.isParticipant(req, actor.employeeId()))) {
            throw new ForbiddenException("仅需求提出人、业务负责人、项目管理员或项目经理可提交需求");
        }
        RequirementStatus from = req.getStatus();
        Instant now = Instant.now();
        req.setSubmittedAt(now);
        transition(req, RequirementStatus.SUBMITTED, actor, ActivityType.STATUS_CHANGED, "提交需求", "提交需求",
                from, "提交需求「" + abbreviate(req.getTitle(), 80) + "」", null);
        publish(RequirementLifecycleType.SUBMITTED, req, actor,
                union(leadIds(req.getProjectId()), singleton(req.getBusinessOwnerId())), "已提交，等待分诊");
        return toDetail(req, actor);
    }

    @Transactional
    public RequirementDetailResponse withdraw(Long id, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        ProjectRole role = requireMembership(req, actor);
        RequirementStatus st = req.getStatus();
        if (!(st == RequirementStatus.SUBMITTED || st == RequirementStatus.TRIAGE || st == RequirementStatus.OPEN)
                || req.getAssigneeId() != null) {
            throw new ConflictException("仅未分派且处于已提交、待分诊或待领取状态的需求可撤回为草稿");
        }
        Long me = actor.employeeId();
        boolean requesterOrOwner = me.equals(req.getRequesterId()) || me.equals(req.getBusinessOwnerId());
        if (!(requesterOrOwner || WorkflowPolicy.isLead(role))) {
            throw new ForbiddenException("仅需求提出人、业务负责人、项目管理员或项目经理可撤回需求");
        }
        RequirementStatus from = req.getStatus();
        req.setSubmittedAt(null);
        transition(req, RequirementStatus.DRAFT, actor, ActivityType.WITHDRAWN, "撤回为草稿", "撤回需求",
                from, "撤回需求「" + abbreviate(req.getTitle(), 80) + "」为草稿", null);
        publish(RequirementLifecycleType.WITHDRAWN, req, actor, leadIds(req.getProjectId()), "已撤回为草稿");
        return toDetail(req, actor);
    }

    @Transactional
    public RequirementDetailResponse startTriage(Long id, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        requireLead(requireMembership(req, actor), "仅项目管理员或项目经理可分诊需求");
        requireStatus(req, RequirementStatus.SUBMITTED, "仅已提交的需求可开始分诊");
        RequirementStatus from = req.getStatus();
        transition(req, RequirementStatus.TRIAGE, actor, ActivityType.STATUS_CHANGED, "开始分诊", "开始分诊",
                from, "开始分诊需求「" + abbreviate(req.getTitle(), 80) + "」", null);
        publish(RequirementLifecycleType.TRIAGE_STARTED, req, actor,
                union(requesterAndOwner(req), leadIds(req.getProjectId())), "已进入待分诊");
        return toDetail(req, actor);
    }

    @Transactional
    public RequirementDetailResponse acceptPool(Long id, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        requireLead(requireMembership(req, actor), "仅项目管理员或项目经理可接受需求进入待领取");
        requireStatus(req, RequirementStatus.TRIAGE, "仅待分诊状态的需求可接受进入待领取/待分配");
        RequirementStatus from = req.getStatus();
        transition(req, RequirementStatus.OPEN, actor, ActivityType.STATUS_CHANGED, "接受进入待领取/待分配", "接受需求",
                from, "接受需求「" + abbreviate(req.getTitle(), 80) + "」进入待领取/待分配", null);
        Set<Long> recipients = union(requesterAndOwner(req), leadIds(req.getProjectId()),
                new LinkedHashSet<>(projectAccessApi.findActiveMemberIds(req.getProjectId(), ProjectRole.EXECUTOR)));
        publish(RequirementLifecycleType.ACCEPTED_FOR_POOL, req, actor, recipients, "已进入待领取/待分配，执行人可领取");
        return toDetail(req, actor);
    }

    @Transactional
    public RequirementDetailResponse reject(Long id, ReasonRequest request, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        requireLead(requireMembership(req, actor), "仅项目管理员或项目经理可拒绝需求");
        RequirementStatus st = req.getStatus();
        if (!(st == RequirementStatus.SUBMITTED || st == RequirementStatus.TRIAGE || st == RequirementStatus.OPEN)
                || req.getAssigneeId() != null) {
            throw new ConflictException("仅未分派且处于已提交、待分诊或待领取状态的需求可拒绝");
        }
        String reason = requiredReason(request, "拒绝需求");
        transition(req, RequirementStatus.REJECTED, actor, ActivityType.STATUS_CHANGED, "拒绝：" + reason, "拒绝需求",
                st, "拒绝需求「" + abbreviate(req.getTitle(), 80) + "」：" + reason, reason);
        publish(RequirementLifecycleType.REJECTED, req, actor,
                union(requesterAndOwner(req), leadIds(req.getProjectId())), "已拒绝：" + reason);
        return toDetail(req, actor);
    }

    @Transactional
    public RequirementDetailResponse hold(Long id, ReasonRequest request, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        ProjectRole role = requireMembership(req, actor);
        requireStatus(req, RequirementStatus.IN_PROGRESS, "仅进行中的需求可挂起");
        if (!(WorkflowPolicy.isAssignee(req, actor.employeeId()) || WorkflowPolicy.isLead(role))) {
            throw new ForbiddenException("仅当前执行人、项目管理员或项目经理可挂起需求");
        }
        String reason = requiredReason(request, "挂起需求");
        RequirementStatus from = req.getStatus();
        req.setHoldPreviousStatus(from);
        transition(req, RequirementStatus.ON_HOLD, actor, ActivityType.STATUS_CHANGED, "挂起：" + reason, "挂起需求",
                from, "挂起需求「" + abbreviate(req.getTitle(), 80) + "」：" + reason, reason);
        publish(RequirementLifecycleType.HELD, req, actor,
                union(requesterAndOwner(req), singleton(req.getAssigneeId()), leadIds(req.getProjectId())),
                "已挂起：" + reason);
        return toDetail(req, actor);
    }

    @Transactional
    public RequirementDetailResponse resume(Long id, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        ProjectRole role = requireMembership(req, actor);
        requireStatus(req, RequirementStatus.ON_HOLD, "仅已挂起的需求可恢复");
        if (!(WorkflowPolicy.isAssignee(req, actor.employeeId()) || WorkflowPolicy.isLead(role))) {
            throw new ForbiddenException("仅当前执行人、项目管理员或项目经理可恢复已挂起的需求");
        }
        RequirementStatus from = req.getStatus();
        RequirementStatus target = req.getHoldPreviousStatus() == null
                ? RequirementStatus.IN_PROGRESS : req.getHoldPreviousStatus();
        req.setHoldPreviousStatus(null);
        transition(req, target, actor, ActivityType.STATUS_CHANGED, "恢复工作", "恢复需求",
                from, "恢复已挂起需求「" + abbreviate(req.getTitle(), 80) + "」", null);
        publish(RequirementLifecycleType.RESUMED, req, actor,
                union(requesterAndOwner(req), singleton(req.getAssigneeId()), leadIds(req.getProjectId())),
                "已恢复工作");
        return toDetail(req, actor);
    }

    /** 原子领取：只有待领取且无负责人时才能成功，多人并发时仅一人成功。 */
    @Transactional
    public RequirementDetailResponse claim(Long id, RequirementClaimRequest request, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        ProjectRole role = requireMembership(req, actor);
        if (role != ProjectRole.EXECUTOR) {
            throw new ForbiddenException("仅项目执行人可领取待领取需求");
        }
        if (req.getStatus() != RequirementStatus.OPEN || req.getAssigneeId() != null) {
            throw new ConflictException("需求已被领取或当前状态不可领取");
        }
        Instant now = Instant.now();
        int updated;
        try {
            updated = requirementRepository.claimAtomic(id, actor.employeeId(), RequirementStatus.OPEN,
                    RequirementStatus.IN_PROGRESS, now);
        } catch (DataAccessException ex) {
            throw new ConflictException("需求已被他人领取，请刷新后重试");
        }
        if (updated == 0) {
            throw new ConflictException("需求已被他人领取，请刷新后重试");
        }
        Requirement claimed = requireRequirement(id);
        boolean autoClose = request != null && request.autoCloseOnAiComplete();
        claimed.setAutoCloseOnAiComplete(autoClose);
        requirementRepository.save(claimed);
        activityRepository.save(new RequirementActivity(id, actor.employeeId(), ActivityType.CLAIMED,
                RequirementStatus.OPEN, RequirementStatus.IN_PROGRESS,
                "原子领取成功，状态：待领取 → 进行中" + (autoClose ? "；已勾选 AI 评估完成后自动关闭" : "")));
        audit(actor, "REQUIREMENT_CLAIMED", claimed, "原子领取需求「" + abbreviate(claimed.getTitle(), 80) + "」",
                "status=OPEN, assigneeId=null",
                "status=IN_PROGRESS, assigneeId=" + actor.employeeId() + ", autoCloseOnAiComplete=" + autoClose,
                null);
        publish(RequirementLifecycleType.CLAIMED, claimed, actor,
                union(requesterAndOwner(claimed), leadIds(claimed.getProjectId())),
                "已由 " + actor.name() + " 领取" + (autoClose ? "，AI 评估完成后将通知确认自动关闭" : ""));
        return toDetail(claimed, actor);
    }

    @Transactional
    public RequirementDetailResponse assign(Long id, AssignRequirementRequest request, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        requireLead(requireMembership(req, actor), "仅项目管理员或项目经理可分派需求");
        if (req.getStatus() != RequirementStatus.OPEN || req.getAssigneeId() != null) {
            throw new ConflictException("仅待领取/待分配状态的需求可分派");
        }
        EmployeeRef target = requireAssignableMember(req.getProjectId(), request.assigneeId());
        Instant now = Instant.now();
        req.setAssigneeId(target.id());
        if (req.getStartedAt() == null) {
            req.setStartedAt(now);
        }
        req.setHoldPreviousStatus(null);
        String before = "status=OPEN, assigneeId=null";
        RequirementStatus from = RequirementStatus.OPEN;
        req.setStatus(RequirementStatus.IN_PROGRESS);
        RequirementActivity assignment = new RequirementActivity(id, actor.employeeId(), ActivityType.ASSIGNED,
                from, RequirementStatus.IN_PROGRESS, "分派给 " + target.name() + "（" + target.employeeNo() + "）");
        assignment.setAssignedToId(target.id());
        activityRepository.save(assignment);
        audit(actor, "REQUIREMENT_ASSIGNED", req, "分派需求「" + abbreviate(req.getTitle(), 80) + "」给 " + target.name(),
                before, "status=IN_PROGRESS, assigneeId=" + target.id() + ", assigneeName=" + target.name(), null);
        publish(RequirementLifecycleType.ASSIGNED, req, actor,
                union(singleton(target.id()), requesterAndOwner(req), leadIds(req.getProjectId())),
                "已分派给 " + target.name());
        return toDetail(req, actor);
    }

    @Transactional
    public RequirementDetailResponse logProgress(Long id, LogProgressRequest request, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        requireMembership(req, actor);
        if (!WorkflowPolicy.isAssignee(req, actor.employeeId())) {
            throw new ForbiddenException("仅当前执行人可登记工时与进度");
        }
        RequirementStatus st = req.getStatus();
        if (st != RequirementStatus.IN_PROGRESS && st != RequirementStatus.REWORK) {
            throw new ConflictException("仅进行中或返工状态的需求可登记工时");
        }
        BigDecimal hours = request.hours().setScale(MAX_AMOUNT_SCALE, java.math.RoundingMode.HALF_UP);
        BigDecimal beforeHours = req.getSpentHours();
        BigDecimal afterHours = beforeHours.add(hours);
        if (afterHours.compareTo(MAX_SPENT_HOURS) > 0) {
            throw new BadRequestException("累计工时超出上限");
        }
        req.setSpentHours(afterHours);
        String note = trimToNull(request.note());
        String detail = "登记工时 " + hours.toPlainString() + " 小时" + (note == null ? "" : "：" + note);
        activityRepository.save(new RequirementActivity(id, actor.employeeId(), ActivityType.PROGRESS_UPDATED,
                st, st, detail));
        audit(actor, "REQUIREMENT_PROGRESS_LOGGED", req, "登记工时 " + hours.toPlainString() + " 小时「"
                        + abbreviate(req.getTitle(), 80) + "」",
                "spentHours=" + beforeHours.toPlainString(), "spentHours=" + afterHours.toPlainString(), note);
        return toDetail(req, actor);
    }

    @Transactional
    public RequirementDetailResponse submitAcceptance(Long id, RequirementSubmitAcceptanceRequest request,
                                                      CurrentUser actor) {
        Requirement req = requireRequirement(id);
        requireMembership(req, actor);
        RequirementStatus st = req.getStatus();
        if (st != RequirementStatus.IN_PROGRESS && st != RequirementStatus.REWORK) {
            throw new ConflictException("仅进行中或返工状态的需求可提交验收");
        }
        if (!WorkflowPolicy.isAssignee(req, actor.employeeId())) {
            throw new ForbiddenException("仅当前执行人可提交验收");
        }
        Instant now = Instant.now();
        String materialNote = request == null ? null : trimToNull(request.note());
        if (request != null) {
            attachmentApi.bindToRequirementDelivery(request.attachmentIds(), id, req.getProjectId(), actor.employeeId());
        }
        req.setMaterialNote(materialNote);
        req.setMaterialsSubmittedAt(now);
        transition(req, RequirementStatus.IN_REVIEW, actor, ActivityType.STATUS_CHANGED, "提交验收", "提交验收",
                st, "提交验收需求「" + abbreviate(req.getTitle(), 80) + "」",
                materialNote == null ? null : abbreviate(materialNote, 200));
        Set<Long> recipients = union(
                new LinkedHashSet<>(projectAccessApi.findActiveMemberIds(req.getProjectId(),
                        ProjectRole.ACCEPTOR, ProjectRole.PROJECT_ADMIN, ProjectRole.PROJECT_MANAGER)),
                requesterAndOwner(req));
        publish(RequirementLifecycleType.SUBMITTED_FOR_ACCEPTANCE, req, actor, recipients,
                "已提交验收材料，等待验收人确认");
        evaluateAiCompletion(req, actor);
        return toDetail(req, actor);
    }

    /** 开发者确认 AI 评估结果并结单（仅勾选自动关闭且 AI 评估已达标后可见）。 */
    @Transactional
    public RequirementDetailResponse confirmAiComplete(Long id, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        requireMembership(req, actor);
        if (!WorkflowPolicy.isAssignee(req, actor.employeeId())) {
            throw new ForbiddenException("仅当前执行人可确认 AI 评估结果");
        }
        if (req.getStatus() != RequirementStatus.IN_REVIEW) {
            throw new ConflictException("仅待验收状态的需求可确认结单");
        }
        if (!req.isAiConfirmPending()) {
            throw new ConflictException("当前没有待确认的 AI 评估结果");
        }
        ensureChildrenCompleted(req);
        Instant now = Instant.now();
        req.setStatus(RequirementStatus.DONE);
        req.setCompletedAt(now);
        req.setAiConfirmPending(false);
        req.setAiConfirmedAt(now);
        req.setHoldPreviousStatus(null);
        activityRepository.save(new RequirementActivity(id, actor.employeeId(), ActivityType.STATUS_CHANGED,
                RequirementStatus.IN_REVIEW, RequirementStatus.DONE, "确认 AI 完成度评估结果并结单"));
        audit(actor, "REQUIREMENT_AI_CONFIRMED_DONE", req, "确认 AI 评估结果并完成需求「"
                + abbreviate(req.getTitle(), 80) + "」", "status=IN_REVIEW",
                "status=DONE, completedAt=" + now, null);
        publish(RequirementLifecycleType.ACCEPTED_DONE, req, actor,
                union(singleton(req.getAssigneeId()), requesterAndOwner(req), singleton(req.getBusinessOwnerId())),
                "开发者已确认 AI 评估结果，需求完成");
        return toDetail(req, actor);
    }

    /** 兼容旧调用：不勾选自动关闭。 */
    public RequirementDetailResponse claim(Long id, CurrentUser actor) {
        return claim(id, null, actor);
    }

    public RequirementDetailResponse submitAcceptance(Long id, CurrentUser actor) {
        return submitAcceptance(id, null, actor);
    }

    /** 开发者主动关闭需求：必须填写描述或上传附件，且主任务需全部子任务已完成。 */
    @Transactional
    public RequirementDetailResponse manualClose(Long id, RequirementManualCloseRequest request, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        requireMembership(req, actor);
        if (!WorkflowPolicy.isAssignee(req, actor.employeeId())) {
            throw new ForbiddenException("仅当前执行人可主动关闭需求");
        }
        RequirementStatus st = req.getStatus();
        if (st != RequirementStatus.IN_PROGRESS && st != RequirementStatus.REWORK && st != RequirementStatus.IN_REVIEW) {
            throw new ConflictException("仅进行中、返工或待验收状态的需求可主动关闭");
        }
        String note = request == null ? null : trimToNull(request.note());
        List<Long> attachmentIds = request == null || request.attachmentIds() == null
                ? List.of()
                : request.attachmentIds().stream().filter(java.util.Objects::nonNull).toList();
        if (note == null && attachmentIds.isEmpty()) {
            throw new BadRequestException("主动关闭需填写描述或上传附件");
        }
        ensureChildrenCompleted(req);
        if (!attachmentIds.isEmpty()) {
            attachmentApi.bindToRequirementDelivery(attachmentIds, id, req.getProjectId(), actor.employeeId());
        }
        Instant now = Instant.now();
        if (note != null) {
            req.setMaterialNote(note);
        }
        req.setMaterialsSubmittedAt(now);
        req.setStatus(RequirementStatus.DONE);
        req.setCompletedAt(now);
        req.setAiConfirmPending(false);
        req.setHoldPreviousStatus(null);
        String detail = "主动关闭需求" + (note == null ? "（上传附件）" : "：" + abbreviate(note, 200));
        activityRepository.save(new RequirementActivity(id, actor.employeeId(), ActivityType.STATUS_CHANGED,
                st, RequirementStatus.DONE, detail));
        audit(actor, "REQUIREMENT_MANUALLY_CLOSED", req, "主动关闭需求「" + abbreviate(req.getTitle(), 80) + "」",
                "status=" + st, "status=DONE, completedAt=" + now, note);
        publish(RequirementLifecycleType.ACCEPTED_DONE, req, actor,
                union(singleton(req.getAssigneeId()), requesterAndOwner(req), singleton(req.getBusinessOwnerId())),
                note == null ? "开发者已主动关闭需求并上传附件" : "开发者已主动关闭需求：" + note);
        return toDetail(req, actor);
    }

    private void evaluateAiCompletion(Requirement req, CurrentUser actor) {
        List<AttachmentResponse> materials = attachmentApi.listForRequirementDelivery(req.getId());
        CodeRepositoryClient.CodeRepositorySnapshot snapshot = codeRepositoryClient
                .fetchRequirementCode(req.getId(), req.getProjectId()).orElse(null);
        AiCompletionClient.AiCompletionCommand command = new AiCompletionClient.AiCompletionCommand(
                req.getId(), req.getProjectId(), req.getTitle(), req.getDescription(), req.getAcceptanceCriteria(),
                req.getMaterialNote(), materials.stream().map(AttachmentResponse::originalName).toList(), snapshot);
        AiCompletionClient.AiCompletionResult result = aiCompletionClient.evaluate(command);
        Instant now = Instant.now();
        req.setAiEvaluationStatus(result.status().name());
        req.setAiEvaluatedAt(now);
        req.setAiEvaluationSummary(result.summary());
        if (result.status() == AiCompletionClient.AiCompletionResult.Status.COMPLETED) {
            int percent = Math.max(0, Math.min(100, result.completionPercent()));
            req.setAiCompletionPercent(percent);
            activityRepository.save(new RequirementActivity(req.getId(), actor.employeeId(),
                    ActivityType.PROGRESS_UPDATED, req.getStatus(), req.getStatus(),
                    "AI 完成度评估：" + percent + "%" + (result.summary() == null ? "" : "，" + abbreviate(result.summary(), 200))));
            if (req.isAutoCloseOnAiComplete() && percent >= AI_COMPLETE_THRESHOLD) {
                req.setAiConfirmPending(true);
                publish(RequirementLifecycleType.AI_EVALUATED, req, actor, singleton(req.getAssigneeId()),
                        "AI 已根据交付材料评估完成度 " + percent + "%，请确认是否结单");
            }
        } else {
            req.setAiCompletionPercent(null);
            req.setAiConfirmPending(false);
        }
    }

    private void ensureChildrenCompleted(Requirement req) {
        List<Requirement> children = requirementRepository.findByParentIdOrderByIdAsc(req.getId());
        List<Requirement> pending = children.stream()
                .filter(child -> child.getStatus() != RequirementStatus.DONE)
                .toList();
        if (!pending.isEmpty()) {
            throw new ConflictException("主任务仍有 " + pending.size() + " 个下级任务未完成（共 "
                    + children.size() + " 个），全部子任务完成后才能结束主任务");
        }
    }

    @Transactional
    public RequirementDetailResponse reopen(Long id, ReasonRequest request, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        requireLead(requireMembership(req, actor), "仅项目管理员或项目经理可重新打开需求");
        RequirementStatus st = req.getStatus();
        if (st != RequirementStatus.REJECTED && st != RequirementStatus.DONE) {
            throw new ConflictException("仅已拒绝或已完成的需求可重新打开");
        }
        String reason = requiredReason(request, "重新打开需求");
        RequirementStatus target = st == RequirementStatus.REJECTED
                ? RequirementStatus.TRIAGE
                : (req.getAssigneeId() != null ? RequirementStatus.IN_PROGRESS : RequirementStatus.OPEN);
        // 已完成或已拒绝重新打开时，清空完成时间与挂起前状态
        req.setCompletedAt(null);
        req.setHoldPreviousStatus(null);
        transition(req, target, actor, ActivityType.REOPENED, "重新打开：" + reason, "重新打开需求",
                st, "重新打开需求「" + abbreviate(req.getTitle(), 80) + "」→ " + target, reason);
        Set<Long> recipients = union(singleton(req.getAssigneeId()), requesterAndOwner(req), leadIds(req.getProjectId()));
        publish(RequirementLifecycleType.REOPENED, req, actor, recipients, "已重新打开：" + reason);
        return toDetail(req, actor);
    }

    @Transactional
    public RequirementDetailResponse cancel(Long id, ReasonRequest request, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        ProjectRole role = requireMembership(req, actor);
        RequirementStatus st = req.getStatus();
        if (st == RequirementStatus.DONE || st == RequirementStatus.REJECTED || st == RequirementStatus.CANCELLED) {
            throw new ConflictException("已完成、已拒绝或已取消的需求不可取消");
        }
        Long me = actor.employeeId();
        boolean requesterOrOwner = me.equals(req.getRequesterId()) || me.equals(req.getBusinessOwnerId());
        if (!(requesterOrOwner || WorkflowPolicy.isLead(role))) {
            throw new ForbiddenException("仅需求提出人、业务负责人、项目管理员或项目经理可取消需求");
        }
        String reason = requiredReason(request, "取消需求");
        req.setHoldPreviousStatus(null);
        transition(req, RequirementStatus.CANCELLED, actor, ActivityType.STATUS_CHANGED, "取消：" + reason, "取消需求",
                st, "取消需求「" + abbreviate(req.getTitle(), 80) + "」：" + reason, reason);
        publish(RequirementLifecycleType.CANCELLED, req, actor,
                union(singleton(req.getAssigneeId()), requesterAndOwner(req), leadIds(req.getProjectId())),
                "已取消：" + reason);
        return toDetail(req, actor);
    }

    @Transactional
    public RequirementDetailResponse transfer(Long id, TransferRequirementRequest request, CurrentUser actor) {
        Requirement req = requireRequirement(id);
        ProjectRole role = requireMembership(req, actor);
        RequirementStatus st = req.getStatus();
        if (st != RequirementStatus.IN_PROGRESS && st != RequirementStatus.REWORK && st != RequirementStatus.ON_HOLD) {
            throw new ConflictException("仅进行中、返工或已挂起的需求可转派");
        }
        Long me = actor.employeeId();
        boolean allowed = WorkflowPolicy.isAssignee(req, me)
                || me.equals(req.getRequesterId()) || me.equals(req.getBusinessOwnerId())
                || WorkflowPolicy.isLead(role);
        if (!allowed) {
            throw new ForbiddenException("仅当前执行人、需求提出人、业务负责人、项目管理员或项目经理可转派需求");
        }
        String reason = request.reason() == null ? "" : request.reason().trim();
        if (reason.isEmpty()) {
            throw new BadRequestException("转派必须填写理由");
        }
        Long oldAssigneeId = req.getAssigneeId();
        if (oldAssigneeId == null) {
            throw new ConflictException("当前需求没有执行人，无法转派");
        }
        if (request.assigneeId().equals(oldAssigneeId)) {
            throw new BadRequestException("接收人不能是当前执行人");
        }
        EmployeeRef target = requireAssignableMember(req.getProjectId(), request.assigneeId());
        String oldName = nameOf(oldAssigneeId);
        req.setAssigneeId(target.id());
        RequirementActivity transfer = new RequirementActivity(id, actor.employeeId(), ActivityType.TRANSFERRED,
                st, st, "转派：" + oldName + " → " + target.name() + "；理由：" + reason);
        transfer.setAssignedToId(target.id());
        activityRepository.save(transfer);
        audit(actor, "REQUIREMENT_TRANSFERRED", req, "转派需求「" + abbreviate(req.getTitle(), 80) + "」："
                        + oldName + " → " + target.name(),
                "assigneeId=" + oldAssigneeId + ", assigneeName=" + oldName,
                "assigneeId=" + target.id() + ", assigneeName=" + target.name(), reason);
        publish(RequirementLifecycleType.TRANSFERRED, req, actor,
                union(singleton(oldAssigneeId), singleton(target.id()), requesterAndOwner(req), leadIds(req.getProjectId())),
                "由 " + oldName + " 转派给 " + target.name() + "，理由：" + reason);
        return toDetail(req, actor);
    }

    /**
     * {@inheritDoc}
     * 由 evaluation 模块在验收结论落库时调用；需求模块在此再次校验验收角色与状态，并推进工作流。
     */
    @Override
    @Transactional
    public void applyAcceptanceOutcome(Long requirementId, boolean passed, Long actorEmployeeId, String reason) {
        Requirement req = requireRequirement(requirementId);
        EmployeeRef actorRef = identityQueryApi.findById(actorEmployeeId)
                .filter(EmployeeRef::active)
                .orElseThrow(() -> new ForbiddenException("当前员工不存在或已停用，无法提交验收结论"));
        ProjectRole role = projectAccessApi.findActiveRole(req.getProjectId(), actorRef.id())
                .orElseThrow(() -> new ForbiddenException("仅项目验收人、项目管理员或项目经理可提交验收结论"));
        if (role != ProjectRole.ACCEPTOR && role != ProjectRole.PROJECT_ADMIN && role != ProjectRole.PROJECT_MANAGER) {
            throw new ForbiddenException("仅项目验收人、项目管理员或项目经理可提交验收结论");
        }
        if (req.getStatus() != RequirementStatus.IN_REVIEW) {
            throw new ConflictException("仅待验收状态的需求可提交验收结论");
        }
        CurrentUser actor = new CurrentUser(actorRef.id(), actorRef.employeeNo(), actorRef.name(),
                actorRef.platformRoles());
        String text = reason == null || reason.isBlank() ? null : reason.trim();
        Instant now = Instant.now();
        if (passed) {
            ensureChildrenCompleted(req);
            req.setStatus(RequirementStatus.DONE);
            req.setCompletedAt(now);
            req.setHoldPreviousStatus(null);
            activityRepository.save(new RequirementActivity(requirementId, actor.employeeId(),
                    ActivityType.STATUS_CHANGED, RequirementStatus.IN_REVIEW, RequirementStatus.DONE,
                    "验收通过" + (text == null ? "" : "：" + text)));
            audit(actor, "REQUIREMENT_ACCEPTED", req, "验收通过需求「" + abbreviate(req.getTitle(), 80) + "」",
                    "status=IN_REVIEW", "status=DONE, completedAt=" + now, text);
            publish(RequirementLifecycleType.ACCEPTED_DONE, req, actor,
                    union(singleton(req.getAssigneeId()), requesterAndOwner(req), singleton(req.getBusinessOwnerId())),
                    text == null ? "验收通过，需求已完成" : "验收通过：" + text);
        } else {
            if (text == null) {
                throw new BadRequestException("退回返工必须填写理由");
            }
            req.setStatus(RequirementStatus.REWORK);
            req.setCompletedAt(null);
            activityRepository.save(new RequirementActivity(requirementId, actor.employeeId(),
                    ActivityType.STATUS_CHANGED, RequirementStatus.IN_REVIEW, RequirementStatus.REWORK,
                    "验收退回返工：" + text));
            audit(actor, "REQUIREMENT_REWORK_REQUESTED", req, "验收退回返工需求「" + abbreviate(req.getTitle(), 80) + "」",
                    "status=IN_REVIEW", "status=REWORK", text);
            publish(RequirementLifecycleType.RETURNED_FOR_REWORK, req, actor,
                    union(singleton(req.getAssigneeId()), requesterAndOwner(req)), "验收退回返工：" + text);
        }
    }

    // ------------------------------------------------------------------ 内部辅助

    private void transition(Requirement req, RequirementStatus target, CurrentUser actor, ActivityType activityType,
                            String activityDetail, String summaryPrefix, RequirementStatus from, String summary,
                            String reason) {
        req.setStatus(target);
        activityRepository.save(new RequirementActivity(req.getId(), actor.employeeId(), activityType, from, target,
                activityDetail));
        audit(actor, "REQUIREMENT_STATUS_CHANGED", req, summary,
                "status=" + from, "status=" + target, reason);
    }

    private void audit(CurrentUser actor, String action, Requirement req, String summary, String before, String after,
                       String reason) {
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action(action)
                .resource("REQUIREMENT", req.getId())
                .projectId(req.getProjectId())
                .summary(summary)
                .before(before)
                .after(after)
                .reason(reason)
                .build());
    }

    private void publish(RequirementLifecycleType type, Requirement req, CurrentUser actor, Set<Long> recipients,
                         String detail) {
        Set<Long> cleaned = new LinkedHashSet<>();
        if (recipients != null) {
            for (Long id : recipients) {
                if (id != null && !id.equals(actor.employeeId())) {
                    cleaned.add(id);
                }
            }
        }
        if (cleaned.isEmpty()) {
            return;
        }
        eventPublisher.publishEvent(new RequirementLifecycleEvent(type, req.getId(), req.getProjectId(),
                req.getTitle(), actor.employeeId(), actor.name(), cleaned, detail));
    }

    private Requirement requireRequirement(Long id) {
        return requirementRepository.findById(id).orElseThrow(() -> new NotFoundException("需求不存在"));
    }

    private void requireReadable(Requirement requirement, CurrentUser actor) {
        if (!projectAccessApi.canReadProject(requirement.getProjectId(), actor.employeeId(), actor.platformRoles())) {
            throw new ForbiddenException("无权查看该需求");
        }
    }

    private ProjectRole requireMembership(Requirement requirement, CurrentUser actor) {
        return projectAccessApi.findActiveRole(requirement.getProjectId(), actor.employeeId())
                .orElseThrow(() -> new ForbiddenException("非该项目有效成员，无权操作该需求"));
    }

    private ProjectRole requireMembership(Long projectId, CurrentUser actor) {
        return projectAccessApi.findActiveRole(projectId, actor.employeeId())
                .orElseThrow(() -> new ForbiddenException("非该项目有效成员，无权执行该操作"));
    }

    private static void requireLead(ProjectRole role, String message) {
        if (!WorkflowPolicy.isLead(role)) {
            throw new ForbiddenException(message);
        }
    }

    private static void requireStatus(Requirement req, RequirementStatus expected, String message) {
        if (req.getStatus() != expected) {
            throw new ConflictException(message + "（当前状态：" + req.getStatus() + "）");
        }
    }

    private EmployeeRef requireAssignableMember(Long projectId, Long employeeId) {
        if (employeeId == null) {
            throw new BadRequestException("目标员工不能为空");
        }
        EmployeeRef employee = identityQueryApi.findById(employeeId)
                .orElseThrow(() -> new BadRequestException("目标员工不存在"));
        if (!employee.active()) {
            throw new BadRequestException("目标员工已停用");
        }
        if (!projectAccessApi.isActiveMember(projectId, employeeId)) {
            throw new BadRequestException("仅可选择同一项目的有效成员");
        }
        return employee;
    }

    private static String requiredReason(ReasonRequest request, String actionLabel) {
        String reason = request == null || request.reason() == null ? "" : request.reason().trim();
        if (reason.isEmpty()) {
            throw new BadRequestException(actionLabel + "必须填写理由");
        }
        return reason;
    }

    private Set<Long> leadIds(Long projectId) {
        return new LinkedHashSet<>(projectAccessApi.findActiveMemberIds(projectId,
                ProjectRole.PROJECT_ADMIN, ProjectRole.PROJECT_MANAGER));
    }

    private static Set<Long> requesterAndOwner(Requirement req) {
        Set<Long> ids = new LinkedHashSet<>();
        if (req.getRequesterId() != null) {
            ids.add(req.getRequesterId());
        }
        if (req.getBusinessOwnerId() != null) {
            ids.add(req.getBusinessOwnerId());
        }
        return ids;
    }

    private static Set<Long> singleton(Long id) {
        Set<Long> set = new LinkedHashSet<>();
        if (id != null) {
            set.add(id);
        }
        return set;
    }

    @SafeVarargs
    private static Set<Long> union(Collection<Long>... collections) {
        Set<Long> result = new LinkedHashSet<>();
        for (Collection<Long> c : collections) {
            if (c != null) {
                for (Long id : c) {
                    if (id != null) {
                        result.add(id);
                    }
                }
            }
        }
        return result;
    }

    private String nameOf(Long employeeId) {
        if (employeeId == null) {
            return null;
        }
        return identityQueryApi.findById(employeeId).map(EmployeeRef::name).orElse("员工#" + employeeId);
    }

    private static String nameOf(Map<Long, EmployeeRef> people, Long employeeId) {
        if (employeeId == null) {
            return null;
        }
        EmployeeRef ref = people.get(employeeId);
        return ref == null ? "员工#" + employeeId : ref.name();
    }

    private Map<Long, EmployeeRef> loadPeople(List<Requirement> requirements) {
        Set<Long> ids = new HashSet<>();
        for (Requirement r : requirements) {
            if (r.getRequesterId() != null) ids.add(r.getRequesterId());
            if (r.getBusinessOwnerId() != null) ids.add(r.getBusinessOwnerId());
            if (r.getAssigneeId() != null) ids.add(r.getAssigneeId());
            if (r.getCreatedBy() != null) ids.add(r.getCreatedBy());
        }
        return identityQueryApi.findAllById(ids);
    }

    private RequirementSummaryResponse toSummary(Requirement r, ProjectRef project, Map<Long, EmployeeRef> people) {
        return new RequirementSummaryResponse(
                r.getId(), r.getProjectId(),
                project == null ? null : project.code(), project == null ? null : project.name(),
                project == null ? null : project.projectGroupName(),
                r.getTitle(), r.getRequirementType(), r.getPriority(), r.getStatus(),
                r.getRequesterId(), nameOf(people, r.getRequesterId()),
                r.getBusinessOwnerId(), nameOf(people, r.getBusinessOwnerId()),
                r.getAssigneeId(), nameOf(people, r.getAssigneeId()),
                r.getDueDate(), WorkflowPolicy.isOverdue(r, LocalDate.now()), r.getSpentHours(),
                r.getCreatedAt(), r.getUpdatedAt(), r.getSubmittedAt(), r.getStartedAt(), r.getCompletedAt());
    }

    private RequirementDetailResponse toDetail(Requirement r, CurrentUser actor) {
        ProjectRef project = projectAccessApi.requireProject(r.getProjectId());
        Set<Long> ids = new HashSet<>();
        if (r.getRequesterId() != null) ids.add(r.getRequesterId());
        if (r.getBusinessOwnerId() != null) ids.add(r.getBusinessOwnerId());
        if (r.getAssigneeId() != null) ids.add(r.getAssigneeId());
        if (r.getCreatedBy() != null) ids.add(r.getCreatedBy());
        Map<Long, EmployeeRef> people = identityQueryApi.findAllById(ids);
        ProjectRole role = projectAccessApi.findActiveRole(r.getProjectId(), actor.employeeId()).orElse(null);
        List<RequirementAction> actions = WorkflowPolicy.allowedActions(r, actor, role);
        Requirement parent = r.getParentId() == null ? null : requirementRepository.findById(r.getParentId()).orElse(null);
        List<Requirement> children = requirementRepository.findByParentIdOrderByIdAsc(r.getId());
        int completedChildren = (int) children.stream().filter(child -> child.getStatus() == RequirementStatus.DONE).count();
        return new RequirementDetailResponse(
                r.getId(), r.getProjectId(), project.code(), project.name(), r.getTitle(), r.getDescription(),
                r.getRequirementType(), r.getPriority(), r.getStatus(),
                r.getRequesterId(), nameOf(people, r.getRequesterId()),
                r.getBusinessOwnerId(), nameOf(people, r.getBusinessOwnerId()),
                r.getAssigneeId(), nameOf(people, r.getAssigneeId()),
                r.getDueDate(), WorkflowPolicy.isOverdue(r, LocalDate.now()), r.getAcceptanceCriteria(),
                r.getSpentHours(), r.getHoldPreviousStatus(), r.getDuplicateOfId(),
                r.getCreatedBy(), nameOf(people, r.getCreatedBy()),
                r.getCreatedAt(), r.getUpdatedAt(), r.getSubmittedAt(), r.getStartedAt(), r.getCompletedAt(),
                actions, attachmentApi.listForRequirement(r.getId()),
                r.getParentId(), parent == null ? null : parent.getTitle(),
                children.size(), completedChildren,
                r.isAutoCloseOnAiComplete(), r.getAiCompletionPercent(), r.getAiEvaluationStatus(),
                r.getAiEvaluationSummary(), r.getAiEvaluatedAt(), r.isAiConfirmPending(), r.getAiConfirmedAt(),
                r.getMaterialNote(), r.getMaterialsSubmittedAt(),
                attachmentApi.listForRequirementDelivery(r.getId()));
    }

    private static Sort parseSort(String sort) {
        String field = "createdAt";
        Sort.Direction direction = Sort.Direction.DESC;
        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.split(",");
            String candidate = parts[0].trim();
            if (SORTABLE_FIELDS.contains(candidate)) {
                field = candidate;
            }
            if (parts.length > 1 && "asc".equalsIgnoreCase(parts[1].trim())) {
                direction = Sort.Direction.ASC;
            }
        }
        Sort primary = Sort.by(direction, field);
        return "id".equals(field) ? primary : primary.and(Sort.by(Sort.Direction.DESC, "id"));
    }

    private static String snapshot(Requirement r) {
        return "title=" + abbreviate(r.getTitle(), 80) + ", type=" + r.getRequirementType()
                + ", priority=" + r.getPriority() + ", status=" + r.getStatus()
                + ", requesterId=" + r.getRequesterId() + ", businessOwnerId=" + r.getBusinessOwnerId()
                + ", assigneeId=" + r.getAssigneeId() + ", dueDate=" + r.getDueDate()
                + ", spentHours=" + (r.getSpentHours() == null ? "0" : r.getSpentHours().toPlainString());
    }

    private static String abbreviate(String value, int max) {
        if (value == null) {
            return "";
        }
        String trimmed = value.trim();
        return trimmed.length() <= max ? trimmed : trimmed.substring(0, max) + "…";
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
