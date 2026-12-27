package com.enterprise.manager.modules.notification.service;

import com.enterprise.manager.modules.notification.api.events.ProjectMembershipEvent;
import com.enterprise.manager.modules.notification.api.events.RequirementLifecycleEvent;
import com.enterprise.manager.modules.notification.dto.DiscourseGroupSyncPayload;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * 领域事件监听器：同步执行在发布方事务内。
 * <ul>
 *   <li>需求生命周期事件 → 站内通知（与业务同事务落库）；</li>
 *   <li>项目成员事件 → Outbox 事件 {@code discourse.group.sync}（与业务同事务落库，由调度器异步投递）。</li>
 * </ul>
 */
@Component
public class NotificationEventListener {

    private final NotificationService notificationService;
    private final OutboxService outboxService;

    public NotificationEventListener(NotificationService notificationService, OutboxService outboxService) {
        this.notificationService = notificationService;
        this.outboxService = outboxService;
    }

    @EventListener
    public void onRequirementLifecycle(RequirementLifecycleEvent event) {
        notificationService.notifyRecipients(event);
    }

    @EventListener
    public void onProjectMembership(ProjectMembershipEvent event) {
        if (event.employeeNo() == null || event.projectCode() == null) {
            return;
        }
        DiscourseGroupSyncPayload payload = new DiscourseGroupSyncPayload(
                event.projectId(), event.projectCode(), event.projectName(), event.employeeId(),
                event.employeeNo(), event.role(), event.changeType());
        outboxService.enqueue("PROJECT", event.projectId(), OutboxDispatcher.EVENT_DISCOURSE_GROUP_SYNC, payload);
    }
}
