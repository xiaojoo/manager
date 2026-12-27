package com.enterprise.manager.modules.project.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.modules.project.dto.AddMemberRequest;
import com.enterprise.manager.modules.project.dto.ChangeMemberRoleRequest;
import com.enterprise.manager.modules.project.dto.ProjectMemberResponse;
import com.enterprise.manager.modules.project.service.ProjectMemberService;
import com.enterprise.manager.security.CurrentUserProvider;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects/{projectId}/members")
public class ProjectMemberController {

    private final ProjectMemberService projectMemberService;
    private final CurrentUserProvider currentUserProvider;

    public ProjectMemberController(ProjectMemberService projectMemberService,
                                   CurrentUserProvider currentUserProvider) {
        this.projectMemberService = projectMemberService;
        this.currentUserProvider = currentUserProvider;
    }

    @PostMapping
    public ApiResponse<ProjectMemberResponse> add(@PathVariable("projectId") Long projectId,
                                                  @Valid @RequestBody AddMemberRequest request) {
        return ApiResponse.ok(projectMemberService.add(projectId, request, currentUserProvider.require()));
    }

    @PutMapping("/{employeeId}")
    public ApiResponse<ProjectMemberResponse> changeRole(@PathVariable("projectId") Long projectId,
                                                         @PathVariable("employeeId") Long employeeId,
                                                         @Valid @RequestBody ChangeMemberRoleRequest request) {
        return ApiResponse.ok(projectMemberService.changeRole(projectId, employeeId, request,
                currentUserProvider.require()));
    }

    @DeleteMapping("/{employeeId}")
    public ApiResponse<Void> remove(@PathVariable("projectId") Long projectId,
                                    @PathVariable("employeeId") Long employeeId) {
        projectMemberService.remove(projectId, employeeId, currentUserProvider.require());
        return ApiResponse.ok("成员已移除（保留历史与审计记录）");
    }
}
