package com.enterprise.manager.modules.evaluation.entity;

import com.enterprise.manager.common.model.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.math.BigDecimal;

/**
 * 实施前评估：业务价值、紧急度、工作量估算。
 * 与“实施中进度（加权验收清单）”“完成后验收质量”“提出人反馈”分开存储，互不覆盖。
 */
@Entity
@Table(name = "requirement_evaluations")
public class RequirementEvaluation extends BaseEntity {

    @Column(name = "requirement_id", nullable = false)
    private Long requirementId;

    @Column(name = "business_value", nullable = false)
    private int businessValue;

    @Column(nullable = false)
    private int urgency;

    @Column(name = "effort_days", nullable = false, precision = 6, scale = 2)
    private BigDecimal effortDays;

    @Column(name = "created_by", nullable = false)
    private Long createdBy;

    protected RequirementEvaluation() {
    }

    public RequirementEvaluation(Long requirementId, int businessValue, int urgency, BigDecimal effortDays,
                                 Long createdBy) {
        this.requirementId = requirementId;
        this.businessValue = businessValue;
        this.urgency = urgency;
        this.effortDays = effortDays;
        this.createdBy = createdBy;
    }

    public void update(int businessValue, int urgency, BigDecimal effortDays) {
        this.businessValue = businessValue;
        this.urgency = urgency;
        this.effortDays = effortDays;
    }

    public Long getRequirementId() {
        return requirementId;
    }

    public int getBusinessValue() {
        return businessValue;
    }

    public int getUrgency() {
        return urgency;
    }

    public BigDecimal getEffortDays() {
        return effortDays;
    }

    public Long getCreatedBy() {
        return createdBy;
    }
}
