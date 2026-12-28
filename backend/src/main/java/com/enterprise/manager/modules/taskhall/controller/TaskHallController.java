package com.enterprise.manager.modules.taskhall.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.modules.taskhall.dto.TaskHallCreateRequest;
import com.enterprise.manager.modules.taskhall.dto.TaskHallOverviewResponse;
import com.enterprise.manager.modules.taskhall.dto.TaskHallTaskResponse;
import com.enterprise.manager.modules.taskhall.service.TaskHallService;
import com.enterprise.manager.security.CurrentUserProvider;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/task-hall")
public class TaskHallController {

    private final TaskHallService taskHallService;
    private final CurrentUserProvider currentUserProvider;

    public TaskHallController(TaskHallService taskHallService, CurrentUserProvider currentUserProvider) {
        this.taskHallService = taskHallService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<TaskHallOverviewResponse> overview() {
        return ApiResponse.ok(taskHallService.overview(currentUserProvider.require()));
    }

    @GetMapping("/tasks/{id}")
    public ApiResponse<TaskHallTaskResponse> detail(@PathVariable("id") Long id) {
        return ApiResponse.ok(taskHallService.get(id, currentUserProvider.require()));
    }

    @PostMapping
    public ApiResponse<TaskHallTaskResponse> create(@Valid @RequestBody TaskHallCreateRequest request) {
        return ApiResponse.ok(taskHallService.create(request, currentUserProvider.require()));
    }

    @PostMapping("/tasks/{id}/claim")
    public ApiResponse<TaskHallTaskResponse> claim(@PathVariable("id") Long id) {
        return ApiResponse.ok(taskHallService.claim(id, currentUserProvider.require()));
    }
}