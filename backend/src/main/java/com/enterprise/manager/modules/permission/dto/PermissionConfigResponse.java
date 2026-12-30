package com.enterprise.manager.modules.permission.dto;

import java.util.List;

/**
 * 岗位与平台角色权限点配置全量视图。
 * {@code defaultJobPermissionCodes} 为员工岗位为空或未匹配到任何已配置岗位时的兜底权限。
 */
public record PermissionConfigResponse(
        List<PermissionPointResponse> points,
        List<String> defaultJobPermissionCodes,
        List<JobPermissionConfigResponse> jobs,
        List<RolePermissionConfigResponse> roles) {
}
