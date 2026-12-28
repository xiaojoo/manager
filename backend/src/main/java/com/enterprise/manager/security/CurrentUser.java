package com.enterprise.manager.security;

import java.util.Set;

/** 当前登录员工（认证主体）。 */
public record CurrentUser(Long employeeId, String employeeNo, String name, Set<PlatformRole> platformRoles) {

    public CurrentUser {
        platformRoles = platformRoles == null ? Set.of() : Set.copyOf(platformRoles);
    }

    public boolean isPlatformAdmin() {
        return platformRoles.contains(PlatformRole.PLATFORM_ADMIN);
    }

    public boolean isOrgAdmin() {
        return platformRoles.contains(PlatformRole.ORG_ADMIN);
    }

    /** 平台管理员或组织管理员（治理视角：只读全局需求与报表，可维护项目基本信息）。 */
    public boolean isGovernanceAdmin() {
        return isPlatformAdmin() || isOrgAdmin();
    }
}
