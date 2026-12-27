package com.enterprise.manager.modules.notification.dto;

/** Outbox 事件 {@code discourse.group.sync} 的载荷：把项目成员变更同步为 Discourse 项目群组成员变更。 */
public record DiscourseGroupSyncPayload(
        Long projectId,
        String projectCode,
        String projectName,
        Long employeeId,
        String employeeNo,
        String role,
        String changeType) {
}
