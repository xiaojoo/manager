package com.enterprise.manager.modules.identity.dto;

import com.enterprise.manager.security.PlatformRole;
import jakarta.validation.constraints.NotNull;

import java.util.Set;

public record UpdatePlatformRolesRequest(
        @NotNull(message = "平台角色集合不能为空（清空请传空数组）")
        Set<PlatformRole> platformRoles) {
}
