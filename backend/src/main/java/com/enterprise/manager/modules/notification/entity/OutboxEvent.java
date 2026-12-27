package com.enterprise.manager.modules.notification.entity;

import com.enterprise.manager.common.model.BaseEntity;
import com.enterprise.manager.modules.notification.enums.OutboxStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * Outbox 事件表：业务事务内与业务数据一起写入待投递事件，后台调度器异步投递并支持指数退避重试，
 * 首期以数据库 Outbox 实现可靠异步，不引入消息中间件。
 */
@Entity
@Table(name = "outbox_events")
public class OutboxEvent extends BaseEntity {

    @Column(name = "aggregate_type", nullable = false, length = 40)
    private String aggregateType;

    @Column(name = "aggregate_id", nullable = false)
    private Long aggregateId;

    @Column(name = "event_type", nullable = false, length = 64)
    private String eventType;

    @Column(nullable = false, length = 4000)
    private String payload;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private OutboxStatus status;

    @Column(nullable = false)
    private int attempts;

    @Column(name = "available_at", nullable = false)
    private Instant availableAt;

    @Column(name = "processed_at")
    private Instant processedAt;

    @Column(name = "last_error", length = 500)
    private String lastError;

    protected OutboxEvent() {
    }

    public OutboxEvent(String aggregateType, Long aggregateId, String eventType, String payload, Instant availableAt) {
        this.aggregateType = aggregateType;
        this.aggregateId = aggregateId;
        this.eventType = eventType;
        this.payload = payload;
        this.status = OutboxStatus.PENDING;
        this.attempts = 0;
        this.availableAt = availableAt;
    }

    public void markSent(Instant now) {
        this.status = OutboxStatus.SENT;
        this.processedAt = now;
        this.lastError = null;
    }

    public void markFailed(String error, int maxAttempts, Instant now) {
        this.attempts = this.attempts + 1;
        this.lastError = abbreviate(error, 500);
        if (this.attempts >= Math.max(maxAttempts, 1)) {
            this.status = OutboxStatus.FAILED;
        } else {
            this.status = OutboxStatus.PENDING;
            this.availableAt = now.plusSeconds(15L * this.attempts);
        }
    }

    public void resetForRetry(Instant now) {
        this.status = OutboxStatus.PENDING;
        this.attempts = 0;
        this.availableAt = now;
        this.processedAt = null;
        this.lastError = null;
    }

    private static String abbreviate(String value, int max) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() <= max ? trimmed : trimmed.substring(0, max - 1) + "…";
    }

    public String getAggregateType() {
        return aggregateType;
    }

    public Long getAggregateId() {
        return aggregateId;
    }

    public String getEventType() {
        return eventType;
    }

    public String getPayload() {
        return payload;
    }

    public OutboxStatus getStatus() {
        return status;
    }

    public int getAttempts() {
        return attempts;
    }

    public Instant getAvailableAt() {
        return availableAt;
    }

    public Instant getProcessedAt() {
        return processedAt;
    }

    public String getLastError() {
        return lastError;
    }
}
