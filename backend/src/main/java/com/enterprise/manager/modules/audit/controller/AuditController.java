package com.enterprise.manager.modules.audit.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.common.api.PageResult;
import com.enterprise.manager.modules.audit.dto.AuditLogResponse;
import com.enterprise.manager.modules.audit.service.AuditService;
import com.enterprise.manager.security.CurrentUserProvider;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 审计日志查询（MVC 的 Controller 层：只做参数接收、调用服务、包装响应）。 */
@RestController
@RequestMapping("/api/audit-logs")
public class AuditController {

    private final AuditService auditService;
    private final CurrentUserProvider currentUserProvider;

    public AuditController(AuditService auditService, CurrentUserProvider currentUserProvider) {
        this.auditService = auditService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<PageResult<AuditLogResponse>> search(
            @RequestParam(name = "resourceType", required = false) String resourceType,
            @RequestParam(name = "resourceId", required = false) Long resourceId,
            @RequestParam(name = "projectId", required = false) Long projectId,
            @RequestParam(name = "actorId", required = false) Long actorId,
            @RequestParam(name = "action", required = false) String action,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "20") int size) {
        return ApiResponse.ok(auditService.search(currentUserProvider.require(), resourceType, resourceId,
                projectId, actorId, action, page, size));
    }
}
