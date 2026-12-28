package com.enterprise.manager.modules.topology.service;

import com.enterprise.manager.modules.evaluation.entity.AcceptanceRecord;
import com.enterprise.manager.modules.evaluation.enums.AcceptanceConclusion;
import com.enterprise.manager.modules.identity.api.EmployeeRef;
import com.enterprise.manager.modules.project.api.ProjectRef;
import com.enterprise.manager.modules.requirement.entity.Requirement;
import com.enterprise.manager.modules.requirement.entity.RequirementActivity;
import com.enterprise.manager.modules.requirement.enums.ActivityType;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.modules.topology.dto.EmployeeWorkflowTopologyResponse.CodeChangeNode;
import com.enterprise.manager.modules.topology.dto.EmployeeWorkflowTopologyResponse.FileNode;
import com.enterprise.manager.modules.topology.dto.EmployeeWorkflowTopologyResponse.PersonNode;
import com.enterprise.manager.modules.topology.dto.EmployeeWorkflowTopologyResponse.ReleaseNode;
import com.enterprise.manager.modules.topology.dto.EmployeeWorkflowTopologyResponse.StageNode;
import com.enterprise.manager.modules.topology.dto.EmployeeWorkflowTopologyResponse.TaskNode;
import com.enterprise.manager.modules.topology.entity.CodeChange;
import com.enterprise.manager.modules.topology.entity.TaskRelease;
import com.enterprise.manager.modules.topology.repository.WorkflowRepository.Event;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** 一条需求的参与关系与交付时间线，按事实发生时间排序。 */
final class TaskWorkflow {

    static final Map<String, String> ACTIONS = Map.of(
            "EVALUATION_SAVED", "实施前评估", "CHECKLIST_UPDATED", "更新验收清单", "FEEDBACK_SUBMITTED", "交付反馈");

    private final Map<Long, EmployeeRef> people;
    private final Set<Long> patchedChanges;
    private final Map<Long, Set<String>> roles = new LinkedHashMap<>();
    private final List<StageNode> stages = new ArrayList<>();

    TaskWorkflow(Map<Long, EmployeeRef> people, Set<Long> patchedChanges) {
        this.people = people;
        this.patchedChanges = patchedChanges;
    }

    TaskNode build(Requirement task, ProjectRef project, List<RequirementActivity> activities,
                   List<AcceptanceRecord> reviews, List<CodeChange> changes, List<TaskRelease> releases,
                   List<Event> events) {
        PersonNode requester = person(task.getRequesterId(), "发起者");
        PersonNode owner = person(task.getBusinessOwnerId(), "业务负责人");
        PersonNode assignee = person(task.getAssigneeId(), "当前执行人");
        PersonNode tester = reviews.isEmpty() ? null : person(reviews.getLast().getReviewerId(), "测试 / 验收");

        stages.add(new StageNode("REQUEST", task.getId(), "需求发起", "done", requester.name(),
                task.getCreatedAt(), task.getTitle()));
        for (AcceptanceRecord review : reviews) {
            addReview(review);
        }
        for (RequirementActivity activity : activities) {
            // 创建、验收动作同时生成状态动态，优先使用包含轮次和评分的原始记录。
            if (activity.getActivityType() == ActivityType.CREATED) continue;
            if (!reviews.isEmpty() && activity.getFromStatus() == RequirementStatus.IN_REVIEW
                    && (activity.getToStatus() == RequirementStatus.DONE || activity.getToStatus() == RequirementStatus.REWORK)) {
                continue;
            }
            Long executor = activity.getActivityType() == ActivityType.CLAIMED
                    ? activity.getActorId() : activity.getAssignedToId();
            if (executor != null && !executor.equals(task.getAssigneeId())) {
                person(executor, "曾执行");
            }
            var actor = person(activity.getActorId(), switch (activity.getActivityType()) {
                case ASSIGNED -> "分派人";
                case TRANSFERRED -> "转派人";
                default -> "参与者";
            });
            stages.add(new StageNode(activity.getActivityType().name(), activity.getId(), activityLabel(activity), "done",
                    actor.name(), activity.getCreatedAt(), activity.getDetail()));
        }
        for (Event event : events) {
            person(event.getActorId(), "参与者");
            stages.add(new StageNode(event.getAction(), event.getId(), ACTIONS.get(event.getAction()), "done",
                    event.getActorName(), event.getOccurredAt(), event.getSummary()));
        }

        List<CodeChangeNode> code = changes.stream().map(this::codeNode).toList();
        List<ReleaseNode> deployments = releases.stream().map(this::releaseNode).toList();
        // V2 只记录了变更状态。保留明确的发布事实，不把作者推断成发布人。
        for (CodeChange change : changes) {
            if ("RELEASED".equalsIgnoreCase(change.getStatus()) && deployments.stream()
                    .noneMatch(release -> change.getId().equals(release.codeChangeId()))) {
                stages.add(new StageNode("RELEASE", null, "发布标记", "done", null, change.getOccurredAt(),
                        "代码变更已标记发布 · " + change.getCommitSha()));
            }
        }
        stages.sort(Comparator.comparing(StageNode::occurredAt));
        // 重开后的交付单独判断。保留往期发布及其关联提交，避免旧版本被视为本轮已上线。
        var lastReopen = stages.stream().filter(stage -> stage.key().equals("REOPENED"))
                .map(StageNode::occurredAt).max(Comparator.naturalOrder());
        boolean released = stages.stream().anyMatch(stage -> stage.key().equals("RELEASE")
                && (lastReopen.isEmpty() || stage.occurredAt().isAfter(lastReopen.get())));
        if (!released) {
            stages.add(new StageNode("RELEASE", null, "发布", "pending", null, null,
                    lastReopen.isPresent() ? "本轮暂无发布记录" : "暂无发布记录"));
        }

        List<PersonNode> participants = roles.entrySet().stream()
                .map(entry -> describe(entry.getKey(), String.join("、", entry.getValue()))).toList();
        return new TaskNode(task.getId(), task.getProjectId(), project.code(), project.name(), task.getTitle(),
                task.getStatus().name(), task.getPriority().name(), task.getSpentHours(), task.getCreatedAt(),
                task.getCompletedAt(), requester, owner, assignee, tester, participants,
                List.copyOf(stages), code, deployments);
    }

