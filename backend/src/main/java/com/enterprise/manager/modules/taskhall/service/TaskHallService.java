package com.enterprise.manager.modules.taskhall.service;

import com.enterprise.manager.common.exception.BadRequestException;
import com.enterprise.manager.common.exception.ConflictException;
import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.attachment.api.AttachmentApi;
import com.enterprise.manager.modules.attachment.api.AttachmentResponse;
import com.enterprise.manager.modules.identity.api.EmployeeRef;
import com.enterprise.manager.modules.identity.api.IdentityQueryApi;
import com.enterprise.manager.modules.taskhall.dto.TaskHallApproveRequest;
import com.enterprise.manager.modules.taskhall.dto.TaskHallCommentRequest;
import com.enterprise.manager.modules.taskhall.dto.TaskHallCommentResponse;
import com.enterprise.manager.modules.taskhall.dto.TaskHallCommentStatusRequest;
import com.enterprise.manager.modules.taskhall.dto.TaskHallCreateRequest;
import com.enterprise.manager.modules.taskhall.dto.TaskHallEventResponse;
import com.enterprise.manager.modules.taskhall.dto.TaskHallMeResponse;
import com.enterprise.manager.modules.taskhall.dto.TaskHallOverviewResponse;
import com.enterprise.manager.modules.taskhall.dto.TaskHallRankingResponse;
import com.enterprise.manager.modules.taskhall.dto.TaskHallRejectRequest;
import com.enterprise.manager.modules.taskhall.dto.TaskHallStatsResponse;
import com.enterprise.manager.modules.taskhall.dto.TaskHallSubmitRequest;
import com.enterprise.manager.modules.taskhall.dto.TaskHallTaskResponse;
import com.enterprise.manager.modules.taskhall.entity.TaskHallComment;
import com.enterprise.manager.modules.taskhall.entity.TaskHallEvent;
import com.enterprise.manager.modules.taskhall.entity.TaskHallRanking;
import com.enterprise.manager.modules.taskhall.entity.TaskHallTask;
import com.enterprise.manager.modules.taskhall.enums.TaskHallEventType;
import com.enterprise.manager.modules.taskhall.enums.TaskStatus;
import com.enterprise.manager.modules.taskhall.repository.TaskHallCommentRepository;
import com.enterprise.manager.modules.taskhall.repository.TaskHallEventRepository;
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

/** 任务大厅服务：悬赏列表、天骄榜、原子接榜与交付审批流程。 */
@Service
public class TaskHallService {

    private static final Comparator<TaskHallTask> TASK_ORDER = Comparator
            .comparingInt((TaskHallTask t) -> switch (t.getStatus()) {
                case OPEN -> 0;
                case CLAIMED -> 1;
                case SUBMITTED -> 2;
                case APPROVED -> 3;
                case DONE -> 4;
            })
            .thenComparing(TaskHallTask::getDeadline)
            .thenComparing(TaskHallTask::getId);

    private final TaskHallTaskRepository taskRepository;
    private final TaskHallRankingRepository rankingRepository;
    private final TaskHallEventRepository eventRepository;
    private final TaskHallCommentRepository commentRepository;
    private final AttachmentApi attachmentApi;
    private final IdentityQueryApi identityQueryApi;

    public TaskHallService(TaskHallTaskRepository taskRepository, TaskHallRankingRepository rankingRepository,
                           TaskHallEventRepository eventRepository, TaskHallCommentRepository commentRepository,
                           AttachmentApi attachmentApi, IdentityQueryApi identityQueryApi) {
        this.taskRepository = taskRepository;
        this.rankingRepository = rankingRepository;
        this.eventRepository = eventRepository;
        this.commentRepository = commentRepository;
        this.attachmentApi = attachmentApi;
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
        long active = tasks.stream().filter(t -> !"OPEN".equals(t.status()) && !"DONE".equals(t.status())).count();
        long done = tasks.stream().filter(t -> "DONE".equals(t.status())).count();
        long openReward = taskRepository.sumRewardPointsByStatus(TaskStatus.OPEN);
        TaskHallStatsResponse stats = new TaskHallStatsResponse(tasks.size(), (int) open, (int) active, (int) done,
                openReward);
        TaskHallRankingResponse mine = rankings.stream()
                .filter(r -> r.employeeId().equals(actor.employeeId()))
                .findFirst()
                .orElse(null);
        long myInProgress = tasks.stream()
                .filter(t -> t.claimedByMe() && !"DONE".equals(t.status()))
                .count();
        TaskHallMeResponse me = new TaskHallMeResponse(
                actor.employeeId(),
                actor.name(),
                mine == null ? 0 : mine.rank(),
                mine == null ? 0 : mine.points(),
                mine == null ? 0 : mine.completedTasks(),
                mine == null ? 0 : mine.streakDays(),
                mine == null ? "初入江湖" : mine.honorTitle(),
                taskRepository.countByClaimerId(actor.employeeId()),
                myInProgress);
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
        TaskHallTask task = taskRepository.save(new TaskHallTask(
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
                actor.employeeId()));
        recordEvent(task.getId(), actor, TaskHallEventType.PUBLISH, "发布了悬赏「" + task.getTitle() + "」");
        return toResponse(task, actor);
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
        recordEvent(id, actor, TaskHallEventType.CLAIM, "接下了此悬赏，开始历练");
        return toResponse(task, actor);
    }

