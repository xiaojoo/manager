package com.enterprise.manager.modules.project.service;

import com.enterprise.manager.common.exception.BadRequestException;
import com.enterprise.manager.common.exception.ConflictException;
import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.audit.api.AuditEntry;
import com.enterprise.manager.modules.audit.api.AuditRecorder;
import com.enterprise.manager.modules.identity.api.EmployeeRef;
import com.enterprise.manager.modules.identity.api.IdentityQueryApi;
import com.enterprise.manager.modules.notification.api.events.ProjectMembershipEvent;
import com.enterprise.manager.modules.project.api.ProjectAccessApi;
import com.enterprise.manager.modules.project.api.ProjectRef;
import com.enterprise.manager.modules.project.dto.AddMemberRequest;
import com.enterprise.manager.modules.project.dto.ChangeMemberRoleRequest;
import com.enterprise.manager.modules.project.dto.ProjectMemberResponse;
import com.enterprise.manager.modules.project.entity.ProjectMember;
import com.enterprise.manager.modules.project.enums.ProjectRole;
import com.enterprise.manager.modules.project.repository.ProjectMemberRepository;
import com.enterprise.manager.modules.requirement.api.RequirementQueryApi;
import com.enterprise.manager.security.CurrentUser;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 项目成员管理规则：
 * 1) 仅项目管理员/项目经理可管理成员；涉及项目管理员的操作须由项目管理员执行；
 * 2) 项目须始终保留至少一名项目管理员；
 * 3) 移除成员前必须先处理其名下未完成需求；移除只做软删除（active=false + leftAt），保留历史与审计；
 * 4) 每次成员/角色变更写入审计并发布事件（用于论坛群组同步 Outbox）。
 */
@Service
public class ProjectMemberService {

    private final ProjectMemberRepository projectMemberRepository;
    private final ProjectAccessApi projectAccessApi;
    private final IdentityQueryApi identityQueryApi;
    private final RequirementQueryApi requirementQueryApi;
    private final AuditRecorder auditRecorder;
    private final ApplicationEventPublisher eventPublisher;

    public ProjectMemberService(ProjectMemberRepository projectMemberRepository, ProjectAccessApi projectAccessApi,
                                IdentityQueryApi identityQueryApi, RequirementQueryApi requirementQueryApi,
                                AuditRecorder auditRecorder, ApplicationEventPublisher eventPublisher) {
        this.projectMemberRepository = projectMemberRepository;
        this.projectAccessApi = projectAccessApi;
        this.identityQueryApi = identityQueryApi;
        this.requirementQueryApi = requirementQueryApi;
        this.auditRecorder = auditRecorder;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public ProjectMemberResponse add(Long projectId, AddMemberRequest request, CurrentUser actor) {
        ProjectRef project = projectAccessApi.requireProject(projectId);
        requireManagerRole(projectId, actor);
        EmployeeRef target = identityQueryApi.findById(request.employeeId())
                .orElseThrow(() -> new NotFoundException("员工不存在"));
        if (!target.active()) {
            throw new ConflictException("员工已停用，无法加入项目");
        }
        ProjectMember member = projectMemberRepository.findByProjectIdAndEmployeeId(projectId, request.employeeId())
                .orElse(null);
        if (member != null && member.isActive()) {
            throw new ConflictException("员工已是项目成员：" + target.name());
        }
        boolean reactivated = member != null;
        if (member == null) {
            member = projectMemberRepository.save(new ProjectMember(projectId, request.employeeId(), request.role()));
        } else {
            member.reactivate(request.role());
        }
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("PROJECT_MEMBER_ADDED")
                .resource("PROJECT_MEMBER", member.getId())
                .projectId(projectId)
                .summary((reactivated ? "重新加入项目成员：" : "加入项目成员：") + target.name() + "（" + request.role() + "）")
                .after("employeeId=" + target.id() + ", role=" + request.role() + ", active=true")
                .build());
        publishMembership(project, target, actor, request.role(), "ADDED");
        return ProjectService.toMemberResponse(member, target);
    }

