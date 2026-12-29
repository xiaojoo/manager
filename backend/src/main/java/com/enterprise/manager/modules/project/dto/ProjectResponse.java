package com.enterprise.manager.modules.project.dto;

import com.enterprise.manager.modules.project.enums.ProjectRole;
import com.enterprise.manager.modules.project.enums.ProjectStatus;

import java.time.Instant;

public record ProjectResponse(
        Long id,
        String code,
        String name,
        String description,
        Long projectGroupId,
        String projectGroupName,
        ProjectStatus status,
        ProjectRole myRole,
        long memberCount,
        Instant createdAt,
        Instant updatedAt) {
}
