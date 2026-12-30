package com.enterprise.manager.modules.requirement.api;

import com.enterprise.manager.modules.requirement.enums.RequirementPriority;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.modules.requirement.enums.RequirementType;

import java.time.Instant;
import java.time.LocalDate;

/** 报表用最小字段投影（由 JPA 构造表达式直接生成，避免加载完整实体）。 */
public record RequirementStatRow(
        Long projectId,
        RequirementStatus status,
        RequirementPriority priority,
        RequirementType requirementType,
        Long assigneeId,
        LocalDate dueDate,
        Instant createdAt,
        Instant completedAt) {
}
