package com.enterprise.manager.modules.permission.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.modules.permission.dto.PermissionConfigResponse;
import com.enterprise.manager.modules.permission.dto.SaveJobPermissionsRequest;
import com.enterprise.manager.modules.permission.dto.SaveRolePermissionsRequest;
import com.enterprise.manager.modules.permission.service.PermissionConfigService;
import com.enterprise.manager.security.CurrentUserProvider;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 岗位与平台角色权限点配置接口。 */
@RestController
@RequestMapping("/api/permission-config")
public class PermissionConfigController {

    private final PermissionConfigService permissionConfigService;
    private final CurrentUserProvider currentUserProvider;

    public PermissionConfigController(PermissionConfigService permissionConfigService,
                                      CurrentUserProvider currentUserProvider) {
        this.permissionConfigService = permissionConfigService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<PermissionConfigResponse> get() {
        currentUserProvider.require();
        return ApiResponse.ok(permissionConfigService.getConfig());
    }

    @PutMapping("/jobs")
    public ApiResponse<PermissionConfigResponse> saveJob(@Valid @RequestBody SaveJobPermissionsRequest request) {
        return ApiResponse.ok("岗位权限配置已保存",
                permissionConfigService.saveJobPermissions(request, currentUserProvider.require()));
    }

    @PutMapping("/platform-roles/{role}")
    public ApiResponse<PermissionConfigResponse> saveRole(@PathVariable("role") String role,
                                                          @Valid @RequestBody SaveRolePermissionsRequest request) {
        return ApiResponse.ok("平台角色权限配置已保存",
                permissionConfigService.saveRolePermissions(role, request.permissionCodes(),
                        currentUserProvider.require()));
    }
}