    @Transactional
    public TaskHallTaskResponse submit(Long id, TaskHallSubmitRequest request, CurrentUser actor) {
        TaskHallTask task = requireTask(id);
        if (!actor.employeeId().equals(task.getClaimerId())) {
            throw new ForbiddenException("只有接榜人可以提交交付");
        }
        if (task.getStatus() != TaskStatus.CLAIMED) {
            throw new ConflictException("当前悬赏不在进行中，无法提交交付");
        }
        String note = request.note() == null ? "" : request.note().trim();
        if (note.isEmpty()) {
            throw new BadRequestException("请填写交付说明");
        }
        attachmentApi.bindToTaskHall(request.attachmentIds(), id, actor.employeeId());
        Instant now = Instant.now();
        task.submitDelivery(note, now);
        taskRepository.save(task);
        recordEvent(id, actor, TaskHallEventType.SUBMIT, "提交交付说明：" + note);
        return toResponse(task, actor);
    }

    /** 接榜人在悬赏关闭前继续追加交付说明与附件（累计保存，每次追加记录动态）。 */
    @Transactional
    public TaskHallTaskResponse appendDelivery(Long id, TaskHallSubmitRequest request, CurrentUser actor) {
        TaskHallTask task = requireTask(id);
        if (!actor.employeeId().equals(task.getClaimerId())) {
            throw new ForbiddenException("只有接榜人可以追加交付内容");
        }
        if (task.getStatus() == TaskStatus.DONE) {
            throw new ConflictException("悬赏已结榜，无法继续追加交付");
        }
        if (task.getStatus() != TaskStatus.SUBMITTED && task.getStatus() != TaskStatus.APPROVED) {
            throw new ConflictException("请先提交交付，再追加内容");
        }
        String note = request.note() == null ? "" : request.note().trim();
        if (note.isEmpty()) {
            throw new BadRequestException("请填写追加交付内容");
        }
        String existing = task.getSubmissionNote() == null ? "" : task.getSubmissionNote();
        String combined = existing.isEmpty() ? note : existing + "\n\n【追加】" + note;
        if (combined.length() > 10000) {
            throw new BadRequestException("交付内容累计不超过 10000 字，请精简后追加");
        }
        attachmentApi.bindToTaskHall(request.attachmentIds(), id, actor.employeeId());
        task.appendDelivery(combined);
        taskRepository.save(task);
        recordEvent(id, actor, TaskHallEventType.APPEND, "追加交付说明：" + note);
        return toResponse(task, actor);
    }

    /** 任何员工均可发表评论，评论关闭后禁止新增（历史评论仍保留可见）。 */
    @Transactional
    public TaskHallTaskResponse addComment(Long id, TaskHallCommentRequest request, CurrentUser actor) {
        TaskHallTask task = requireTask(id);
        if (task.isCommentsClosed()) {
            throw new ConflictException("该悬赏已关闭评论");
        }
        String content = request.content() == null ? "" : request.content().trim();
        if (content.isEmpty()) {
            throw new BadRequestException("请填写评论内容");
        }
        if (content.length() > 1000) {
            throw new BadRequestException("评论内容不超过 1000 字");
        }
        Integer rating = request.rating();
        if (rating != null && (rating < 1 || rating > 5)) {
            throw new BadRequestException("星级评分需在 1-5 星之间");
        }
        TaskHallComment saved = commentRepository.save(new TaskHallComment(id, actor.employeeId(), actor.name(),
                content, rating));
        attachmentApi.bindToTaskHallComment(request.attachmentIds(), saved.getId(), actor.employeeId());
        return toResponse(task, actor);
    }

    /** 发榜人或平台管理员可关闭/重新开启评论。 */
    @Transactional
    public TaskHallTaskResponse setCommentsClosed(Long id, TaskHallCommentStatusRequest request, CurrentUser actor) {
        TaskHallTask task = requireTask(id);
        boolean isIssuer = task.getIssuerId() != null && task.getIssuerId().equals(actor.employeeId());
        if (!isIssuer && !actor.isPlatformAdmin()) {
            throw new ForbiddenException("只有发榜人或平台管理员可以关闭评论");
        }
        boolean nextClosed = Boolean.TRUE.equals(request.closed());
        if (task.isCommentsClosed() == nextClosed) {
            return toResponse(task, actor);
        }
        task.setCommentsClosed(nextClosed);
        taskRepository.save(task);
        recordEvent(id, actor, nextClosed ? TaskHallEventType.COMMENT_CLOSED : TaskHallEventType.COMMENT_OPENED,
                nextClosed ? "关闭了悬赏评论" : "重新开启了悬赏评论");
        return toResponse(task, actor);
    }

