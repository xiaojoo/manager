package com.enterprise.manager.modules.notification.dto;

import com.enterprise.manager.modules.notification.entity.OutboxEvent;
import com.enterprise.manager.modules.notification.enums.OutboxStatus;

import java.time.Instant;

public record OutboxEventResponse(
        Long id,
        String aggregateType,
        Long aggregateId,
        String eventType,
        String payload,
        OutboxStatus status,
        int attempts,
        Instant availableAt,
        Instant processedAt,
        String lastError,
        Instant createdAt,
        Instant updatedAt) {

    public static OutboxEventResponse from(OutboxEvent e) {
        return new OutboxEventResponse(e.getId(), e.getAggregateType(), e.getAggregateId(), e.getEventType(),
                e.getPayload(), e.getStatus(), e.getAttempts(), e.getAvailableAt(), e.getProcessedAt(),
                e.getLastError(), e.getCreatedAt(), e.getUpdatedAt());
    }
}
