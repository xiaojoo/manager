package com.enterprise.manager.modules.notification.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.common.api.PageResult;
import com.enterprise.manager.modules.notification.dto.NotificationResponse;
import com.enterprise.manager.modules.notification.dto.UnreadCountResponse;
import com.enterprise.manager.modules.notification.service.NotificationService;
import com.enterprise.manager.security.CurrentUserProvider;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService notificationService;
    private final CurrentUserProvider currentUserProvider;

    public NotificationController(NotificationService notificationService,
                                  CurrentUserProvider currentUserProvider) {
        this.notificationService = notificationService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<PageResult<NotificationResponse>> list(
            @RequestParam(name = "unreadOnly", defaultValue = "false") boolean unreadOnly,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "20") int size) {
        return ApiResponse.ok(notificationService.list(currentUserProvider.require(), unreadOnly, page, size));
    }

    @GetMapping("/unread-count")
    public ApiResponse<UnreadCountResponse> unreadCount() {
        return ApiResponse.ok(new UnreadCountResponse(notificationService.unreadCount(currentUserProvider.require())));
    }

    @PostMapping("/{id}/read")
    public ApiResponse<NotificationResponse> markRead(@PathVariable("id") Long id) {
        return ApiResponse.ok(notificationService.markRead(id, currentUserProvider.require()));
    }

    @PostMapping("/read-all")
    public ApiResponse<Void> markAllRead() {
        int changed = notificationService.markAllRead(currentUserProvider.require());
        return ApiResponse.ok("已将 " + changed + " 条通知标为已读");
    }
}