    @Transactional
    public TaskHallTaskResponse approve(Long id, TaskHallApproveRequest request, CurrentUser actor) {
        TaskHallTask task = requireIssuerTask(id, actor);
        if (task.getStatus() != TaskStatus.SUBMITTED) {
            throw new ConflictException("当前悬赏不在待审批状态");
        }
        String note = request.note() == null ? null : request.note().trim();
        if (note != null && note.isEmpty()) {
            note = null;
        }
        Instant now = Instant.now();
        task.approveDelivery(request.score(), note, now);
        taskRepository.save(task);
        String content = "审批通过，评分 " + request.score() + " 分" + (note == null ? "" : "：" + note);
        recordEvent(id, actor, TaskHallEventType.APPROVE, content);
        return toResponse(task, actor);
    }

    @Transactional
    public TaskHallTaskResponse reject(Long id, TaskHallRejectRequest request, CurrentUser actor) {
        TaskHallTask task = requireIssuerTask(id, actor);
        if (task.getStatus() != TaskStatus.SUBMITTED) {
            throw new ConflictException("当前悬赏不在待审批状态");
        }
        String note = request.note() == null ? "" : request.note().trim();
        if (note.isEmpty()) {
            throw new BadRequestException("请填写退回原因");
        }
        task.rejectDelivery();
        taskRepository.save(task);
        recordEvent(id, actor, TaskHallEventType.REJECT, "退回修改：" + note);
        return toResponse(task, actor);
    }

    @Transactional
    public TaskHallTaskResponse close(Long id, CurrentUser actor) {
        TaskHallTask task = requireIssuerTask(id, actor);
        if (task.getStatus() != TaskStatus.APPROVED) {
            throw new ConflictException("请先审批通过交付，再关闭悬赏");
        }
        Instant now = Instant.now();
        task.close(now);
        taskRepository.save(task);
        Long claimerId = task.getClaimerId();
        if (claimerId != null) {
            TaskHallRanking ranking = rankingRepository.findByEmployeeId(claimerId)
                    .orElseGet(() -> new TaskHallRanking(claimerId, 0, 0, 1, "初入江湖"));
            ranking.award(task.getRewardPoints());
            rankingRepository.save(ranking);
        }
        String content = "关闭悬赏" + (task.getClaimerName() == null ? "" :
                "，向 " + task.getClaimerName() + " 发放 " + task.getRewardPoints() + " 功勋");
        recordEvent(id, actor, TaskHallEventType.CLOSE, content);
        return toResponse(task, actor);
    }

    private TaskHallTask requireTask(Long id) {
        return taskRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("悬赏任务不存在"));
    }

    private TaskHallTask requireIssuerTask(Long id, CurrentUser actor) {
        TaskHallTask task = requireTask(id);
        if (task.getIssuerId() == null || !task.getIssuerId().equals(actor.employeeId())) {
            throw new ForbiddenException("只有发榜人可以审批和关闭悬赏");
        }
        return task;
    }

    private void recordEvent(Long taskId, CurrentUser actor, TaskHallEventType type, String content) {
        eventRepository.save(new TaskHallEvent(taskId, actor.employeeId(), actor.name(), type, content));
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
        List<AttachmentResponse> attachments = attachmentApi.listForTaskHall(task.getId());
        List<TaskHallEventResponse> events = eventRepository.findByTaskIdOrderByCreatedAtAscIdAsc(task.getId()).stream()
                .map(event -> new TaskHallEventResponse(
                        event.getId(),
                        event.getType().name(),
                        event.getType().getLabel(),
                        event.getActorId(),
                        event.getActorName(),
                        event.getContent(),
                        event.getCreatedAt()))
                .toList();
        List<TaskHallComment> commentRows = commentRepository.findByTaskIdOrderByCreatedAtAscIdAsc(task.getId());
        Map<Long, List<AttachmentResponse>> commentAttachments = attachmentApi.listForTaskHallComments(
                commentRows.stream().map(TaskHallComment::getId).toList());
        List<TaskHallCommentResponse> comments = commentRows.stream()
                .map(comment -> new TaskHallCommentResponse(
                        comment.getId(),
                        comment.getAuthorId(),
                        comment.getAuthorName(),
                        comment.getContent(),
                        comment.getRating(),
                        commentAttachments.getOrDefault(comment.getId(), List.of()),
                        comment.getCreatedAt()))
                .toList();
        boolean canManageComments = issuedByMe || actor.isPlatformAdmin();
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
                issuedByMe,
                task.getSubmissionNote(),
                task.getSubmittedAt(),
                task.getReviewNote(),
                task.getReviewScore(),
                task.getReviewedAt(),
                task.getClosedAt(),
                task.isCommentsClosed(),
                canManageComments,
                attachments,
                events,
                comments);
    }
}