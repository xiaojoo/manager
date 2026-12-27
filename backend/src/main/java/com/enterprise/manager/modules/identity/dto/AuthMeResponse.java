package com.enterprise.manager.modules.identity.dto;

import com.enterprise.manager.security.PlatformRole;

import java.util.Set;

public record AuthMeResponse(
        Long employeeId,
        String employeeNo,
        String name,
        String title,
        String departmentName,
        Set<PlatformRole> platformRoles,
        String authMode) {
}
