package com.enterprise.manager.modules.requirement.dto;

import com.enterprise.manager.modules.requirement.enums.ActivityType;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;

import java.time.Instant;

public record RequirementActivityResponse(
        Long id,
        Long requirementId,
        Long actorId,
        String actorName,
        ActivityType activityType,
        RequirementStatus fromStatus,
        RequirementStatus toStatus,
        String detail,
        Instant createdAt) {
}
