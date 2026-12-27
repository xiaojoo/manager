package com.enterprise.manager.modules.evaluation.entity;

import com.enterprise.manager.common.model.BaseEntity;
import com.enterprise.manager.modules.evaluation.enums.AcceptanceConclusion;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import java.math.BigDecimal;

/** 验收记录：每轮验收保存当时的清单完成百分比快照与验收质量评分（返工后再次验收会新增一轮）。 */
@Entity
@Table(name = "acceptance_records")
public class AcceptanceRecord extends BaseEntity {

    @Column(name = "requirement_id", nullable = false)
    private Long requirementId;

    @Column(name = "reviewer_id", nullable = false)
    private Long reviewerId;

    @Column(name = "review_round", nullable = false)
    private int reviewRound;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private AcceptanceConclusion conclusion;

    @Column(name = "quality_score", nullable = false)
    private int qualityScore;

    @Column(name = "completion_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal completionPercent;

    @Column(name = "comment_text", length = 1000)
    private String commentText;

    protected AcceptanceRecord() {
    }

    public AcceptanceRecord(Long requirementId, Long reviewerId, int reviewRound, AcceptanceConclusion conclusion,
                            int qualityScore, BigDecimal completionPercent, String commentText) {
        this.requirementId = requirementId;
        this.reviewerId = reviewerId;
        this.reviewRound = reviewRound;
        this.conclusion = conclusion;
        this.qualityScore = qualityScore;
        this.completionPercent = completionPercent;
        this.commentText = commentText;
    }

    public Long getRequirementId() {
        return requirementId;
    }

    public Long getReviewerId() {
        return reviewerId;
    }

    public int getReviewRound() {
        return reviewRound;
    }

    public AcceptanceConclusion getConclusion() {
        return conclusion;
    }

    public int getQualityScore() {
        return qualityScore;
    }

    public BigDecimal getCompletionPercent() {
        return completionPercent;
    }

    public String getCommentText() {
        return commentText;
    }
}
