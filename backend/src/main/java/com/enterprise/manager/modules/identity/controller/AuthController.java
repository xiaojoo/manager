package com.enterprise.manager.modules.identity.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.identity.dto.AuthMeResponse;
import com.enterprise.manager.modules.identity.dto.DevUserOption;
import com.enterprise.manager.modules.identity.service.EmployeeService;
import com.enterprise.manager.security.CurrentUser;
import com.enterprise.manager.security.CurrentUserProvider;
import com.enterprise.manager.security.SecurityProperties;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** 当前登录身份信息与本地演示身份列表。 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final EmployeeService employeeService;
    private final CurrentUserProvider currentUserProvider;
    private final SecurityProperties securityProperties;

    public AuthController(EmployeeService employeeService, CurrentUserProvider currentUserProvider,
                          SecurityProperties securityProperties) {
        this.employeeService = employeeService;
        this.currentUserProvider = currentUserProvider;
        this.securityProperties = securityProperties;
    }

    @GetMapping("/me")
    public ApiResponse<AuthMeResponse> me() {
        CurrentUser actor = currentUserProvider.require();
        return ApiResponse.ok(employeeService.me(actor, securityProperties.isOidc() ? "oidc" : "dev"));
    }

    /** 仅 dev 模式可用：供前端“演示身份切换”下拉框使用；OIDC 模式返回 404。 */
    @GetMapping("/dev-users")
    public ApiResponse<List<DevUserOption>> devUsers() {
        if (!securityProperties.isDev()) {
            throw new NotFoundException("当前为 OIDC 认证模式，不提供演示身份列表");
        }
        return ApiResponse.ok(employeeService.listDevUsers());
    }
}
