package com.enterprise.manager.modules.project.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.modules.project.dto.AddProjectGroupMemberRequest;
import com.enterprise.manager.modules.project.dto.CreateProjectGroupRequest;
import com.enterprise.manager.modules.project.dto.ProjectGroupResponse;
import com.enterprise.manager.modules.project.dto.UpdateProjectGroupRequest;
import com.enterprise.manager.modules.project.service.ProjectGroupService;
import com.enterprise.manager.security.CurrentUserProvider;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/project-groups")
public class ProjectGroupController {

    private final ProjectGroupService projectGroupService;
    private final CurrentUserProvider currentUserProvider;

    public ProjectGroupController(ProjectGroupService projectGroupService, CurrentUserProvider currentUserProvider) {
        this.projectGroupService = projectGroupService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<List<ProjectGroupResponse>> list() {
        currentUserProvider.require();
        return ApiResponse.ok(projectGroupService.list());
    }

    @PostMapping
    public ApiResponse<ProjectGroupResponse> create(@Valid @RequestBody CreateProjectGroupRequest request) {
        return ApiResponse.ok(projectGroupService.create(request, currentUserProvider.require()));
    }

    @PutMapping("/{id}")
    public ApiResponse<ProjectGroupResponse> update(@PathVariable("id") Long id,
                                                    @Valid @RequestBody UpdateProjectGroupRequest request) {
        return ApiResponse.ok(projectGroupService.update(id, request, currentUserProvider.require()));
    }

    @PostMapping("/{id}/members")
    public ApiResponse<ProjectGroupResponse> addMember(@PathVariable("id") Long id,
                                                       @Valid @RequestBody AddProjectGroupMemberRequest request) {
        return ApiResponse.ok(projectGroupService.addMember(id, request, currentUserProvider.require()));
    }

    @DeleteMapping("/{id}/members/{employeeId}")
    public ApiResponse<ProjectGroupResponse> removeMember(@PathVariable("id") Long id,
                                                          @PathVariable("employeeId") Long employeeId) {
        return ApiResponse.ok(projectGroupService.removeMember(id, employeeId, currentUserProvider.require()));
    }
}