    private void addReview(AcceptanceRecord review) {
        var reviewer = person(review.getReviewerId(), "测试 / 验收");
        boolean passed = review.getConclusion() == AcceptanceConclusion.PASS;
        String label = "第 " + review.getReviewRound() + " 轮" + (passed ? "验收通过" : "退回返工");
        String detail = "清单完成 " + review.getCompletionPercent().stripTrailingZeros().toPlainString()
                + "% · 质量 " + review.getQualityScore() + "/5";
        if (review.getCommentText() != null) detail += " · " + review.getCommentText();
        stages.add(new StageNode("TEST", review.getId(), label, passed ? "done" : "rework",
                reviewer.name(), review.getCreatedAt(), detail));
    }

    private CodeChangeNode codeNode(CodeChange change) {
        var author = person(change.getAuthorId(), "代码作者");
        stages.add(new StageNode("CODE", change.getId(), "代码变更", "done", author.name(), change.getOccurredAt(),
                change.getCommitSha() + " · " + change.getTitle()));
        List<FileNode> files = change.getFiles().stream()
                .map(file -> new FileNode(file.path(), file.insertedLines(), file.deletedLines())).toList();
        return new CodeChangeNode(change.getId(), change.getCommitSha(), change.getBranchName(), change.getTitle(),
                change.getSummary(), change.getChangedFiles(), change.getInsertedLines(), change.getDeletedLines(),
                change.getStatus(), author.name(), change.getOccurredAt(), patchedChanges.contains(change.getId()), files);
    }

    private ReleaseNode releaseNode(TaskRelease release) {
        var publisher = person(release.getPublisherId(), "发布人");
        stages.add(new StageNode("RELEASE", release.getId(), "发布", "done", publisher.name(), release.getReleasedAt(),
                release.getEnvironment() + " · " + release.getReleaseTag()));
        return new ReleaseNode(release.getId(), release.getCodeChangeId(), release.getReleaseTag(),
                release.getEnvironment(), release.getNotes(), publisher.name(), release.getReleasedAt());
    }

    private PersonNode person(Long id, String role) {
        if (id == null) return null;
        Set<String> responsibilities = roles.computeIfAbsent(id, ignored -> new LinkedHashSet<>());
        responsibilities.add(role);
        if (responsibilities.size() > 1) responsibilities.remove("参与者");
        return describe(id, role);
    }

    private PersonNode describe(Long id, String role) {
        EmployeeRef employee = people.get(id);
        return employee == null ? new PersonNode(id, null, "员工#" + id, null, role)
                : new PersonNode(id, employee.employeeNo(), employee.name(), employee.title(), role);
    }

    private static String activityLabel(RequirementActivity activity) {
        return switch (activity.getActivityType()) {
            case CREATED -> "需求发起";
            case UPDATED -> "更新需求";
            case ASSIGNED -> "分派任务";
            case TRANSFERRED -> "转派任务";
            case CLAIMED -> "领取任务";
            case PROGRESS_UPDATED -> "登记工时";
            case COMMENTED -> "协作沟通";
            case WITHDRAWN -> "撤回需求";
            case REOPENED -> "重新打开";
            case STATUS_CHANGED -> switch (activity.getToStatus()) {
                case SUBMITTED -> "提交需求";
                case TRIAGE -> "开始分诊";
                case OPEN -> "待领取";
                case IN_PROGRESS -> "进行中";
                case IN_REVIEW -> "提交验收";
                case DONE -> "已完成";
                case REJECTED -> "已拒绝";
                case ON_HOLD -> "挂起";
                case REWORK -> "返工";
                case CANCELLED -> "取消";
                case DRAFT -> "草稿";
                case null -> "状态变更";
            };
        };
    }
}
