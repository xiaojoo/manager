package com.enterprise.manager.modules.report.controller;

import com.enterprise.manager.common.api.ApiResponse;
import com.enterprise.manager.modules.report.dto.DashboardOverviewResponse;
import com.enterprise.manager.modules.report.service.ReportService;
import com.enterprise.manager.security.CurrentUserProvider;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reports")
public class ReportController {

    private final ReportService reportService;
    private final CurrentUserProvider currentUserProvider;

    public ReportController(ReportService reportService, CurrentUserProvider currentUserProvider) {
        this.reportService = reportService;
        this.currentUserProvider = currentUserProvider;
    }

    @GetMapping("/overview")
    public ApiResponse<DashboardOverviewResponse> overview(
            @RequestParam(name = "days", defaultValue = "14") int days) {
        return ApiResponse.ok(reportService.overview(currentUserProvider.require(), days));
    }
}
