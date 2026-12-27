package com.enterprise.manager.modules.project.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.modules.project.dto.CreateProjectRequest;
import com.enterprise.manager.modules.project.dto.ProjectDetailResponse;
import com.enterprise.manager.modules.project.dto.ProjectResponse;
import com.enterprise.manager.modules.project.dto.UpdateProjectRequest;
import com.enterprise.manager.modules.project.service.ProjectService;
import com.enterprise.manager.security.CurrentUserProvider;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/projects")
public class ProjectController {

    private final ProjectService projectService;
    private final CurrentUserProvider currentUserProvider;

    public ProjectController(ProjectService projectService, CurrentUserProvider currentUserProvider) {
        this.projectService = projectService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<List<ProjectResponse>> list() {
        return ApiResponse.ok(projectService.list(currentUserProvider.require()));
    }

    @PostMapping
    public ApiResponse<ProjectDetailResponse> create(@Valid @RequestBody CreateProjectRequest request) {
        return ApiResponse.ok(projectService.create(request, currentUserProvider.require()));
    }

    @GetMapping("/{projectId}")
    public ApiResponse<ProjectDetailResponse> get(@PathVariable("projectId") Long projectId) {
        return ApiResponse.ok(projectService.get(projectId, currentUserProvider.require()));
    }

    @PutMapping("/{projectId}")
    public ApiResponse<ProjectDetailResponse> update(@PathVariable("projectId") Long projectId,
                                                     @Valid @RequestBody UpdateProjectRequest request) {
        return ApiResponse.ok(projectService.update(projectId, request, currentUserProvider.require()));
    }
}
