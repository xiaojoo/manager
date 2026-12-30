package com.enterprise.manager.modules.requirement.api;

import com.enterprise.manager.modules.requirement.enums.RequirementPriority;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.modules.requirement.enums.RequirementType;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** 需求统计结果（由 requirement 模块聚合，report 模块只做展示编排）。 */
public record RequirementStats(
        int days,
        LocalDate from,
        LocalDate to,
        long total,
        long open,
        long completedInPeriod,
        long overdue,
        Map<RequirementStatus, Long> byStatus,
        Map<RequirementPriority, Long> byPriority,
        Map<RequirementType, Long> byType,
        List<DailyCount> createdSeries,
        List<DailyCount> completedSeries,
        List<ProjectStat> byProject,
        List<AssigneeWorkload> workload) {

    public record DailyCount(LocalDate date, long count) {
    }

    public record ProjectStat(Long projectId, long total, long done, long inProgress, long overdue, long open) {
    }

    public record AssigneeWorkload(Long employeeId, long activeCount) {
    }
}
