package com.enterprise.manager.modules.topology.entity;

import com.enterprise.manager.common.model.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "hr_workflow_events")
public class HrWorkflowEvent extends BaseEntity {

    @Column(name = "employee_id", nullable = false)
    private Long employeeId;

    @Column(name = "event_type", nullable = false, length = 32)
    private String eventType;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(length = 1000)
    private String detail;

    @Column(nullable = false, length = 24)
    private String status;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    protected HrWorkflowEvent() {
    }

    public HrWorkflowEvent(Long employeeId, String eventType, String title, String detail, String status,
                           Instant occurredAt) {
        this.employeeId = employeeId;
        this.eventType = eventType;
        this.title = title;
        this.detail = detail;
        this.status = status;
        this.occurredAt = occurredAt;
    }

    public Long getEmployeeId() { return employeeId; }
    public String getEventType() { return eventType; }
    public String getTitle() { return title; }
    public String getDetail() { return detail; }
    public String getStatus() { return status; }
    public Instant getOccurredAt() { return occurredAt; }
}
