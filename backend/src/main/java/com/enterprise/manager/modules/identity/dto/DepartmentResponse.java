package com.enterprise.manager.modules.identity.dto;

import java.time.Instant;

public record DepartmentResponse(
        Long id,
        String code,
        String name,
        Long parentId,
        boolean active,
        long employeeCount,
        Instant createdAt) {
}
