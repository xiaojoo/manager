package com.enterprise.manager.modules.identity.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.common.api.PageResult;
import com.enterprise.manager.modules.identity.dto.CreateEmployeeRequest;
import com.enterprise.manager.modules.identity.dto.DisableEmployeeRequest;
import com.enterprise.manager.modules.identity.dto.EmployeeResponse;
import com.enterprise.manager.modules.identity.dto.UpdateEmployeeRequest;
import com.enterprise.manager.modules.identity.dto.UpdatePlatformRolesRequest;
import com.enterprise.manager.modules.identity.enums.EmployeeStatus;
import com.enterprise.manager.modules.identity.service.EmployeeService;
import com.enterprise.manager.security.CurrentUserProvider;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/employees")
public class EmployeeController {

    private final EmployeeService employeeService;
    private final CurrentUserProvider currentUserProvider;

    public EmployeeController(EmployeeService employeeService, CurrentUserProvider currentUserProvider) {
        this.employeeService = employeeService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<PageResult<EmployeeResponse>> list(
            @RequestParam(name = "keyword", required = false) String keyword,
            @RequestParam(name = "departmentId", required = false) Long departmentId,
            @RequestParam(name = "status", required = false) EmployeeStatus status,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "20") int size) {
        currentUserProvider.require();
        return ApiResponse.ok(employeeService.list(keyword, departmentId, status, page, size));
    }

    @GetMapping("/{id}")
    public ApiResponse<EmployeeResponse> get(@PathVariable("id") Long id) {
        currentUserProvider.require();
        return ApiResponse.ok(employeeService.get(id));
    }

    @PostMapping
    public ApiResponse<EmployeeResponse> create(@Valid @RequestBody CreateEmployeeRequest request) {
        return ApiResponse.ok(employeeService.create(request, currentUserProvider.require()));
    }

    @PutMapping("/{id}")
    public ApiResponse<EmployeeResponse> update(@PathVariable("id") Long id,
                                                @Valid @RequestBody UpdateEmployeeRequest request) {
        return ApiResponse.ok(employeeService.update(id, request, currentUserProvider.require()));
    }

    @PostMapping("/{id}/disable")
    public ApiResponse<EmployeeResponse> disable(@PathVariable("id") Long id,
                                                 @Valid @RequestBody(required = false) DisableEmployeeRequest request) {
        String reason = request == null ? null : request.reason();
        return ApiResponse.ok("员工已停用", employeeService.disable(id, reason, currentUserProvider.require()));
    }

    @PostMapping("/{id}/enable")
    public ApiResponse<EmployeeResponse> enable(@PathVariable("id") Long id) {
        return ApiResponse.ok("员工已启用", employeeService.enable(id, currentUserProvider.require()));
    }

    @PutMapping("/{id}/platform-roles")
    public ApiResponse<EmployeeResponse> updatePlatformRoles(@PathVariable("id") Long id,
                                                             @Valid @RequestBody UpdatePlatformRolesRequest request) {
        return ApiResponse.ok(employeeService.updatePlatformRoles(id, request.platformRoles(),
                currentUserProvider.require()));
    }
}
