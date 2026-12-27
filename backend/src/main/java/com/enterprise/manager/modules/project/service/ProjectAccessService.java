package com.enterprise.manager.modules.project.service;

import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.project.api.ProjectAccessApi;
import com.enterprise.manager.modules.project.api.ProjectRef;
import com.enterprise.manager.modules.project.entity.Project;
import com.enterprise.manager.modules.project.entity.ProjectMember;
import com.enterprise.manager.modules.project.enums.ProjectRole;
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

    public ProjectAccessService(ProjectRepository projectRepository, ProjectMemberRepository projectMemberRepository) {
        this.projectRepository = projectRepository;
        this.projectMemberRepository = projectMemberRepository;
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
        if (projectId == null || !projectRepository.existsById(projectId)) {
            return false;
        }
        if (isGovernanceAdmin(platformRoles)) {
            return true;
        }
        return isActiveMember(projectId, employeeId);
    }

    @Override
    public Set<Long> findVisibleProjectIds(Long employeeId, Collection<PlatformRole> platformRoles) {
        if (isGovernanceAdmin(platformRoles)) {
            return projectRepository.findAll().stream().map(Project::getId).collect(Collectors.toCollection(HashSet::new));
        }
        return projectMemberRepository.findByEmployeeIdAndActiveTrueOrderByProjectIdAsc(employeeId).stream()
                .map(ProjectMember::getProjectId)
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
        return new ProjectRef(p.getId(), p.getCode(), p.getName(), p.getStatus());
    }
}
