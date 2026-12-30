package com.enterprise.manager.modules.requirement.service;

import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.requirement.api.RequirementQueryApi;
import com.enterprise.manager.modules.requirement.api.RequirementRef;
import com.enterprise.manager.modules.requirement.api.RequirementStatRow;
import com.enterprise.manager.modules.requirement.api.RequirementStats;
import com.enterprise.manager.modules.requirement.entity.Requirement;
import com.enterprise.manager.modules.requirement.enums.RequirementPriority;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.modules.requirement.enums.RequirementType;
import com.enterprise.manager.modules.requirement.repository.RequirementRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/** {@link RequirementQueryApi} 默认实现：只读需求事实与聚合统计，供 project / report 模块使用。 */
@Service
@Transactional(readOnly = true)
public class RequirementQueryService implements RequirementQueryApi {

    /** 视为“未完成且已有人负责”的状态：用于移除项目成员前的拦截校验。 */
    private static final Set<RequirementStatus> UNFINISHED_ASSIGNED_STATUSES = EnumSet.of(
            RequirementStatus.OPEN, RequirementStatus.IN_PROGRESS, RequirementStatus.IN_REVIEW,
            RequirementStatus.ON_HOLD, RequirementStatus.REWORK);

    private final RequirementRepository requirementRepository;

    public RequirementQueryService(RequirementRepository requirementRepository) {
        this.requirementRepository = requirementRepository;
    }

    @Override
    public Optional<RequirementRef> findRequirement(Long requirementId) {
        if (requirementId == null) {
            return Optional.empty();
        }
        return requirementRepository.findById(requirementId).map(this::toRef);
    }

    @Override
    public RequirementRef requireRequirement(Long requirementId) {
        Requirement requirement = requirementRepository.findById(requirementId)
                .orElseThrow(() -> new NotFoundException("需求不存在"));
        return toRef(requirement);
    }

    @Override
    public boolean hasOpenRequirementsForAssignee(Long projectId, Long employeeId) {
        if (projectId == null || employeeId == null) {
            return false;
        }
        return requirementRepository.countByProjectAndAssigneeAndStatusIn(projectId, employeeId,
                UNFINISHED_ASSIGNED_STATUSES) > 0;
    }

    @Override
    public long countByProject(Long projectId) {
        return projectId == null ? 0 : requirementRepository.countByProjectId(projectId);
    }

    @Override
    public RequirementStats collectStats(Set<Long> projectIds, int days) {
        int safeDays = Math.min(Math.max(days, 1), 90);
        ZoneId zone = ZoneId.systemDefault();
        LocalDate today = LocalDate.now(zone);
        LocalDate from = today.minusDays(safeDays - 1L);
        Instant fromInstant = from.atStartOfDay(zone).toInstant();

        Map<RequirementStatus, Long> byStatus = new EnumMap<>(RequirementStatus.class);
        for (RequirementStatus s : RequirementStatus.values()) {
            byStatus.put(s, 0L);
        }
        Map<RequirementPriority, Long> byPriority = new LinkedHashMap<>();
        for (RequirementPriority p : RequirementPriority.values()) {
            byPriority.put(p, 0L);
        }
        Map<RequirementType, Long> byType = new EnumMap<>(RequirementType.class);
        for (RequirementType t : RequirementType.values()) {
            byType.put(t, 0L);
        }
        Map<LocalDate, Long> createdByDay = new HashMap<>();
        Map<LocalDate, Long> completedByDay = new HashMap<>();
        Map<Long, long[]> projectAgg = new LinkedHashMap<>();
        Map<Long, Long> workloadAgg = new HashMap<>();

        long total = 0;
        long open = 0;
        long completedInPeriod = 0;
        long overdue = 0;

        if (projectIds != null && !projectIds.isEmpty()) {
            for (Long pid : projectIds) {
                projectAgg.put(pid, new long[5]);
            }
            List<RequirementStatRow> rows = requirementRepository.findStatRows(projectIds);
            for (RequirementStatRow row : rows) {
                total++;
                RequirementStatus status = row.status();
                byStatus.merge(status, 1L, Long::sum);
                byPriority.merge(row.priority(), 1L, Long::sum);
                byType.merge(row.requirementType(), 1L, Long::sum);

                boolean active = !status.isTerminal();
                boolean isOverdue = active && row.dueDate() != null && row.dueDate().isBefore(today);

                long[] agg = projectAgg.get(row.projectId());
                if (agg == null) {
                    agg = new long[5];
                    projectAgg.put(row.projectId(), agg);
                }
                agg[0]++;                       // total
                if (status == RequirementStatus.DONE) {
                    agg[1]++;                   // done
                }
                if (status == RequirementStatus.IN_PROGRESS) {
                    agg[2]++;                   // inProgress
                }
                if (isOverdue) {
                    agg[3]++;                   // overdue
                }
                if (active) {
                    agg[4]++;                   // open
                    open++;
                }
                if (isOverdue) {
                    overdue++;
                }

                if (row.createdAt() != null) {
                    LocalDate createdDate = row.createdAt().atZone(zone).toLocalDate();
                    if (!createdDate.isBefore(from) && !createdDate.isAfter(today)) {
                        createdByDay.merge(createdDate, 1L, Long::sum);
                    }
                }
                if (row.completedAt() != null) {
                    LocalDate completedDate = row.completedAt().atZone(zone).toLocalDate();
                    if (!completedDate.isBefore(from) && !completedDate.isAfter(today)) {
                        completedByDay.merge(completedDate, 1L, Long::sum);
                    }
                    if (!row.completedAt().isBefore(fromInstant)) {
                        completedInPeriod++;
                    }
                }
                if (active && row.assigneeId() != null) {
                    workloadAgg.merge(row.assigneeId(), 1L, Long::sum);
                }
            }
        }

        List<RequirementStats.DailyCount> createdSeries = new ArrayList<>(safeDays);
        List<RequirementStats.DailyCount> completedSeries = new ArrayList<>(safeDays);
        for (int i = 0; i < safeDays; i++) {
            LocalDate day = from.plusDays(i);
            createdSeries.add(new RequirementStats.DailyCount(day, createdByDay.getOrDefault(day, 0L)));
            completedSeries.add(new RequirementStats.DailyCount(day, completedByDay.getOrDefault(day, 0L)));
        }

        List<RequirementStats.ProjectStat> byProject = projectAgg.entrySet().stream()
                .map(e -> new RequirementStats.ProjectStat(e.getKey(), e.getValue()[0], e.getValue()[1],
                        e.getValue()[2], e.getValue()[3], e.getValue()[4]))
                .sorted(Comparator.comparing(RequirementStats.ProjectStat::projectId))
                .toList();

        List<RequirementStats.AssigneeWorkload> workload = workloadAgg.entrySet().stream()
                .map(e -> new RequirementStats.AssigneeWorkload(e.getKey(), e.getValue()))
                .sorted(Comparator.comparingLong(RequirementStats.AssigneeWorkload::activeCount).reversed()
                        .thenComparing(RequirementStats.AssigneeWorkload::employeeId))
                .toList();

        return new RequirementStats(safeDays, from, today, total, open, completedInPeriod, overdue,
                byStatus, byPriority, byType, createdSeries, completedSeries, byProject, workload);
    }

    private RequirementRef toRef(Requirement r) {
        return new RequirementRef(r.getId(), r.getProjectId(), r.getTitle(), r.getStatus(), r.getPriority(),
                r.getRequesterId(), r.getBusinessOwnerId(), r.getAssigneeId(), r.getDueDate(),
                r.getCreatedAt(), r.getCompletedAt());
    }
}
