package com.enterprise.manager.modules.identity.dto;

import com.enterprise.manager.modules.identity.enums.EmployeeStatus;
import com.enterprise.manager.security.PlatformRole;

import java.time.Instant;
import java.util.Set;

public record EmployeeResponse(
        Long id,
        String employeeNo,
        String name,
        String email,
        String title,
        Long departmentId,
        String departmentName,
        EmployeeStatus status,
        Set<PlatformRole> platformRoles,
        Instant createdAt) {
}
