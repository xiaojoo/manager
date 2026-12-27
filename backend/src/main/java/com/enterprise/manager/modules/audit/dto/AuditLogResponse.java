package com.enterprise.manager.modules.audit.dto;

import com.enterprise.manager.modules.audit.entity.AuditLog;

import java.time.Instant;

public record AuditLogResponse(
        Long id,
        Long actorId,
        String actorName,
        String action,
        String resourceType,
        Long resourceId,
        Long projectId,
        String summary,
        String beforeData,
        String afterData,
        String reason,
        Instant occurredAt) {

    public static AuditLogResponse from(AuditLog log) {
        return new AuditLogResponse(log.getId(), log.getActorId(), log.getActorName(), log.getAction(),
                log.getResourceType(), log.getResourceId(), log.getProjectId(), log.getSummary(),
                log.getBeforeData(), log.getAfterData(), log.getReason(), log.getOccurredAt());
    }
}
