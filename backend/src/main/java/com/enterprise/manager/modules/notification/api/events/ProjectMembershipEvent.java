package com.enterprise.manager.modules.notification.api.events;

/** 项目成员变更事件：用于触发论坛群组同步（Outbox）与审计联动。 */
public record ProjectMembershipEvent(
        Long projectId,
        String projectCode,
        String projectName,
        Long employeeId,
        String employeeNo,
        Long operatorId,
        String role,
        String changeType) {
}
