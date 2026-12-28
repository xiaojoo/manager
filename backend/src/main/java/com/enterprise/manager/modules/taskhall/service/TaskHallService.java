package com.enterprise.manager.modules.taskhall.service;

import com.enterprise.manager.common.exception.BadRequestException;
import com.enterprise.manager.common.exception.ConflictException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.identity.api.EmployeeRef;
import com.enterprise.manager.modules.identity.api.IdentityQueryApi;
import com.enterprise.manager.modules.taskhall.dto.TaskHallCreateRequest;
import com.enterprise.manager.modules.taskhall.dto.TaskHallMeResponse;
import com.enterprise.manager.modules.taskhall.dto.TaskHallOverviewResponse;
import com.enterprise.manager.modules.taskhall.dto.TaskHallRankingResponse;
import com.enterprise.manager.modules.taskhall.dto.TaskHallStatsResponse;
import com.enterprise.manager.modules.taskhall.dto.TaskHallTaskResponse;
import com.enterprise.manager.modules.taskhall.entity.TaskHallRanking;
import com.enterprise.manager.modules.taskhall.entity.TaskHallTask;
import com.enterprise.manager.modules.taskhall.enums.TaskStatus;
import com.enterprise.manager.modules.taskhall.repository.TaskHallRankingRepository;
import com.enterprise.manager.modules.taskhall.repository.TaskHallTaskRepository;
import com.enterprise.manager.security.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/** 任务大厅服务：悬赏列表、天骄榜与原子接榜。 */
@Service
public class TaskHallService {

    private static final Comparator<TaskHallTask> TASK_ORDER = Comparator
            .comparingInt((TaskHallTask t) -> switch (t.getStatus()) {
                case OPEN -> 0;
                case CLAIMED -> 1;
                case DONE -> 2;
            })
            .thenComparing(TaskHallTask::getDeadline)
            .thenComparing(TaskHallTask::getId);

    private final TaskHallTaskRepository taskRepository;
    private final TaskHallRankingRepository rankingRepository;
    private final IdentityQueryApi identityQueryApi;

    public TaskHallService(TaskHallTaskRepository taskRepository, TaskHallRankingRepository rankingRepository,
                           IdentityQueryApi identityQueryApi) {
        this.taskRepository = taskRepository;
        this.rankingRepository = rankingRepository;
        this.identityQueryApi = identityQueryApi;
    }

    @Transactional(readOnly = true)
    public TaskHallOverviewResponse overview(CurrentUser actor) {
        List<TaskHallTaskResponse> tasks = taskRepository.findAllByOrderByIdAsc().stream()
                .sorted(TASK_ORDER)
                .map(task -> toResponse(task, actor))
                .toList();
        List<TaskHallRankingResponse> rankings = buildRankings(actor);
        long open = tasks.stream().filter(t -> "OPEN".equals(t.status())).count();
        long claimed = tasks.stream().filter(t -> "CLAIMED".equals(t.status())).count();
        long done = tasks.stream().filter(t -> "DONE".equals(t.status())).count();
        long openReward = taskRepository.sumRewardPointsByStatus(TaskStatus.OPEN);
        TaskHallStatsResponse stats = new TaskHallStatsResponse(tasks.size(), (int) open, (int) claimed, (int) done,
                openReward);
        TaskHallRankingResponse mine = rankings.stream()
                .filter(r -> r.employeeId().equals(actor.employeeId()))
                .findFirst()
                .orElse(null);
        TaskHallMeResponse me = new TaskHallMeResponse(
                actor.employeeId(),
                actor.name(),
                mine == null ? 0 : mine.rank(),
                mine == null ? 0 : mine.points(),
                mine == null ? 0 : mine.completedTasks(),
                mine == null ? 0 : mine.streakDays(),
                mine == null ? "初入江湖" : mine.honorTitle(),
                taskRepository.countByClaimerId(actor.employeeId()),
                taskRepository.countByClaimerIdAndStatus(actor.employeeId(), TaskStatus.CLAIMED));
        return new TaskHallOverviewResponse(tasks, rankings, stats, me);
    }

