package com.enterprise.manager.modules.requirement.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.common.api.PageResult;
import com.enterprise.manager.modules.requirement.dto.AssignRequirementRequest;
import com.enterprise.manager.modules.requirement.dto.CreateCommentRequest;
import com.enterprise.manager.modules.requirement.dto.CreateRequirementRequest;
import com.enterprise.manager.modules.requirement.dto.LogProgressRequest;
import com.enterprise.manager.modules.requirement.dto.ReasonRequest;
import com.enterprise.manager.modules.requirement.dto.RequirementActivityResponse;
import com.enterprise.manager.modules.requirement.dto.RequirementClaimRequest;
import com.enterprise.manager.modules.requirement.dto.RequirementCommentResponse;
import com.enterprise.manager.modules.requirement.dto.RequirementDetailResponse;
import com.enterprise.manager.modules.requirement.dto.RequirementManualCloseRequest;
import com.enterprise.manager.modules.requirement.dto.RequirementSubmitAcceptanceRequest;
import com.enterprise.manager.modules.requirement.dto.RequirementSummaryResponse;
import com.enterprise.manager.modules.requirement.dto.TransferRequirementRequest;
import com.enterprise.manager.modules.requirement.dto.UpdateRequirementRequest;
import com.enterprise.manager.modules.requirement.enums.RequirementPriority;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.modules.requirement.service.RequirementService;
import com.enterprise.manager.security.CurrentUserProvider;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** 需求接口（MVC 的 Controller 层：只做参数绑定与响应包装，业务规则全部在服务层）。 */
@RestController
@RequestMapping("/api/requirements")
public class RequirementController {

    private final RequirementService requirementService;
    private final CurrentUserProvider currentUserProvider;

    public RequirementController(RequirementService requirementService, CurrentUserProvider currentUserProvider) {
        this.requirementService = requirementService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<PageResult<RequirementSummaryResponse>> search(
            @RequestHeader(value = "X-View-User", required = false) String viewUserNo,
            @RequestParam(name = "projectId", required = false) Long projectId,
            @RequestParam(name = "statuses", required = false) List<RequirementStatus> statuses,
            @RequestParam(name = "priority", required = false) RequirementPriority priority,
            @RequestParam(name = "assigneeId", required = false) Long assigneeId,
            @RequestParam(name = "requesterId", required = false) Long requesterId,
            @RequestParam(name = "keyword", required = false) String keyword,
            @RequestParam(name = "overdue", required = false) Boolean overdue,
            @RequestParam(name = "unassigned", required = false) Boolean unassigned,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "20") int size,
            @RequestParam(name = "sort", defaultValue = "createdAt,desc") String sort) {
        return ApiResponse.ok(requirementService.search(currentUserProvider.require(), viewUserNo, projectId, statuses,
                priority, assigneeId, requesterId, keyword, overdue, unassigned, page, size, sort));
    }

    @PostMapping
    public ApiResponse<RequirementDetailResponse> create(@Valid @RequestBody CreateRequirementRequest request) {
        return ApiResponse.ok("需求草稿已创建", requirementService.create(request, currentUserProvider.require()));
    }

    @GetMapping("/{id}")
    public ApiResponse<RequirementDetailResponse> get(
            @PathVariable("id") Long id,
            @RequestHeader(value = "X-View-User", required = false) String viewUserNo) {
        return ApiResponse.ok(requirementService.get(id, viewUserNo, currentUserProvider.require()));
    }

    @PutMapping("/{id}")
    public ApiResponse<RequirementDetailResponse> update(@PathVariable("id") Long id,
                                                         @Valid @RequestBody UpdateRequirementRequest request) {
        return ApiResponse.ok("需求已更新", requirementService.update(id, request, currentUserProvider.require()));
    }

    @PostMapping("/{id}/submit")
    public ApiResponse<RequirementDetailResponse> submit(@PathVariable("id") Long id) {
        return ApiResponse.ok("需求已提交，等待分诊", requirementService.submit(id, currentUserProvider.require()));
    }

    @PostMapping("/{id}/withdraw")
    public ApiResponse<RequirementDetailResponse> withdraw(@PathVariable("id") Long id) {
        return ApiResponse.ok("需求已撤回为草稿", requirementService.withdraw(id, currentUserProvider.require()));
    }

    @PostMapping("/{id}/triage")
    public ApiResponse<RequirementDetailResponse> startTriage(@PathVariable("id") Long id) {
        return ApiResponse.ok("已开始分诊", requirementService.startTriage(id, currentUserProvider.require()));
    }

    @PostMapping("/{id}/accept-pool")
    public ApiResponse<RequirementDetailResponse> acceptPool(@PathVariable("id") Long id) {
        return ApiResponse.ok("需求已进入待领取/待分配", requirementService.acceptPool(id, currentUserProvider.require()));
    }

