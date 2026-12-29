package com.enterprise.manager.modules.project.service;

import com.enterprise.manager.common.exception.BadRequestException;
import com.enterprise.manager.common.exception.ConflictException;
import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.attachment.api.AttachmentApi;
import com.enterprise.manager.modules.audit.api.AuditEntry;
import com.enterprise.manager.modules.audit.api.AuditRecorder;
import com.enterprise.manager.modules.identity.api.EmployeeRef;
import com.enterprise.manager.modules.identity.api.IdentityQueryApi;
import com.enterprise.manager.modules.notification.api.events.ProjectMembershipEvent;
import com.enterprise.manager.modules.project.api.ProjectAccessApi;
import com.enterprise.manager.modules.project.dto.CreateProjectRequest;
import com.enterprise.manager.modules.project.dto.ProjectDetailResponse;
import com.enterprise.manager.modules.project.dto.ProjectMemberResponse;
import com.enterprise.manager.modules.project.dto.ProjectResponse;
import com.enterprise.manager.modules.project.dto.UpdateProjectRequest;
import com.enterprise.manager.modules.project.entity.Project;
import com.enterprise.manager.modules.project.entity.ProjectGroup;
import com.enterprise.manager.modules.project.entity.ProjectGroupMember;
import com.enterprise.manager.modules.project.entity.ProjectMember;
import com.enterprise.manager.modules.project.enums.ProjectRole;
import com.enterprise.manager.modules.project.repository.ProjectGroupMemberRepository;
import com.enterprise.manager.modules.project.repository.ProjectGroupRepository;
import com.enterprise.manager.modules.project.repository.ProjectMemberRepository;
import com.enterprise.manager.modules.project.repository.ProjectRepository;
import com.enterprise.manager.security.CurrentUser;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** 项目服务：项目创建（组织管理员授权项目管理员）、查询可见项目、项目详情与基本设置。 */
@Service
public class ProjectService {

    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final ProjectGroupRepository projectGroupRepository;
    private final ProjectGroupMemberRepository projectGroupMemberRepository;
    private final ProjectAccessApi projectAccessApi;
    private final IdentityQueryApi identityQueryApi;
    private final AttachmentApi attachmentApi;
    private final AuditRecorder auditRecorder;
    private final ApplicationEventPublisher eventPublisher;

