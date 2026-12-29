package com.enterprise.manager.modules.project.service;

import com.enterprise.manager.common.exception.BadRequestException;
import com.enterprise.manager.common.exception.ConflictException;
import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.identity.api.EmployeeRef;
import com.enterprise.manager.modules.identity.api.IdentityQueryApi;
import com.enterprise.manager.modules.project.dto.AddProjectGroupMemberRequest;
import com.enterprise.manager.modules.project.dto.CreateProjectGroupRequest;
import com.enterprise.manager.modules.project.dto.ProjectGroupResponse;
import com.enterprise.manager.modules.project.dto.UpdateProjectGroupRequest;
import com.enterprise.manager.modules.project.entity.ProjectGroup;
import com.enterprise.manager.modules.project.entity.ProjectGroupMember;
import com.enterprise.manager.modules.project.repository.ProjectGroupMemberRepository;
import com.enterprise.manager.modules.project.repository.ProjectGroupRepository;
import com.enterprise.manager.security.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** 项目组服务：树形项目组维护与成员管理。 */
@Service
public class ProjectGroupService {

    private final ProjectGroupRepository groupRepository;
    private final ProjectGroupMemberRepository memberRepository;
    private final IdentityQueryApi identityQueryApi;

    public ProjectGroupService(ProjectGroupRepository groupRepository, ProjectGroupMemberRepository memberRepository,
                               IdentityQueryApi identityQueryApi) {
        this.groupRepository = groupRepository;
        this.memberRepository = memberRepository;
        this.identityQueryApi = identityQueryApi;
    }

    @Transactional(readOnly = true)
    public List<ProjectGroupResponse> list() {
        List<ProjectGroup> groups = groupRepository.findAllByOrderByIdAsc();
        Map<Long, List<ProjectGroupMember>> membersByGroup = new HashMap<>();
        for (ProjectGroupMember member : memberRepository.findAll()) {
            membersByGroup.computeIfAbsent(member.getGroupId(), key -> new ArrayList<>()).add(member);
        }
        List<Long> employeeIds = memberRepository.findAll().stream().map(ProjectGroupMember::getEmployeeId).distinct().toList();
        Map<Long, EmployeeRef> employees = identityQueryApi.findAllById(employeeIds);
        return groups.stream().map(group -> toResponse(group, membersByGroup.getOrDefault(group.getId(), List.of()), employees))
                .toList();
    }

    @Transactional
    public ProjectGroupResponse create(CreateProjectGroupRequest request, CurrentUser actor) {
        requireAdmin(actor);
        Long parentId = request.parentId();
        if (parentId != null) {
            requireGroup(parentId);
        }
        ProjectGroup saved = groupRepository.save(new ProjectGroup(request.name().trim(), parentId));
        return toResponse(saved, List.of(), Map.of());
    }

    @Transactional
    public ProjectGroupResponse update(Long id, UpdateProjectGroupRequest request, CurrentUser actor) {
        requireAdmin(actor);
        ProjectGroup group = requireGroup(id);
        Long parentId = request.parentId();
        if (parentId != null) {
            if (parentId.equals(id)) {
                throw new BadRequestException("上级项目组不能是当前项目组自身");
            }
            requireGroup(parentId);
            ensureNoCycle(id, parentId);
        }
        group.setName(request.name().trim());
        group.setParentId(parentId);
        groupRepository.save(group);
        return toResponse(group, memberRepository.findByGroupIdOrderByIdAsc(id), Map.of());
    }

    @Transactional
    public ProjectGroupResponse addMember(Long id, AddProjectGroupMemberRequest request, CurrentUser actor) {
        requireAdmin(actor);
        ProjectGroup group = requireGroup(id);
        EmployeeRef employee = identityQueryApi.findById(request.employeeId())
                .filter(EmployeeRef::active)
                .orElseThrow(() -> new BadRequestException("员工不存在或已停用"));
        if (memberRepository.findByGroupIdAndEmployeeId(id, request.employeeId()).isPresent()) {
            throw new ConflictException("该员工已在项目组中");
        }
        memberRepository.save(new ProjectGroupMember(id, request.employeeId()));
        return toResponse(group, memberRepository.findByGroupIdOrderByIdAsc(id), Map.of(employee.id(), employee));
    }

    @Transactional
    public ProjectGroupResponse removeMember(Long id, Long employeeId, CurrentUser actor) {
        requireAdmin(actor);
        ProjectGroup group = requireGroup(id);
        ProjectGroupMember member = memberRepository.findByGroupIdAndEmployeeId(id, employeeId)
                .orElseThrow(() -> new NotFoundException("该员工不在项目组中"));
        memberRepository.delete(member);
        return toResponse(group, memberRepository.findByGroupIdOrderByIdAsc(id), Map.of());
    }

    private ProjectGroupResponse toResponse(ProjectGroup group, List<ProjectGroupMember> members,
                                            Map<Long, EmployeeRef> knownEmployees) {
        List<Long> ids = members.stream().map(ProjectGroupMember::getEmployeeId).toList();
        Map<Long, EmployeeRef> employees = knownEmployees.isEmpty() ? identityQueryApi.findAllById(ids) : knownEmployees;
        List<ProjectGroupResponse.ProjectGroupMemberResponse> memberResponses = members.stream()
                .map(member -> {
                    EmployeeRef emp = employees.get(member.getEmployeeId());
                    return new ProjectGroupResponse.ProjectGroupMemberResponse(
                            member.getEmployeeId(),
                            emp == null ? null : emp.employeeNo(),
                            emp == null ? "员工#" + member.getEmployeeId() : emp.name(),
                            emp == null ? null : emp.title());
                })
                .toList();
        return new ProjectGroupResponse(group.getId(), group.getName(), group.getParentId(),
                memberResponses.size(), memberResponses, group.getCreatedAt());
    }

    private ProjectGroup requireGroup(Long id) {
        return groupRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("项目组不存在"));
    }

    private void ensureNoCycle(Long id, Long parentId) {
        Long cursor = parentId;
        int guard = 0;
        while (cursor != null && guard++ < 64) {
            if (cursor.equals(id)) {
                throw new BadRequestException("上级项目组设置会形成循环层级");
            }
            cursor = groupRepository.findById(cursor).map(ProjectGroup::getParentId).orElse(null);
        }
    }

    private static void requireAdmin(CurrentUser actor) {
        if (!actor.isOrgAdmin() && !actor.isPlatformAdmin()) {
            throw new ForbiddenException("仅组织管理员或平台管理员可维护项目组");
        }
    }
}
