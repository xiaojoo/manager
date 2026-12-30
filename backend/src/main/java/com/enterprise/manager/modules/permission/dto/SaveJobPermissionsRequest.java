package com.enterprise.manager.modules.permission.dto;

import jakarta.validation.constraints.NotNull;

import java.util.Set;

/** 保存岗位权限：title 为空表示默认岗位（兜底）；permissionCodes 为勾选的权限点编码。 */
public record SaveJobPermissionsRequest(
        String title,
        @NotNull(message = "权限点集合不能为空（清空请传空数组）")
        Set<String> permissionCodes) {
}
