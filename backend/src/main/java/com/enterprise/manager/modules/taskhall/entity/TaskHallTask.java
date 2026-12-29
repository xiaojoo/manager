package com.enterprise.manager.modules.taskhall.entity;

import com.enterprise.manager.common.model.BaseEntity;
import com.enterprise.manager.modules.taskhall.enums.TaskCategory;
import com.enterprise.manager.modules.taskhall.enums.TaskRarity;
import com.enterprise.manager.modules.taskhall.enums.TaskStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;

/** 任务大厅悬赏任务：独立于需求收件箱，由员工自愿接榜。 */
@Entity
@Table(name = "task_hall_tasks")
public class TaskHallTask extends BaseEntity {

    @Column(nullable = false, length = 120)
    private String title;

    @Column(nullable = false, length = 240)
    private String summary;

    @Column(nullable = false, length = 2000)
    private String description;

    /** 任务要求，按行拆分存储。 */
    @Column(nullable = false, length = 2000)
    private String requirements;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private TaskCategory category;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private TaskRarity rarity;

    @Column(name = "reward_points", nullable = false)
    private int rewardPoints;

    @Column(name = "reward_title", length = 64)
    private String rewardTitle;

    @Column(nullable = false)
    private LocalDate deadline;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private TaskStatus status;

    @Column(name = "issuer_name", nullable = false, length = 64)
    private String issuerName;

    @Column(name = "issuer_id")
    private Long issuerId;

    @Column(name = "claimer_id")
    private Long claimerId;

    @Column(name = "claimer_name", length = 80)
    private String claimerName;

    @Column(name = "claimed_at")
    private Instant claimedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "submission_note", length = 10000)
    private String submissionNote;

    @Column(name = "submitted_at")
    private Instant submittedAt;

    @Column(name = "comments_closed", nullable = false)
    private boolean commentsClosed;

    @Column(name = "review_note", length = 1000)
    private String reviewNote;

    @Column(name = "review_score")
    private Integer reviewScore;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    @Column(name = "closed_at")
    private Instant closedAt;

    protected TaskHallTask() {
    }

    public TaskHallTask(String title, String summary, String description, String requirements, TaskCategory category,
                        TaskRarity rarity, int rewardPoints, String rewardTitle, LocalDate deadline, TaskStatus status,
                        String issuerName, Long claimerId, String claimerName, Instant claimedAt, Instant completedAt) {
        this(title, summary, description, requirements, category, rarity, rewardPoints, rewardTitle, deadline, status,
                issuerName, claimerId, claimerName, claimedAt, completedAt, null);
    }

    public TaskHallTask(String title, String summary, String description, String requirements, TaskCategory category,
                        TaskRarity rarity, int rewardPoints, String rewardTitle, LocalDate deadline, TaskStatus status,
                        String issuerName, Long claimerId, String claimerName, Instant claimedAt, Instant completedAt,
                        Long issuerId) {
        this.title = title;
        this.summary = summary;
        this.description = description;
        this.requirements = requirements;
        this.category = category;
        this.rarity = rarity;
        this.rewardPoints = rewardPoints;
        this.rewardTitle = rewardTitle;
        this.deadline = deadline;
        this.status = status;
        this.issuerName = issuerName;
        this.claimerId = claimerId;
        this.claimerName = claimerName;
        this.claimedAt = claimedAt;
        this.completedAt = completedAt;
        this.issuerId = issuerId;
    }

    public String getTitle() {
        return title;
    }

    public String getSummary() {
        return summary;
    }

    public String getDescription() {
        return description;
    }

    public String getRequirements() {
        return requirements;
    }

    public TaskCategory getCategory() {
        return category;
    }

    public TaskRarity getRarity() {
        return rarity;
    }

    public int getRewardPoints() {
        return rewardPoints;
    }

    public String getRewardTitle() {
        return rewardTitle;
    }

    public LocalDate getDeadline() {
        return deadline;
    }

    public TaskStatus getStatus() {
        return status;
    }

    public String getIssuerName() {
        return issuerName;
    }

    public Long getIssuerId() {
        return issuerId;
    }

    public Long getClaimerId() {
        return claimerId;
    }

    public String getClaimerName() {
        return claimerName;
    }

    public Instant getClaimedAt() {
        return claimedAt;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }

    public String getSubmissionNote() {
        return submissionNote;
    }

    public Instant getSubmittedAt() {
        return submittedAt;
    }

    public String getReviewNote() {
        return reviewNote;
    }

    public Integer getReviewScore() {
        return reviewScore;
    }

    public Instant getReviewedAt() {
        return reviewedAt;
    }

    public Instant getClosedAt() {
        return closedAt;
    }

    public boolean isCommentsClosed() {
        return commentsClosed;
    }

    public void setCommentsClosed(boolean commentsClosed) {
        this.commentsClosed = commentsClosed;
    }

    public void submitDelivery(String note, Instant now) {
        this.submissionNote = note;
        this.submittedAt = now;
        this.status = TaskStatus.SUBMITTED;
    }

    public void appendDelivery(String note) {
        this.submissionNote = note;
    }

    public void approveDelivery(int score, String note, Instant now) {
        this.reviewScore = score;
        this.reviewNote = note;
        this.reviewedAt = now;
        this.status = TaskStatus.APPROVED;
    }

    public void rejectDelivery() {
        this.status = TaskStatus.CLAIMED;
        this.submittedAt = null;
        this.submissionNote = null;
        this.reviewScore = null;
        this.reviewNote = null;
        this.reviewedAt = null;
    }

    public void close(Instant now) {
        this.status = TaskStatus.DONE;
        this.closedAt = now;
        this.completedAt = now;
    }
}