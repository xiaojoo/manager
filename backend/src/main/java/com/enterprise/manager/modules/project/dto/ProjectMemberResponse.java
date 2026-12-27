package com.enterprise.manager.modules.project.dto;

import com.enterprise.manager.modules.project.enums.ProjectRole;

import java.time.Instant;

public record ProjectMemberResponse(
        Long id,
        Long employeeId,
        String employeeNo,
        String name,
        String title,
        ProjectRole role,
        boolean active,
        Instant joinedAt,
        Instant leftAt) {
}
