package com.enterprise.manager.modules.identity.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.modules.identity.dto.BindExternalAccountRequest;
import com.enterprise.manager.modules.identity.dto.ExternalAccountResponse;
import com.enterprise.manager.modules.identity.service.ExternalAccountService;
import com.enterprise.manager.security.CurrentUserProvider;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** 员工外部账号（企业微信/钉钉/飞书/Discourse 等）绑定管理。 */
@RestController
@RequestMapping("/api")
public class ExternalAccountController {

    private final ExternalAccountService externalAccountService;
    private final CurrentUserProvider currentUserProvider;

    public ExternalAccountController(ExternalAccountService externalAccountService,
                                     CurrentUserProvider currentUserProvider) {
        this.externalAccountService = externalAccountService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping("/employees/{employeeId}/external-accounts")
    public ApiResponse<List<ExternalAccountResponse>> list(@PathVariable("employeeId") Long employeeId) {
        currentUserProvider.require();
        return ApiResponse.ok(externalAccountService.listByEmployee(employeeId));
    }

    @PostMapping("/employees/{employeeId}/external-accounts")
    public ApiResponse<ExternalAccountResponse> bind(@PathVariable("employeeId") Long employeeId,
                                                     @Valid @RequestBody BindExternalAccountRequest request) {
        return ApiResponse.ok(externalAccountService.bind(employeeId, request, currentUserProvider.require()));
    }

    @DeleteMapping("/external-accounts/{bindingId}")
    public ApiResponse<Void> unbind(@PathVariable("bindingId") Long bindingId) {
        externalAccountService.unbind(bindingId, currentUserProvider.require());
        return ApiResponse.ok("外部账号已解绑");
    }
}