    @PostMapping("/{id}/reject")
    public ApiResponse<RequirementDetailResponse> reject(@PathVariable("id") Long id,
                                                         @Valid @RequestBody(required = false) ReasonRequest request) {
        return ApiResponse.ok("需求已拒绝", requirementService.reject(id, request, currentUserProvider.require()));
    }

    @PostMapping("/{id}/hold")
    public ApiResponse<RequirementDetailResponse> hold(@PathVariable("id") Long id,
                                                       @Valid @RequestBody(required = false) ReasonRequest request) {
        return ApiResponse.ok("需求已挂起", requirementService.hold(id, request, currentUserProvider.require()));
    }

    @PostMapping("/{id}/resume")
    public ApiResponse<RequirementDetailResponse> resume(@PathVariable("id") Long id) {
        return ApiResponse.ok("需求已恢复", requirementService.resume(id, currentUserProvider.require()));
    }

    @PostMapping("/{id}/claim")
    public ApiResponse<RequirementDetailResponse> claim(
            @PathVariable("id") Long id,
            @RequestBody(required = false) RequirementClaimRequest request) {
        return ApiResponse.ok("领取成功", requirementService.claim(id, request, currentUserProvider.require()));
    }

    @PostMapping("/{id}/assign")
    public ApiResponse<RequirementDetailResponse> assign(@PathVariable("id") Long id,
                                                         @Valid @RequestBody AssignRequirementRequest request) {
        return ApiResponse.ok("需求已分派", requirementService.assign(id, request, currentUserProvider.require()));
    }

    @PostMapping("/{id}/progress")
    public ApiResponse<RequirementDetailResponse> logProgress(@PathVariable("id") Long id,
                                                              @Valid @RequestBody LogProgressRequest request) {
        return ApiResponse.ok("工时已登记", requirementService.logProgress(id, request, currentUserProvider.require()));
    }

    @PostMapping("/{id}/submit-acceptance")
    public ApiResponse<RequirementDetailResponse> submitAcceptance(
            @PathVariable("id") Long id,
            @Valid @RequestBody(required = false) RequirementSubmitAcceptanceRequest request) {
        return ApiResponse.ok("已提交验收", requirementService.submitAcceptance(id, request, currentUserProvider.require()));
    }

    @PostMapping("/{id}/confirm-ai-complete")
    public ApiResponse<RequirementDetailResponse> confirmAiComplete(@PathVariable("id") Long id) {
        return ApiResponse.ok("已确认 AI 评估结果并结单",
                requirementService.confirmAiComplete(id, currentUserProvider.require()));
    }

    @PostMapping("/{id}/manual-close")
    public ApiResponse<RequirementDetailResponse> manualClose(
            @PathVariable("id") Long id,
            @Valid @RequestBody(required = false) RequirementManualCloseRequest request) {
        return ApiResponse.ok("需求已主动关闭",
                requirementService.manualClose(id, request, currentUserProvider.require()));
    }

    @PostMapping("/{id}/reopen")
    public ApiResponse<RequirementDetailResponse> reopen(@PathVariable("id") Long id,
                                                         @Valid @RequestBody(required = false) ReasonRequest request) {
        return ApiResponse.ok("需求已重新打开", requirementService.reopen(id, request, currentUserProvider.require()));
    }

    @PostMapping("/{id}/cancel")
    public ApiResponse<RequirementDetailResponse> cancel(@PathVariable("id") Long id,
                                                         @Valid @RequestBody(required = false) ReasonRequest request) {
        return ApiResponse.ok("需求已取消", requirementService.cancel(id, request, currentUserProvider.require()));
    }

    @PostMapping("/{id}/transfer")
    public ApiResponse<RequirementDetailResponse> transfer(@PathVariable("id") Long id,
                                                           @Valid @RequestBody TransferRequirementRequest request) {
        return ApiResponse.ok("需求已转派", requirementService.transfer(id, request, currentUserProvider.require()));
    }

    @GetMapping("/{id}/comments")
    public ApiResponse<List<RequirementCommentResponse>> comments(
            @PathVariable("id") Long id,
            @RequestHeader(value = "X-View-User", required = false) String viewUserNo) {
        return ApiResponse.ok(requirementService.listComments(id, viewUserNo, currentUserProvider.require()));
    }

    @PostMapping("/{id}/comments")
    public ApiResponse<RequirementCommentResponse> addComment(@PathVariable("id") Long id,
                                                              @Valid @RequestBody CreateCommentRequest request) {
        return ApiResponse.ok("评论已发布", requirementService.addComment(id, request, currentUserProvider.require()));
    }

    @GetMapping("/{id}/activities")
    public ApiResponse<List<RequirementActivityResponse>> activities(
            @PathVariable("id") Long id,
            @RequestHeader(value = "X-View-User", required = false) String viewUserNo) {
        return ApiResponse.ok(requirementService.listActivities(id, viewUserNo, currentUserProvider.require()));
    }
}
