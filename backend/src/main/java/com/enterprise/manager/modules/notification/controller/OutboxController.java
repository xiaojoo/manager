package com.enterprise.manager.modules.notification.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.common.api.PageResult;
import com.enterprise.manager.modules.notification.dto.OutboxEventResponse;
import com.enterprise.manager.modules.notification.enums.OutboxStatus;
import com.enterprise.manager.modules.notification.service.OutboxService;
import com.enterprise.manager.security.CurrentUserProvider;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 平台运维接口：Outbox 事件查看与失败重试（仅平台管理员）。 */
@RestController
@RequestMapping("/api/admin/outbox")
public class OutboxController {

    private final OutboxService outboxService;
    private final CurrentUserProvider currentUserProvider;

    public OutboxController(OutboxService outboxService, CurrentUserProvider currentUserProvider) {
        this.outboxService = outboxService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<PageResult<OutboxEventResponse>> search(
            @RequestParam(name = "status", required = false) OutboxStatus status,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "20") int size) {
        return ApiResponse.ok(outboxService.search(currentUserProvider.require(), status, page, size));
    }

    @PostMapping("/{id}/retry")
    public ApiResponse<OutboxEventResponse> retry(@PathVariable("id") Long id) {
        return ApiResponse.ok("事件已重置为待投递", outboxService.retry(id, currentUserProvider.require()));
    }
}
