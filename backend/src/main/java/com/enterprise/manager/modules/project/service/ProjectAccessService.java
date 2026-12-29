package com.enterprise.manager.modules.project.service;

import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.project.api.ProjectAccessApi;
import com.enterprise.manager.modules.project.api.ProjectRef;
import com.enterprise.manager.modules.project.entity.Project;
import com.enterprise.manager.modules.project.entity.ProjectGroup;
import com.enterprise.manager.modules.project.entity.ProjectGroupMember;
import com.enterprise.manager.modules.project.entity.ProjectMember;
import com.enterprise.manager.modules.project.enums.ProjectRole;
import com.enterprise.manager.modules.project.repository.ProjectGroupMemberRepository;
import com.enterprise.manager.modules.project.repository.ProjectGroupRepository;
import com.enterprise.manager.modules.project.repository.ProjectMemberRepository;
import com.enterprise.manager.modules.project.repository.ProjectRepository;
import com.enterprise.manager.security.PlatformRole;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/** {@link ProjectAccessApi} 默认实现：角色 + 资源范围 + 成员关系的统一判定入口。 */
@Service
@Transactional(readOnly = true)
public class ProjectAccessService implements ProjectAccessApi {

    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final ProjectGroupRepository projectGroupRepository;
    private final ProjectGroupMemberRepository projectGroupMemberRepository;

    public ProjectAccessService(ProjectRepository projectRepository, ProjectMemberRepository projectMemberRepository,
                                ProjectGroupRepository projectGroupRepository,
                                ProjectGroupMemberRepository projectGroupMemberRepository) {
        this.projectRepository = projectRepository;
        this.projectMemberRepository = projectMemberRepository;
        this.projectGroupRepository = projectGroupRepository;
        this.projectGroupMemberRepository = projectGroupMemberRepository;
    }

    @Override
    public ProjectRef requireProject(Long projectId) {
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new NotFoundException("项目不存在"));
        return toRef(project);
    }

    @Override
    public boolean isActiveMember(Long projectId, Long employeeId) {
        if (projectId == null || employeeId == null) {
            return false;
        }
        return projectMemberRepository.existsByProjectIdAndEmployeeIdAndActiveTrue(projectId, employeeId);
    }

    @Override
    public Optional<ProjectRole> findActiveRole(Long projectId, Long employeeId) {
        if (projectId == null || employeeId == null) {
            return Optional.empty();
        }
        return projectMemberRepository.findByProjectIdAndEmployeeId(projectId, employeeId)
                .filter(ProjectMember::isActive)
                .map(ProjectMember::getRole);
    }

    @Override
    public void requireActiveMember(Long projectId, Long employeeId) {
        requireProject(projectId);
        if (!isActiveMember(projectId, employeeId)) {
            throw new ForbiddenException("非该项目有效成员，无权访问或操作");
        }
    }

    @Override
    public boolean hasAnyRole(Long projectId, Long employeeId, ProjectRole... roles) {
        Optional<ProjectRole> role = findActiveRole(projectId, employeeId);
        if (role.isEmpty()) {
            return false;
        }
        return roles == null || roles.length == 0 || Arrays.asList(roles).contains(role.get());
    }

    @Override
    public void requireAnyRole(Long projectId, Long employeeId, ProjectRole... roles) {
        requireActiveMember(projectId, employeeId);
        if (!hasAnyRole(projectId, employeeId, roles)) {
            throw new ForbiddenException("当前项目角色无权执行该操作");
        }
    }

    @Override
    public boolean canReadProject(Long projectId, Long employeeId, Collection<PlatformRole> platformRoles) {
        Project project = projectId == null ? null : projectRepository.findById(projectId).orElse(null);
        if (project == null) {
            return false;
        }
        if (isGovernanceAdmin(platformRoles)) {
            return true;
        }
        if (project.getProjectGroupId() != null) {
            return projectGroupMemberRepository
                    .findByGroupIdAndEmployeeId(project.getProjectGroupId(), employeeId).isPresent();
        }
        return isActiveMember(projectId, employeeId);
    }

    @Override
    public Set<Long> findVisibleProjectIds(Long employeeId, Collection<PlatformRole> platformRoles) {
        List<Project> allProjects = projectRepository.findAll();
        if (isGovernanceAdmin(platformRoles)) {
            return allProjects.stream().map(Project::getId).collect(Collectors.toCollection(HashSet::new));
        }
        Set<Long> memberProjectIds = projectMemberRepository
                .findByEmployeeIdAndActiveTrueOrderByProjectIdAsc(employeeId).stream()
                .map(ProjectMember::getProjectId)
                .collect(Collectors.toSet());
        Set<Long> memberGroupIds = projectGroupMemberRepository.findByEmployeeId(employeeId).stream()
                .map(ProjectGroupMember::getGroupId)
                .collect(Collectors.toSet());
        return allProjects.stream()
                .filter(p -> p.getProjectGroupId() != null
                        ? memberGroupIds.contains(p.getProjectGroupId())
                        : memberProjectIds.contains(p.getId()))
                .map(Project::getId)
                .collect(Collectors.toCollection(HashSet::new));
    }

    @Override
    public List<ProjectRef> findAllProjects() {
        return projectRepository.findAllByOrderByIdAsc().stream().map(this::toRef).toList();
    }

    @Override
    public Map<Long, ProjectRef> findProjectsByIds(Collection<Long> ids) {
        if (ids == null || ids.isEmpty()) {
            return Map.of();
        }
        return projectRepository.findAllById(ids).stream()
                .map(this::toRef)
                .collect(Collectors.toMap(ProjectRef::id, Function.identity()));
    }

    @Override
    public List<Long> findActiveMemberIds(Long projectId, ProjectRole... roles) {
        Collection<ProjectRole> roleFilter = roles == null ? List.of() : Arrays.asList(roles);
        return projectMemberRepository.findByProjectIdOrderByActiveDescIdAsc(projectId).stream()
                .filter(ProjectMember::isActive)
                .filter(m -> roleFilter.isEmpty() || roleFilter.contains(m.getRole()))
                .map(ProjectMember::getEmployeeId)
                .distinct()
                .toList();
    }

    private static boolean isGovernanceAdmin(Collection<PlatformRole> platformRoles) {
        if (platformRoles == null) {
            return false;
        }
        return platformRoles.contains(PlatformRole.PLATFORM_ADMIN) || platformRoles.contains(PlatformRole.ORG_ADMIN);
    }

    private ProjectRef toRef(Project p) {
        String groupName = p.getProjectGroupId() == null ? null : projectGroupRepository.findById(p.getProjectGroupId())
                .map(ProjectGroup::getName)
                .orElse(null);
        return new ProjectRef(p.getId(), p.getCode(), p.getName(), p.getStatus(), groupName);
    }
}
