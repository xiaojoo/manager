package com.enterprise.manager.modules.requirement.dto;

import com.enterprise.manager.modules.attachment.api.AttachmentResponse;
import com.enterprise.manager.modules.requirement.enums.RequirementPriority;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.modules.requirement.enums.RequirementType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/** 需求详情视图：包含完整字段与服务端计算出的当前用户可执行动作（viewerActions）。 */
public record RequirementDetailResponse(
        Long id,
        Long projectId,
        String projectCode,
        String projectName,
        String title,
        String description,
        RequirementType requirementType,
        RequirementPriority priority,
        RequirementStatus status,
        Long requesterId,
        String requesterName,
        Long businessOwnerId,
        String businessOwnerName,
        Long assigneeId,
        String assigneeName,
        LocalDate dueDate,
        boolean overdue,
        String acceptanceCriteria,
        BigDecimal spentHours,
        RequirementStatus holdPreviousStatus,
        Long duplicateOfId,
        Long createdBy,
        String createdByName,
        Instant createdAt,
        Instant updatedAt,
        Instant submittedAt,
        Instant startedAt,
        Instant completedAt,
        List<RequirementAction> viewerActions,
        List<AttachmentResponse> attachments,
        Long parentRequirementId,
        String parentRequirementTitle,
        int childRequirementCount,
        int completedChildRequirementCount,
        boolean autoCloseOnAiComplete,
        Integer aiCompletionPercent,
        String aiEvaluationStatus,
        String aiEvaluationSummary,
        Instant aiEvaluatedAt,
        boolean aiConfirmPending,
        Instant aiConfirmedAt,
        String materialNote,
        Instant materialsSubmittedAt,
        List<AttachmentResponse> deliveryAttachments) {
}