    @Transactional(readOnly = true)
    public TaskHallTaskResponse get(Long id, CurrentUser actor) {
        TaskHallTask task = taskRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("悬赏任务不存在"));
        return toResponse(task, actor);
    }

    @Transactional
    public TaskHallTaskResponse create(TaskHallCreateRequest request, CurrentUser actor) {
        String requirements = normalizeRequirements(request.requirements());
        if (requirements.isBlank()) {
            throw new BadRequestException("请至少填写一条试炼要求");
        }
        String rewardTitle = request.rewardTitle() == null ? null : request.rewardTitle().trim();
        if (rewardTitle != null && rewardTitle.isEmpty()) {
            rewardTitle = null;
        }
        TaskHallTask task = new TaskHallTask(
                request.title().trim(),
                request.summary().trim(),
                request.description().trim(),
                requirements,
                request.category(),
                request.rarity(),
                request.rewardPoints(),
                rewardTitle,
                request.deadline(),
                TaskStatus.OPEN,
                actor.name(),
                null,
                null,
                null,
                null,
                actor.employeeId());
        return toResponse(taskRepository.save(task), actor);
    }

    @Transactional
    public TaskHallTaskResponse claim(Long id, CurrentUser actor) {
        TaskHallTask before = taskRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("悬赏任务不存在"));
        if (before.getIssuerId() != null && before.getIssuerId().equals(actor.employeeId())) {
            throw new ConflictException("不能接自己发布的悬赏，去挑一桩其他道友的发榜吧");
        }
        Instant now = Instant.now();
        int updated = taskRepository.claimAtomic(id, actor.employeeId(), actor.name(), TaskStatus.OPEN,
                TaskStatus.CLAIMED, now);
        TaskHallTask task = taskRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("悬赏任务不存在"));
        if (updated == 0) {
            if (task.getStatus() == TaskStatus.CLAIMED && actor.employeeId().equals(task.getClaimerId())) {
                return toResponse(task, actor);
            }
            if (task.getStatus() == TaskStatus.DONE) {
                throw new ConflictException("该悬赏已结榜，去挑一桩新的任务吧");
            }
            throw new ConflictException("手慢了，该悬赏已被其他道友接榜");
        }
        return toResponse(task, actor);
    }

    private List<TaskHallRankingResponse> buildRankings(CurrentUser actor) {
        List<TaskHallRanking> rows = rankingRepository.findAllByOrderByPointsDescCompletedTasksDescEmployeeIdAsc();
        Set<Long> ids = rows.stream().map(TaskHallRanking::getEmployeeId).collect(Collectors.toSet());
        Map<Long, EmployeeRef> employees = identityQueryApi.findAllById(ids).values().stream()
                .collect(Collectors.toMap(EmployeeRef::id, Function.identity()));
        List<TaskHallRankingResponse> result = new ArrayList<>();
        int rank = 0;
        for (TaskHallRanking row : rows) {
            rank++;
            EmployeeRef employee = employees.get(row.getEmployeeId());
            result.add(new TaskHallRankingResponse(
                    rank,
                    row.getEmployeeId(),
                    employee == null ? "未知道友" : employee.name(),
                    employee == null ? "" : employee.title(),
                    row.getPoints(),
                    row.getCompletedTasks(),
                    row.getStreakDays(),
                    row.getHonorTitle(),
                    row.getEmployeeId().equals(actor.employeeId())));
        }
        return result;
    }

    private String normalizeRequirements(String raw) {
        if (raw == null) {
            return "";
        }
        return Arrays.stream(raw.split("\\r?\\n"))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .collect(Collectors.joining("\n"));
    }

    private TaskHallTaskResponse toResponse(TaskHallTask task, CurrentUser actor) {
        List<String> requirements = normalizeRequirements(task.getRequirements()).lines().toList();
        long remainingDays = ChronoUnit.DAYS.between(LocalDate.now(), task.getDeadline());
        boolean issuedByMe = task.getIssuerId() != null && task.getIssuerId().equals(actor.employeeId());
        return new TaskHallTaskResponse(
                task.getId(),
                task.getTitle(),
                task.getSummary(),
                task.getDescription(),
                requirements,
                task.getCategory().name(),
                task.getCategory().getLabel(),
                task.getRarity().name(),
                task.getRarity().getLabel(),
                task.getRewardPoints(),
                task.getRewardTitle(),
                task.getDeadline(),
                remainingDays,
                task.getStatus().name(),
                task.getStatus().getLabel(),
                task.getIssuerName(),
                task.getClaimerId(),
                task.getClaimerName(),
                task.getClaimedAt(),
                task.getCompletedAt(),
                actor.employeeId().equals(task.getClaimerId()),
                task.getStatus() == TaskStatus.OPEN && !issuedByMe,
                issuedByMe);
    }
}