package com.enterprise.manager.modules.notification.api.events;

import java.util.Set;

/** 需求生命周期事件：通知模块据此生成站内通知与 Outbox 事件，不反向依赖需求模块。 */
public record RequirementLifecycleEvent(
        RequirementLifecycleType type,
        Long requirementId,
        Long projectId,
        String title,
        Long actorId,
        String actorName,
        Set<Long> recipientIds,
        String detail) {

    public RequirementLifecycleEvent {
        recipientIds = recipientIds == null ? Set.of() : Set.copyOf(recipientIds);
    }
}
