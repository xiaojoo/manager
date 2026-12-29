package com.enterprise.manager.modules.taskhall.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.modules.taskhall.dto.TaskHallApproveRequest;
import com.enterprise.manager.modules.taskhall.dto.TaskHallCommentRequest;
import com.enterprise.manager.modules.taskhall.dto.TaskHallCommentStatusRequest;
import com.enterprise.manager.modules.taskhall.dto.TaskHallCreateRequest;
import com.enterprise.manager.modules.taskhall.dto.TaskHallOverviewResponse;
import com.enterprise.manager.modules.taskhall.dto.TaskHallRejectRequest;
import com.enterprise.manager.modules.taskhall.dto.TaskHallSubmitRequest;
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

    @PostMapping("/tasks/{id}/submit")
    public ApiResponse<TaskHallTaskResponse> submit(@PathVariable("id") Long id,
                                                    @Valid @RequestBody TaskHallSubmitRequest request) {
        return ApiResponse.ok(taskHallService.submit(id, request, currentUserProvider.require()));
    }

    @PostMapping("/tasks/{id}/append")
    public ApiResponse<TaskHallTaskResponse> appendDelivery(@PathVariable("id") Long id,
                                                            @Valid @RequestBody TaskHallSubmitRequest request) {
        return ApiResponse.ok(taskHallService.appendDelivery(id, request, currentUserProvider.require()));
    }

    @PostMapping("/tasks/{id}/comments")
    public ApiResponse<TaskHallTaskResponse> addComment(@PathVariable("id") Long id,
                                                        @Valid @RequestBody TaskHallCommentRequest request) {
        return ApiResponse.ok(taskHallService.addComment(id, request, currentUserProvider.require()));
    }

    @PostMapping("/tasks/{id}/comments/status")
    public ApiResponse<TaskHallTaskResponse> setCommentsClosed(
            @PathVariable("id") Long id,
            @Valid @RequestBody TaskHallCommentStatusRequest request) {
        return ApiResponse.ok(taskHallService.setCommentsClosed(id, request, currentUserProvider.require()));
    }

    @PostMapping("/tasks/{id}/approve")
    public ApiResponse<TaskHallTaskResponse> approve(@PathVariable("id") Long id,
                                                     @Valid @RequestBody TaskHallApproveRequest request) {
        return ApiResponse.ok(taskHallService.approve(id, request, currentUserProvider.require()));
    }

    @PostMapping("/tasks/{id}/reject")
    public ApiResponse<TaskHallTaskResponse> reject(@PathVariable("id") Long id,
                                                    @Valid @RequestBody TaskHallRejectRequest request) {
        return ApiResponse.ok(taskHallService.reject(id, request, currentUserProvider.require()));
    }

    @PostMapping("/tasks/{id}/close")
    public ApiResponse<TaskHallTaskResponse> close(@PathVariable("id") Long id) {
        return ApiResponse.ok(taskHallService.close(id, currentUserProvider.require()));
    }
}