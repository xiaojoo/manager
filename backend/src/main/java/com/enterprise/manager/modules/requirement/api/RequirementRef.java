package com.enterprise.manager.modules.requirement.api;

import com.enterprise.manager.modules.requirement.enums.RequirementPriority;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;

import java.time.Instant;
import java.time.LocalDate;

/** 跨模块只读需求视图（供评估、报表等模块使用）。 */
public record RequirementRef(
        Long id,
        Long projectId,
        String title,
        RequirementStatus status,
        RequirementPriority priority,
        Long requesterId,
        Long businessOwnerId,
        Long assigneeId,
        LocalDate dueDate,
        Instant createdAt,
        Instant completedAt) {
}
