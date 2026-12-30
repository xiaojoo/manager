package com.enterprise.manager.modules.report.dto;

import com.enterprise.manager.modules.project.enums.ProjectStatus;
import com.enterprise.manager.modules.requirement.enums.RequirementPriority;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.modules.requirement.enums.RequirementType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * 仪表盘总览：仅基于当前用户可见项目聚合（项目成员看到自己参与的项目；平台/组织管理员可看全局只读视图）。
 * 所有数值都由需求事实聚合得到，不包含任何个人绩效考核口径。
 */
public record DashboardOverviewResponse(
        Instant generatedAt,
        int days,
        LocalDate from,
        LocalDate to,
        int projectCount,
        long total,
        long open,
        long done,
        long completedInPeriod,
        long overdue,
        BigDecimal completionRate,
        Map<RequirementStatus, Long> byStatus,
        Map<RequirementPriority, Long> byPriority,
        Map<RequirementType, Long> byType,
        List<DailyPoint> throughput,
        List<ProjectOverview> projects,
        List<WorkloadItem> workload) {

    /** 按日吞吐：新建数（created）与完成数（completed）。 */
    public record DailyPoint(LocalDate date, long created, long completed) {
    }

    public record ProjectOverview(
            Long id,
            String code,
            String name,
            ProjectStatus status,
            long total,
            long done,
            long inProgress,
            long open,
            long overdue) {
    }

    public record WorkloadItem(
            Long employeeId,
            String employeeNo,
            String name,
            String title,
            long activeCount) {
    }
}
