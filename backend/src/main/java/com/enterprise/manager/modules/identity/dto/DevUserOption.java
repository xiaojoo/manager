package com.enterprise.manager.modules.identity.dto;

import com.enterprise.manager.security.PlatformRole;

import java.util.Set;

public record DevUserOption(
        Long id,
        String employeeNo,
        String name,
        String title,
        String departmentName,
        Set<PlatformRole> platformRoles) {
}
