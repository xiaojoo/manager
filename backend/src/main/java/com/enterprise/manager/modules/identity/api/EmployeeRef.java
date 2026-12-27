package com.enterprise.manager.modules.identity.api;

import com.enterprise.manager.security.PlatformRole;

import java.util.Set;

/** 跨模块只读员工视图（不含密码等敏感字段，也不暴露 JPA 实体）。 */
public record EmployeeRef(
        Long id,
        String employeeNo,
        String name,
        String email,
        String title,
        Long departmentId,
        boolean active,
        Set<PlatformRole> platformRoles) {

    public EmployeeRef {
        platformRoles = platformRoles == null ? Set.of() : Set.copyOf(platformRoles);
    }
}
