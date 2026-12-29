package com.enterprise.manager.modules.requirement.dto;

import com.enterprise.manager.modules.requirement.enums.RequirementPriority;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.modules.requirement.enums.RequirementType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/** 需求列表/摘要视图。 */
public record RequirementSummaryResponse(
        Long id,
        Long projectId,
        String projectCode,
        String projectName,
        String projectGroupName,
        String title,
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
        BigDecimal spentHours,
        Instant createdAt,
        Instant updatedAt,
        Instant submittedAt,
        Instant startedAt,
        Instant completedAt) {
}
