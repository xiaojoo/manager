package com.enterprise.manager.modules.requirement.service;

import com.enterprise.manager.modules.project.enums.ProjectRole;
import com.enterprise.manager.modules.requirement.dto.RequirementAction;
import com.enterprise.manager.modules.requirement.entity.Requirement;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.security.CurrentUser;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

/**
 * 工作流策略（纯函数，无状态）：
 * 依据“项目角色 + 资源范围 + 关系（提出人/业务负责人/创建人/当前执行人）+ 当前状态”计算可执行动作。
 * 仅用于生成前端按钮提示；所有写操作在服务层再次独立校验，默认拒绝。
 */
public final class WorkflowPolicy {

    /** 实施前（尚未开始执行）的状态：评估与需求内容在这些状态下可调整。 */
    public static final Set<RequirementStatus> PRE_WORK_STATUSES = EnumSet.of(
            RequirementStatus.DRAFT, RequirementStatus.SUBMITTED, RequirementStatus.TRIAGE, RequirementStatus.OPEN);

    /** 验收清单可维护的状态：待验收之后冻结，等待验收人对照确认。 */
    public static final Set<RequirementStatus> CHECKLIST_EDITABLE_STATUSES = EnumSet.of(
            RequirementStatus.DRAFT, RequirementStatus.SUBMITTED, RequirementStatus.TRIAGE, RequirementStatus.OPEN,
            RequirementStatus.IN_PROGRESS, RequirementStatus.ON_HOLD, RequirementStatus.REWORK);

    private WorkflowPolicy() {
    }

    public static boolean isLead(ProjectRole role) {
        return role == ProjectRole.PROJECT_ADMIN || role == ProjectRole.PROJECT_MANAGER;
    }

    public static boolean isAdmin(ProjectRole role) {
        return role == ProjectRole.PROJECT_ADMIN;
    }

    /** 关系：提出人、业务负责人或创建人（任一即视为需求参与方）。 */
    public static boolean isParticipant(Requirement r, Long employeeId) {
        return employeeId != null && (employeeId.equals(r.getRequesterId())
                || employeeId.equals(r.getBusinessOwnerId())
                || employeeId.equals(r.getCreatedBy()));
    }

    public static boolean isAssignee(Requirement r, Long employeeId) {
        return employeeId != null && employeeId.equals(r.getAssigneeId());
    }

    public static boolean isOverdue(Requirement r, LocalDate today) {
        return r.getDueDate() != null
                && r.getDueDate().isBefore(today)
                && !r.getStatus().isTerminal()
                && r.getStatus() != RequirementStatus.REJECTED;
    }

    /**
     * 计算当前用户在该需求上可执行的动作；非有效项目成员一律返回空列表（治理管理员只读）。
     */
    public static List<RequirementAction> allowedActions(Requirement r, CurrentUser actor, ProjectRole projectRole) {
        if (projectRole == null || actor == null) {
            return List.of();
        }
        Long me = actor.employeeId();
        RequirementStatus st = r.getStatus();
        boolean lead = isLead(projectRole);
        boolean participant = isParticipant(r, me);
        boolean assignee = isAssignee(r, me);
        boolean requesterOrOwner = me.equals(r.getRequesterId()) || me.equals(r.getBusinessOwnerId());

        List<RequirementAction> actions = new ArrayList<>();

        if (PRE_WORK_STATUSES.contains(st) && (lead || participant)) {
            actions.add(RequirementAction.EDIT);
        }
        if (st == RequirementStatus.DRAFT && (participant || lead)) {
            actions.add(RequirementAction.SUBMIT);
        }
        if ((st == RequirementStatus.SUBMITTED || st == RequirementStatus.TRIAGE || st == RequirementStatus.OPEN)
                && r.getAssigneeId() == null && (requesterOrOwner || lead)) {
            actions.add(RequirementAction.WITHDRAW);
        }
        if (st == RequirementStatus.SUBMITTED && lead) {
            actions.add(RequirementAction.START_TRIAGE);
        }
        if (st == RequirementStatus.TRIAGE && lead) {
            actions.add(RequirementAction.ACCEPT_POOL);
        }
        if (st == RequirementStatus.OPEN && r.getAssigneeId() == null) {
            if (lead) {
                actions.add(RequirementAction.ASSIGN);
            }
            if (projectRole == ProjectRole.EXECUTOR) {
                actions.add(RequirementAction.CLAIM);
            }
        }
        if ((st == RequirementStatus.SUBMITTED || st == RequirementStatus.TRIAGE || st == RequirementStatus.OPEN)
                && r.getAssigneeId() == null && lead) {
            actions.add(RequirementAction.REJECT);
        }
        if (st == RequirementStatus.IN_PROGRESS && (assignee || lead)) {
            actions.add(RequirementAction.HOLD);
        }
        if (st == RequirementStatus.ON_HOLD && (assignee || lead)) {
            actions.add(RequirementAction.RESUME);
        }
        if ((st == RequirementStatus.IN_PROGRESS || st == RequirementStatus.REWORK) && assignee) {
            actions.add(RequirementAction.UPDATE_PROGRESS);
            actions.add(RequirementAction.SUBMIT_ACCEPTANCE);
        }
        if (st == RequirementStatus.IN_REVIEW && assignee && r.isAiConfirmPending()) {
            actions.add(RequirementAction.CONFIRM_AI_COMPLETE);
        }
        if ((st == RequirementStatus.IN_PROGRESS || st == RequirementStatus.REWORK || st == RequirementStatus.IN_REVIEW)
                && assignee) {
            actions.add(RequirementAction.CLOSE_MANUALLY);
        }
        if (st == RequirementStatus.IN_REVIEW && (projectRole == ProjectRole.ACCEPTOR || lead)) {
            actions.add(RequirementAction.ACCEPT_PASS);
            actions.add(RequirementAction.ACCEPT_REWORK);
        }
        if ((st == RequirementStatus.REJECTED || st == RequirementStatus.DONE) && lead) {
            actions.add(RequirementAction.REOPEN);
        }
        if (st != RequirementStatus.DONE && st != RequirementStatus.REJECTED && st != RequirementStatus.CANCELLED
                && (lead || requesterOrOwner)) {
            actions.add(RequirementAction.CANCEL);
        }
        if ((st == RequirementStatus.IN_PROGRESS || st == RequirementStatus.REWORK || st == RequirementStatus.ON_HOLD)
                && (assignee || requesterOrOwner || lead)) {
            actions.add(RequirementAction.TRANSFER);
        }
        actions.add(RequirementAction.COMMENT);
        if (PRE_WORK_STATUSES.contains(st) && (lead || requesterOrOwner)) {
            actions.add(RequirementAction.EDIT_EVALUATION);
        }
        if (CHECKLIST_EDITABLE_STATUSES.contains(st) && (lead || requesterOrOwner || assignee)) {
            actions.add(RequirementAction.EDIT_CHECKLIST);
        }
        return List.copyOf(actions);
    }
}
