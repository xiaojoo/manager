package com.enterprise.manager.modules.permission.dto;

import jakarta.validation.constraints.NotNull;

import java.util.Set;

/** 保存平台角色权限：permissionCodes 为勾选的权限点编码。 */
public record SaveRolePermissionsRequest(
        @NotNull(message = "权限点集合不能为空（清空请传空数组）")
        Set<String> permissionCodes) {
}