    public ProjectService(ProjectRepository projectRepository, ProjectMemberRepository projectMemberRepository,
                          ProjectGroupRepository projectGroupRepository,
                          ProjectGroupMemberRepository projectGroupMemberRepository,
                          ProjectAccessApi projectAccessApi, IdentityQueryApi identityQueryApi,
                          AttachmentApi attachmentApi, AuditRecorder auditRecorder,
                          ApplicationEventPublisher eventPublisher) {
        this.projectRepository = projectRepository;
        this.projectMemberRepository = projectMemberRepository;
        this.projectGroupRepository = projectGroupRepository;
        this.projectGroupMemberRepository = projectGroupMemberRepository;
        this.projectAccessApi = projectAccessApi;
        this.identityQueryApi = identityQueryApi;
        this.attachmentApi = attachmentApi;
        this.auditRecorder = auditRecorder;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    public List<ProjectResponse> list(CurrentUser actor) {
        Set<Long> visibleIds = projectAccessApi.findVisibleProjectIds(actor.employeeId(), actor.platformRoles());
        if (visibleIds.isEmpty()) {
            return List.of();
        }
        Map<Long, Long> memberCounts = new HashMap<>();
        for (Object[] row : projectMemberRepository.countActiveByProject()) {
            memberCounts.put((Long) row[0], ((Number) row[1]).longValue());
        }
        Map<Long, ProjectRole> myRoles = new HashMap<>();
        for (ProjectMember member : projectMemberRepository.findByEmployeeIdAndActiveTrueOrderByProjectIdAsc(actor.employeeId())) {
            myRoles.put(member.getProjectId(), member.getRole());
        }
        Map<Long, String> groupNames = new HashMap<>();
        for (ProjectGroup group : projectGroupRepository.findAll()) {
            groupNames.put(group.getId(), group.getName());
        }
        return projectRepository.findAllById(visibleIds).stream()
                .sorted(Comparator.comparing(Project::getId))
                .map(p -> new ProjectResponse(p.getId(), p.getCode(), p.getName(), p.getDescription(),
                        p.getProjectGroupId(),
                        p.getProjectGroupId() == null ? null : groupNames.get(p.getProjectGroupId()),
                        p.getStatus(),
                        myRoles.get(p.getId()), memberCounts.getOrDefault(p.getId(), 0L), p.getCreatedAt(), p.getUpdatedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public ProjectDetailResponse get(Long projectId, CurrentUser actor) {
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new NotFoundException("项目不存在"));
        if (!projectAccessApi.canReadProject(projectId, actor.employeeId(), actor.platformRoles())) {
            throw new ForbiddenException("无权查看该项目");
        }
        ProjectRole myRole = projectAccessApi.findActiveRole(projectId, actor.employeeId()).orElse(null);
        List<ProjectMember> memberRows = projectMemberRepository.findByProjectIdOrderByActiveDescIdAsc(projectId);
        Map<Long, EmployeeRef> employees = identityQueryApi.findAllById(
                memberRows.stream().map(ProjectMember::getEmployeeId).toList());
        List<ProjectMemberResponse> members = memberRows.stream()
                .map(m -> toMemberResponse(m, employees.get(m.getEmployeeId())))
                .toList();
        boolean canManageMembers = myRole == ProjectRole.PROJECT_ADMIN || myRole == ProjectRole.PROJECT_MANAGER;
        boolean canEditProject = myRole == ProjectRole.PROJECT_ADMIN || actor.isGovernanceAdmin();
        String groupName = project.getProjectGroupId() == null ? null : projectGroupRepository
                .findById(project.getProjectGroupId()).map(ProjectGroup::getName).orElse(null);
        return new ProjectDetailResponse(project.getId(), project.getCode(), project.getName(), project.getDescription(),
                project.getProjectGroupId(), groupName,
                project.getStatus(), myRole, canManageMembers, canEditProject,
                attachmentApi.listForProject(projectId), members,
                project.getCreatedAt(), project.getUpdatedAt());
    }

    /** 仅组织管理员可创建项目并指定初始项目管理员（项目内至少保留一名管理员）。 */
    @Transactional
    public ProjectDetailResponse create(CreateProjectRequest request, CurrentUser actor) {
        if (!actor.isOrgAdmin()) {
            throw new ForbiddenException("仅组织管理员可创建项目并授权项目管理员");
        }
        String code = request.code().trim().toUpperCase();
        if (projectRepository.existsByCode(code)) {
            throw new ConflictException("项目编码已存在：" + code);
        }
        EmployeeRef admin = identityQueryApi.findById(request.initialAdminId())
                .filter(EmployeeRef::active)
                .orElseThrow(() -> new BadRequestException("初始项目管理员不存在或已停用"));
        Project project = projectRepository.save(new Project(code, request.name().trim(), trimToNull(request.description())));
        project.setProjectGroupId(validateProjectGroup(request.projectGroupId()));
        project = projectRepository.save(project);
        if (project.getProjectGroupId() != null
                && projectGroupMemberRepository.findByGroupIdAndEmployeeId(project.getProjectGroupId(), admin.id()).isEmpty()) {
            projectGroupMemberRepository.save(new ProjectGroupMember(project.getProjectGroupId(), admin.id()));
        }
        ProjectMember member = projectMemberRepository.save(
                new ProjectMember(project.getId(), admin.id(), ProjectRole.PROJECT_ADMIN));
        attachmentApi.bindToProject(request.attachmentIds(), project.getId(), actor.employeeId());
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("PROJECT_CREATED")
                .resource("PROJECT", project.getId())
                .projectId(project.getId())
                .summary("创建项目 " + project.getCode() + " " + project.getName())
                .after(projectSnapshot(project))
                .build());
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("PROJECT_MEMBER_ADDED")
                .resource("PROJECT_MEMBER", member.getId())
                .projectId(project.getId())
                .summary("授权 " + admin.name() + " 为项目管理员")
                .after("employeeId=" + admin.id() + ", role=" + ProjectRole.PROJECT_ADMIN + ", active=true")
                .build());
        eventPublisher.publishEvent(new ProjectMembershipEvent(project.getId(), project.getCode(), project.getName(),
                admin.id(), admin.employeeNo(), actor.employeeId(), ProjectRole.PROJECT_ADMIN.name(), "ADDED"));
        return get(project.getId(), actor);
    }

    @Transactional
    public ProjectDetailResponse update(Long projectId, UpdateProjectRequest request, CurrentUser actor) {
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new NotFoundException("项目不存在"));
        if (!actor.isGovernanceAdmin()
                && !projectAccessApi.hasAnyRole(projectId, actor.employeeId(), ProjectRole.PROJECT_ADMIN)) {
            throw new ForbiddenException("仅项目管理员或治理管理员可修改项目信息");
        }
        String before = projectSnapshot(project);
        project.setName(request.name().trim());
        project.setDescription(trimToNull(request.description()));
        project.setProjectGroupId(validateProjectGroup(request.projectGroupId()));
        attachmentApi.bindToProject(request.attachmentIds(), projectId, actor.employeeId());
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("PROJECT_UPDATED")
                .resource("PROJECT", project.getId())
                .projectId(project.getId())
                .summary("更新项目信息 " + project.getCode())
                .before(before)
                .after(projectSnapshot(project))
                .build());
        return get(projectId, actor);
    }

    private Long validateProjectGroup(Long projectGroupId) {
        if (projectGroupId == null) {
            return null;
        }
        if (!projectGroupRepository.existsById(projectGroupId)) {
            throw new BadRequestException("所选项目组不存在");
        }
        return projectGroupId;
    }

    static ProjectMemberResponse toMemberResponse(ProjectMember member, EmployeeRef employee) {        return new ProjectMemberResponse(
                member.getId(),
                member.getEmployeeId(),
                employee == null ? null : employee.employeeNo(),
                employee == null ? "员工#" + member.getEmployeeId() : employee.name(),
                employee == null ? null : employee.title(),
                member.getRole(),
                member.isActive(),
                member.getJoinedAt(),
                member.getLeftAt());
    }

    private static String projectSnapshot(Project p) {
        return "code=" + p.getCode() + ", name=" + p.getName() + ", status=" + p.getStatus()
                + ", description=" + p.getDescription();
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private Set<Long> emptyIfNull(Set<Long> ids) {
        return ids == null ? new HashSet<>() : ids;
    }
}
