package com.enterprise.manager.modules.topology.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.modules.topology.dto.EmployeeWorkflowTopologyResponse;
import com.enterprise.manager.modules.topology.dto.RegisterCodeChangeRequest;
import com.enterprise.manager.modules.topology.dto.RegisterReleaseRequest;
import com.enterprise.manager.modules.topology.service.DeliveryService;
import com.enterprise.manager.modules.topology.service.TopologyService;
import com.enterprise.manager.security.CurrentUserProvider;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/topology")
public class TopologyController {

    private final TopologyService topologyService;
    private final DeliveryService deliveryService;
    private final CurrentUserProvider currentUserProvider;

    public TopologyController(TopologyService topologyService, DeliveryService deliveryService,
                              CurrentUserProvider currentUserProvider) {
        this.topologyService = topologyService;
        this.deliveryService = deliveryService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping
    public ApiResponse<EmployeeWorkflowTopologyResponse> get(
            @RequestParam(name = "employeeId", required = false) Long employeeId,
            @RequestParam(name = "requirementId", required = false) Long requirementId) {
        return ApiResponse.ok(topologyService.get(currentUserProvider.require(), employeeId, requirementId));
    }

    @GetMapping("/requirements/{id}/code-changes/{changeId}/patch")
    public ApiResponse<String> getPatch(@PathVariable Long id, @PathVariable Long changeId) {
        return ApiResponse.ok("success", topologyService.getPatch(currentUserProvider.require(), id, changeId));
    }

    @PostMapping("/requirements/{id}/code-changes")
    public ApiResponse<Long> registerChange(@PathVariable Long id, @Valid @RequestBody RegisterCodeChangeRequest request) {
        return ApiResponse.ok(deliveryService.registerChange(id, request, currentUserProvider.require()));
    }

    @PostMapping("/requirements/{id}/releases")
    public ApiResponse<Long> registerRelease(@PathVariable Long id, @Valid @RequestBody RegisterReleaseRequest request) {
        return ApiResponse.ok(deliveryService.registerRelease(id, request, currentUserProvider.require()));
    }
}
