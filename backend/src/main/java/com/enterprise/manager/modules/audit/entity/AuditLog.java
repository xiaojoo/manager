package com.enterprise.manager.modules.audit.entity;

import com.enterprise.manager.common.model.BaseEntity;
import com.enterprise.manager.modules.audit.api.AuditEntry;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.time.Instant;

/** 审计日志：记录状态、负责人、成员、评分和权限等关键变更的操作者、时间、前后值与理由。 */
@Entity
@Table(name = "audit_logs")
public class AuditLog extends BaseEntity {

    @Column(name = "actor_id", nullable = false)
    private Long actorId;

    @Column(name = "actor_name", nullable = false, length = 80)
    private String actorName;

    @Column(nullable = false, length = 64)
    private String action;

    @Column(name = "resource_type", nullable = false, length = 40)
    private String resourceType;

    @Column(name = "resource_id", nullable = false)
    private Long resourceId;

    @Column(name = "project_id")
    private Long projectId;

    @Column(nullable = false, length = 400)
    private String summary;

    @Column(name = "before_data", length = 2000)
    private String beforeData;

    @Column(name = "after_data", length = 2000)
    private String afterData;

    @Column(length = 500)
    private String reason;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    protected AuditLog() {
    }

    public static AuditLog from(AuditEntry entry) {
        AuditLog log = new AuditLog();
        log.actorId = entry.actorId();
        log.actorName = entry.actorName() == null ? "未知" : entry.actorName();
        log.action = entry.action();
        log.resourceType = entry.resourceType();
        log.resourceId = entry.resourceId();
        log.projectId = entry.projectId();
        log.summary = entry.summary();
        log.beforeData = entry.beforeData();
        log.afterData = entry.afterData();
        log.reason = entry.reason();
        log.occurredAt = Instant.now();
        return log;
    }

    public Long getActorId() {
        return actorId;
    }

    public String getActorName() {
        return actorName;
    }

    public String getAction() {
        return action;
    }

    public String getResourceType() {
        return resourceType;
    }

    public Long getResourceId() {
        return resourceId;
    }

    public Long getProjectId() {
        return projectId;
    }

    public String getSummary() {
        return summary;
    }

    public String getBeforeData() {
        return beforeData;
    }

    public String getAfterData() {
        return afterData;
    }

    public String getReason() {
        return reason;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }
}
