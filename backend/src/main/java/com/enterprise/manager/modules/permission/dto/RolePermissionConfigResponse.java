package com.enterprise.manager.modules.permission.dto;

import com.enterprise.manager.security.PlatformRole;

import java.util.List;

/** 平台角色权限配置项：角色枚举、中文名与已开通权限点编码。 */
public record RolePermissionConfigResponse(
        PlatformRole role,
        String label,
        List<String> permissionCodes) {
}