    @Transactional
    public ProjectMemberResponse changeRole(Long projectId, Long employeeId, ChangeMemberRoleRequest request,
                                            CurrentUser actor) {
        ProjectRef project = projectAccessApi.requireProject(projectId);
        ProjectRole actorRole = requireManagerRole(projectId, actor);
        ProjectMember member = requireActiveMember(projectId, employeeId);
        if (member.getRole() == ProjectRole.PROJECT_ADMIN && actorRole != ProjectRole.PROJECT_ADMIN) {
            throw new ForbiddenException("仅项目管理员可调整项目管理员角色");
        }
        if (member.getRole() == request.role()) {
            throw new BadRequestException("成员角色未发生变化");
        }
        if (member.getRole() == ProjectRole.PROJECT_ADMIN && countAdmins(projectId) <= 1) {
            throw new ConflictException("项目须始终保留至少一名项目管理员");
        }
        EmployeeRef target = identityQueryApi.findById(employeeId).orElse(null);
        String before = "role=" + member.getRole();
        member.changeRole(request.role());
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("PROJECT_MEMBER_ROLE_CHANGED")
                .resource("PROJECT_MEMBER", member.getId())
                .projectId(projectId)
                .summary("调整成员角色：" + (target == null ? "员工#" + employeeId : target.name())
                        + " " + before + " -> role=" + request.role())
                .before(before)
                .after("role=" + request.role())
                .build());
        publishMembership(project, target, actor, request.role(), "ROLE_CHANGED");
        return ProjectService.toMemberResponse(member, target);
    }

    @Transactional
    public void remove(Long projectId, Long employeeId, CurrentUser actor) {
        ProjectRef project = projectAccessApi.requireProject(projectId);
        ProjectRole actorRole = requireManagerRole(projectId, actor);
        ProjectMember member = requireActiveMember(projectId, employeeId);
        if (member.getRole() == ProjectRole.PROJECT_ADMIN && actorRole != ProjectRole.PROJECT_ADMIN) {
            throw new ForbiddenException("仅项目管理员可移除项目管理员");
        }
        if (member.getRole() == ProjectRole.PROJECT_ADMIN && countAdmins(projectId) <= 1) {
            throw new ConflictException("项目须始终保留至少一名项目管理员，无法移除");
        }
        if (requirementQueryApi.hasOpenRequirementsForAssignee(projectId, employeeId)) {
            throw new ConflictException("该成员名下仍有未完成需求，请先转派或完成后再移除");
        }
        EmployeeRef target = identityQueryApi.findById(employeeId).orElse(null);
        String before = "role=" + member.getRole() + ", active=true";
        member.deactivate();
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("PROJECT_MEMBER_REMOVED")
                .resource("PROJECT_MEMBER", member.getId())
                .projectId(projectId)
                .summary("移除项目成员：" + (target == null ? "员工#" + employeeId : target.name()))
                .before(before)
                .after("role=" + member.getRole() + ", active=false（保留历史与审计，未删除账号与历史记录）")
                .build());
        publishMembership(project, target, actor, member.getRole(), "REMOVED");
    }

    private ProjectRole requireManagerRole(Long projectId, CurrentUser actor) {
        ProjectRole role = projectAccessApi.findActiveRole(projectId, actor.employeeId())
                .orElseThrow(() -> new ForbiddenException("非该项目有效成员，无权管理项目成员"));
        if (role != ProjectRole.PROJECT_ADMIN && role != ProjectRole.PROJECT_MANAGER) {
            throw new ForbiddenException("仅项目管理员或项目经理可管理项目成员");
        }
        return role;
    }

    private ProjectMember requireActiveMember(Long projectId, Long employeeId) {
        return projectMemberRepository.findByProjectIdAndEmployeeId(projectId, employeeId)
                .filter(ProjectMember::isActive)
                .orElseThrow(() -> new NotFoundException("项目成员不存在或已移除"));
    }

    private long countAdmins(Long projectId) {
        return projectMemberRepository.countByProjectIdAndRoleAndActiveTrue(projectId, ProjectRole.PROJECT_ADMIN);
    }

    private void publishMembership(ProjectRef project, EmployeeRef target, CurrentUser actor, ProjectRole role,
                                   String changeType) {
        eventPublisher.publishEvent(new ProjectMembershipEvent(
                project.id(), project.code(), project.name(),
                target == null ? null : target.id(),
                target == null ? null : target.employeeNo(),
                actor.employeeId(), role.name(), changeType));
    }
}
