package com.enterprise.manager.modules.notification.api.events;

/** 需求生命周期事件类型（模块间通过 Spring 事件解耦：需求模块发布，通知模块监听）。 */
public enum RequirementLifecycleType {
    SUBMITTED,
    WITHDRAWN,
    TRIAGE_STARTED,
    ACCEPTED_FOR_POOL,
    ASSIGNED,
    REJECTED,
    CLAIMED,
    STARTED,
    HELD,
    RESUMED,
    SUBMITTED_FOR_ACCEPTANCE,
    ACCEPTED_DONE,
    RETURNED_FOR_REWORK,
    AI_EVALUATED,
    REOPENED,
    CANCELLED,
    TRANSFERRED
}
