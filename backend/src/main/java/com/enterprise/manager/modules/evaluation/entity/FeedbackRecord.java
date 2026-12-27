package com.enterprise.manager.modules.evaluation.entity;

import com.enterprise.manager.common.model.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/**
 * 提出人/业务负责人反馈：满意度、及时性（各 1-5 分），仅用于需求质量与协作改进，
 * 不与员工绩效或薪酬直接挂钩。每个需求仅可提交一次。
 */
@Entity
@Table(name = "feedback_records")
public class FeedbackRecord extends BaseEntity {

    @Column(name = "requirement_id", nullable = false)
    private Long requirementId;

    @Column(name = "requester_id", nullable = false)
    private Long requesterId;

    @Column(name = "satisfaction_score", nullable = false)
    private int satisfactionScore;

    @Column(name = "timeliness_score", nullable = false)
    private int timelinessScore;

    @Column(name = "comment_text", length = 1000)
    private String commentText;

    protected FeedbackRecord() {
    }

    public FeedbackRecord(Long requirementId, Long requesterId, int satisfactionScore, int timelinessScore,
                          String commentText) {
        this.requirementId = requirementId;
        this.requesterId = requesterId;
        this.satisfactionScore = satisfactionScore;
        this.timelinessScore = timelinessScore;
        this.commentText = commentText;
    }

    public Long getRequirementId() {
        return requirementId;
    }

    public Long getRequesterId() {
        return requesterId;
    }

    public int getSatisfactionScore() {
        return satisfactionScore;
    }

    public int getTimelinessScore() {
        return timelinessScore;
    }

    public String getCommentText() {
        return commentText;
    }
}
