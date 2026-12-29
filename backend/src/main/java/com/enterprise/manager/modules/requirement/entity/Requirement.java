package com.enterprise.manager.modules.requirement.entity;

import com.enterprise.manager.common.model.BaseEntity;
import com.enterprise.manager.modules.requirement.enums.RequirementPriority;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.modules.requirement.enums.RequirementType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/**
 * 需求聚合根。
 * 提出人（requester）、业务负责人（businessOwner）、当前执行人（assignee）是彼此独立的三个责任关系，不合并为同一字段。
 */
@Entity
@Table(name = "requirements")
public class Requirement extends BaseEntity {

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(length = 4000)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "requirement_type", nullable = false, length = 24)
    private RequirementType requirementType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private RequirementPriority priority;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private RequirementStatus status;

    @Column(name = "requester_id", nullable = false)
    private Long requesterId;

    @Column(name = "business_owner_id")
    private Long businessOwnerId;

    @Column(name = "assignee_id")
    private Long assigneeId;

    @Column(name = "due_date")
    private LocalDate dueDate;

    @Column(name = "acceptance_criteria", length = 4000)
    private String acceptanceCriteria;

    @Column(name = "spent_hours", nullable = false, precision = 8, scale = 2)
    private BigDecimal spentHours = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(name = "hold_previous_status", length = 24)
    private RequirementStatus holdPreviousStatus;

    @Column(name = "duplicate_of_id")
    private Long duplicateOfId;

    /** 上级任务（主子任务层级）；为空表示顶层任务。 */
    @Column(name = "parent_id")
    private Long parentId;

    /** 领取时勾选：AI 评估完成后发消息给开发者确认关闭。 */
    @Column(name = "auto_close_on_ai_complete", nullable = false)
    private boolean autoCloseOnAiComplete;

    @Column(name = "ai_completion_percent")
    private Integer aiCompletionPercent;

    @Column(name = "ai_evaluation_status", length = 24)
    private String aiEvaluationStatus;

    @Column(name = "ai_evaluation_summary", length = 2000)
    private String aiEvaluationSummary;

    @Column(name = "ai_evaluated_at")
    private Instant aiEvaluatedAt;

    @Column(name = "ai_confirm_pending", nullable = false)
    private boolean aiConfirmPending;

    @Column(name = "ai_confirmed_at")
    private Instant aiConfirmedAt;

    @Column(name = "material_note", length = 2000)
    private String materialNote;

    @Column(name = "materials_submitted_at")
    private Instant materialsSubmittedAt;

    @Column(name = "created_by", nullable = false)
    private Long createdBy;

    @Column(name = "submitted_at")
    private Instant submittedAt;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    protected Requirement() {
    }

    public Requirement(Long projectId, String title, RequirementType requirementType, RequirementPriority priority,
                        Long requesterId, Long createdBy) {
        this.projectId = projectId;
        this.title = title;
        this.requirementType = requirementType;
        this.priority = priority;
        this.status = RequirementStatus.DRAFT;
        this.requesterId = requesterId;
        this.createdBy = createdBy;
        this.spentHours = BigDecimal.ZERO;
    }

    public Long getProjectId() {
        return projectId;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public RequirementType getRequirementType() {
        return requirementType;
    }

    public void setRequirementType(RequirementType requirementType) {
        this.requirementType = requirementType;
    }

    public RequirementPriority getPriority() {
        return priority;
    }

    public void setPriority(RequirementPriority priority) {
        this.priority = priority;
    }

    public RequirementStatus getStatus() {
        return status;
    }

    public void setStatus(RequirementStatus status) {
        this.status = status;
    }

    public Long getRequesterId() {
        return requesterId;
    }

    public Long getBusinessOwnerId() {
        return businessOwnerId;
    }

    public void setBusinessOwnerId(Long businessOwnerId) {
        this.businessOwnerId = businessOwnerId;
    }

    public Long getAssigneeId() {
        return assigneeId;
    }

    public void setAssigneeId(Long assigneeId) {
        this.assigneeId = assigneeId;
    }

    public LocalDate getDueDate() {
        return dueDate;
    }

    public void setDueDate(LocalDate dueDate) {
        this.dueDate = dueDate;
    }

    public String getAcceptanceCriteria() {
        return acceptanceCriteria;
    }

    public void setAcceptanceCriteria(String acceptanceCriteria) {
        this.acceptanceCriteria = acceptanceCriteria;
    }

    public BigDecimal getSpentHours() {
        return spentHours;
    }

    public void setSpentHours(BigDecimal spentHours) {
        this.spentHours = spentHours;
    }

    public RequirementStatus getHoldPreviousStatus() {
        return holdPreviousStatus;
    }

    public void setHoldPreviousStatus(RequirementStatus holdPreviousStatus) {
        this.holdPreviousStatus = holdPreviousStatus;
    }

    public Long getDuplicateOfId() {
        return duplicateOfId;
    }

    public void setDuplicateOfId(Long duplicateOfId) {
        this.duplicateOfId = duplicateOfId;
    }

    public Long getCreatedBy() {
        return createdBy;
    }

    public Instant getSubmittedAt() {
        return submittedAt;
    }

    public void setSubmittedAt(Instant submittedAt) {
        this.submittedAt = submittedAt;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public void setStartedAt(Instant startedAt) {
        this.startedAt = startedAt;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }

    public void setCompletedAt(Instant completedAt) {
        this.completedAt = completedAt;
    }

    public Long getParentId() {
        return parentId;
    }

    public void setParentId(Long parentId) {
        this.parentId = parentId;
    }

    public boolean isAutoCloseOnAiComplete() {
        return autoCloseOnAiComplete;
    }

    public void setAutoCloseOnAiComplete(boolean autoCloseOnAiComplete) {
        this.autoCloseOnAiComplete = autoCloseOnAiComplete;
    }

    public Integer getAiCompletionPercent() {
        return aiCompletionPercent;
    }

    public void setAiCompletionPercent(Integer aiCompletionPercent) {
        this.aiCompletionPercent = aiCompletionPercent;
    }

    public String getAiEvaluationStatus() {
        return aiEvaluationStatus;
    }

    public void setAiEvaluationStatus(String aiEvaluationStatus) {
        this.aiEvaluationStatus = aiEvaluationStatus;
    }

    public String getAiEvaluationSummary() {
        return aiEvaluationSummary;
    }

    public void setAiEvaluationSummary(String aiEvaluationSummary) {
        this.aiEvaluationSummary = aiEvaluationSummary;
    }

    public Instant getAiEvaluatedAt() {
        return aiEvaluatedAt;
    }

    public void setAiEvaluatedAt(Instant aiEvaluatedAt) {
        this.aiEvaluatedAt = aiEvaluatedAt;
    }

    public boolean isAiConfirmPending() {
        return aiConfirmPending;
    }

    public void setAiConfirmPending(boolean aiConfirmPending) {
        this.aiConfirmPending = aiConfirmPending;
    }

    public Instant getAiConfirmedAt() {
        return aiConfirmedAt;
    }

    public void setAiConfirmedAt(Instant aiConfirmedAt) {
        this.aiConfirmedAt = aiConfirmedAt;
    }

    public String getMaterialNote() {
        return materialNote;
    }

    public void setMaterialNote(String materialNote) {
        this.materialNote = materialNote;
    }

    public Instant getMaterialsSubmittedAt() {
        return materialsSubmittedAt;
    }

    public void setMaterialsSubmittedAt(Instant materialsSubmittedAt) {
        this.materialsSubmittedAt = materialsSubmittedAt;
    }
}
