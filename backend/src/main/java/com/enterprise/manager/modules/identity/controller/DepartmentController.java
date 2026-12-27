package com.enterprise.manager.modules.identity.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.modules.identity.dto.CreateDepartmentRequest;
import com.enterprise.manager.modules.identity.dto.DepartmentResponse;
import com.enterprise.manager.modules.identity.dto.UpdateDepartmentRequest;
import com.enterprise.manager.modules.identity.service.OrgService;
import com.enterprise.manager.security.CurrentUserProvider;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/departments")
public class DepartmentController {

    private final OrgService orgService;
    private final CurrentUserProvider currentUserProvider;

    public DepartmentController(OrgService orgService, CurrentUserProvider currentUserProvider) {
        this.orgService = orgService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<List<DepartmentResponse>> list() {
        currentUserProvider.require();
        return ApiResponse.ok(orgService.list());
    }

    @PostMapping
    public ApiResponse<DepartmentResponse> create(@Valid @RequestBody CreateDepartmentRequest request) {
        return ApiResponse.ok(orgService.create(request, currentUserProvider.require()));
    }

    @PutMapping("/{id}")
    public ApiResponse<DepartmentResponse> update(@PathVariable("id") Long id,
                                                  @Valid @RequestBody UpdateDepartmentRequest request) {
        return ApiResponse.ok(orgService.update(id, request, currentUserProvider.require()));
    }

    @PostMapping("/{id}/deactivate")
    public ApiResponse<DepartmentResponse> deactivate(@PathVariable("id") Long id) {
        return ApiResponse.ok(orgService.deactivate(id, currentUserProvider.require()));
    }
}
