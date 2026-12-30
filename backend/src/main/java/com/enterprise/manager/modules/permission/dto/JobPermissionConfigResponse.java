package com.enterprise.manager.modules.permission.dto;

import java.util.List;

/** 岗位权限配置项：岗位名称、关联员工数、已开通权限点编码（按权限点目录顺序）。 */
public record JobPermissionConfigResponse(
        String title,
        long employeeCount,
        List<String> permissionCodes) {
}
