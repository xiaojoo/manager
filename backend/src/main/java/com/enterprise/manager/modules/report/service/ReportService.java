package com.enterprise.manager.modules.report.service;

import com.enterprise.manager.modules.identity.api.EmployeeRef;
import com.enterprise.manager.modules.identity.api.IdentityQueryApi;
import com.enterprise.manager.modules.project.api.ProjectAccessApi;
import com.enterprise.manager.modules.project.api.ProjectRef;
import com.enterprise.manager.modules.report.dto.DashboardOverviewResponse;
import com.enterprise.manager.modules.requirement.api.RequirementQueryApi;
import com.enterprise.manager.modules.requirement.api.RequirementStats;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.security.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 报表服务：只做展示编排，不直接访问其他模块的仓储/实体。
 * 可见项目集合由 project 模块门面给出，需求事实与聚合由 requirement 模块门面给出，员工姓名由 identity 门面给出。
 */
@Service
public class ReportService {

    private final ProjectAccessApi projectAccessApi;
    private final RequirementQueryApi requirementQueryApi;
    private final IdentityQueryApi identityQueryApi;

    public ReportService(ProjectAccessApi projectAccessApi, RequirementQueryApi requirementQueryApi,
                         IdentityQueryApi identityQueryApi) {
        this.projectAccessApi = projectAccessApi;
        this.requirementQueryApi = requirementQueryApi;
        this.identityQueryApi = identityQueryApi;
    }

    @Transactional(readOnly = true)
    public DashboardOverviewResponse overview(CurrentUser actor, int days) {
        java.util.Set<Long> visibleProjectIds = projectAccessApi.findVisibleProjectIds(actor.employeeId(),
                actor.platformRoles());
        RequirementStats stats = requirementQueryApi.collectStats(visibleProjectIds, days);
        Map<Long, ProjectRef> projectRefs = projectAccessApi.findProjectsByIds(visibleProjectIds);

        List<DashboardOverviewResponse.ProjectOverview> projects = stats.byProject().stream()
                .map(ps -> {
                    ProjectRef ref = projectRefs.get(ps.projectId());
                    return new DashboardOverviewResponse.ProjectOverview(
                            ps.projectId(),
                            ref == null ? null : ref.code(),
                            ref == null ? null : ref.name(),
                            ref == null ? null : ref.status(),
                            ps.total(), ps.done(), ps.inProgress(), ps.open(), ps.overdue());
                })
                .toList();

        List<DashboardOverviewResponse.DailyPoint> throughput = new ArrayList<>(stats.createdSeries().size());
        for (int i = 0; i < stats.createdSeries().size(); i++) {
            RequirementStats.DailyCount created = stats.createdSeries().get(i);
            RequirementStats.DailyCount completed = i < stats.completedSeries().size()
                    ? stats.completedSeries().get(i) : new RequirementStats.DailyCount(created.date(), 0);
            throughput.add(new DashboardOverviewResponse.DailyPoint(created.date(), created.count(), completed.count()));
        }

        List<RequirementStats.AssigneeWorkload> topWorkload = stats.workload().stream().limit(10).toList();
        Map<Long, EmployeeRef> people = identityQueryApi.findAllById(
                topWorkload.stream().map(RequirementStats.AssigneeWorkload::employeeId).toList());
        List<DashboardOverviewResponse.WorkloadItem> workload = topWorkload.stream()
                .map(w -> {
                    EmployeeRef ref = people.get(w.employeeId());
                    return new DashboardOverviewResponse.WorkloadItem(
                            w.employeeId(),
                            ref == null ? null : ref.employeeNo(),
                            ref == null ? "员工#" + w.employeeId() : ref.name(),
                            ref == null ? null : ref.title(),
                            w.activeCount());
                })
                .toList();

        long done = stats.byStatus().getOrDefault(RequirementStatus.DONE, 0L);
        BigDecimal completionRate = stats.total() == 0
                ? new BigDecimal("0.0")
                : BigDecimal.valueOf(done * 100.0 / stats.total()).setScale(1, RoundingMode.HALF_UP);

        return new DashboardOverviewResponse(
                Instant.now(), stats.days(), stats.from(), stats.to(), visibleProjectIds.size(),
                stats.total(), stats.open(), done, stats.completedInPeriod(), stats.overdue(), completionRate,
                stats.byStatus(), stats.byPriority(), stats.byType(), throughput, projects, workload);
    }
}
