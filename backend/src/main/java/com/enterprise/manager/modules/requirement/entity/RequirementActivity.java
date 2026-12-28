package com.enterprise.manager.modules.requirement.entity;

import com.enterprise.manager.common.model.BaseEntity;
import com.enterprise.manager.modules.requirement.enums.ActivityType;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

/** 需求活动时间线：记录每次状态、负责人、工时、评论等变化，便于详情页追溯。 */
@Entity
@Table(name = "requirement_activities")
public class RequirementActivity extends BaseEntity {

    @Column(name = "requirement_id", nullable = false)
    private Long requirementId;

    @Column(name = "actor_id", nullable = false)
    private Long actorId;

    /** 分派或转派的接收人，保留后续转派前的执行关系。 */
    @Column(name = "assigned_to_id")
    private Long assignedToId;

    @Enumerated(EnumType.STRING)
    @Column(name = "activity_type", nullable = false, length = 32)
    private ActivityType activityType;

    @Enumerated(EnumType.STRING)
    @Column(name = "from_status", length = 24)
    private RequirementStatus fromStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "to_status", length = 24)
    private RequirementStatus toStatus;

    @Column(length = 1000)
    private String detail;

    protected RequirementActivity() {
    }

    public RequirementActivity(Long requirementId, Long actorId, ActivityType activityType,
                               RequirementStatus fromStatus, RequirementStatus toStatus, String detail) {
        this.requirementId = requirementId;
        this.actorId = actorId;
        this.activityType = activityType;
        this.fromStatus = fromStatus;
        this.toStatus = toStatus;
        this.detail = detail;
    }

    public Long getRequirementId() {
        return requirementId;
    }

    public Long getActorId() {
        return actorId;
    }

    public Long getAssignedToId() {
        return assignedToId;
    }

    public void setAssignedToId(Long assignedToId) {
        this.assignedToId = assignedToId;
    }

    public ActivityType getActivityType() {
        return activityType;
    }

    public RequirementStatus getFromStatus() {
        return fromStatus;
    }

    public RequirementStatus getToStatus() {
        return toStatus;
    }

    public String getDetail() {
        return detail;
    }
}
