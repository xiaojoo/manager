package com.enterprise.manager.modules.requirement.service;

import com.enterprise.manager.modules.project.enums.ProjectRole;
import com.enterprise.manager.modules.requirement.dto.RequirementAction;
import com.enterprise.manager.modules.requirement.entity.Requirement;
import com.enterprise.manager.modules.requirement.enums.RequirementPriority;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.modules.requirement.enums.RequirementType;
import com.enterprise.manager.security.CurrentUser;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/** 工作流策略纯函数测试：按角色 / 关系 / 状态计算可执行动作与逾期判断。 */
class WorkflowPolicyTest {

    private static final CurrentUser REQUESTER = new CurrentUser(100L, "REQ", "提出人", Set.of());
    private static final CurrentUser OWNER = new CurrentUser(101L, "OWN", "业务负责人", Set.of());
    private static final CurrentUser ASSIGNEE = new CurrentUser(102L, "DEV", "执行人", Set.of());
    private static final CurrentUser OTHER = new CurrentUser(103L, "OTH", "其他成员", Set.of());
    private static final CurrentUser LEAD = new CurrentUser(104L, "PM", "项目经理", Set.of());

    private Requirement requirement(RequirementStatus status) {
        Requirement r = new Requirement(1L, "测试需求", RequirementType.FEATURE, RequirementPriority.HIGH, 100L, 100L);
        r.setBusinessOwnerId(101L);
        r.setStatus(status);
        return r;
    }

    private List<RequirementAction> actions(Requirement r, CurrentUser actor, ProjectRole role) {
        return WorkflowPolicy.allowedActions(r, actor, role);
    }

    @Test
    void draftAllowsRequesterToEditAndSubmitButExecutorOnlyComments() {
        Requirement r = requirement(RequirementStatus.DRAFT);
        assertThat(actions(r, REQUESTER, ProjectRole.EXECUTOR))
                .contains(RequirementAction.EDIT, RequirementAction.SUBMIT, RequirementAction.CANCEL,
                        RequirementAction.EDIT_EVALUATION, RequirementAction.EDIT_CHECKLIST, RequirementAction.COMMENT);
        assertThat(actions(r, OWNER, ProjectRole.ACCEPTOR)).contains(RequirementAction.EDIT, RequirementAction.SUBMIT);
        assertThat(actions(r, OTHER, ProjectRole.EXECUTOR)).containsExactly(RequirementAction.COMMENT);
        assertThat(actions(r, LEAD, ProjectRole.PROJECT_MANAGER)).contains(RequirementAction.SUBMIT);
    }

    @Test
    void openUnassignedSupportsClaimByExecutorAndAssignByLead() {
        Requirement r = requirement(RequirementStatus.OPEN);
        assertThat(actions(r, OTHER, ProjectRole.EXECUTOR)).contains(RequirementAction.CLAIM);
        assertThat(actions(r, LEAD, ProjectRole.PROJECT_MANAGER))
                .contains(RequirementAction.ASSIGN, RequirementAction.REJECT);
        assertThat(actions(r, REQUESTER, ProjectRole.EXECUTOR)).contains(RequirementAction.WITHDRAW);
        assertThat(actions(r, OTHER, ProjectRole.ACCEPTOR)).containsExactly(RequirementAction.COMMENT);
    }

    @Test
    void inProgressOnlyAllowsAssigneeToReportProgressAndSubmitAcceptance() {
        Requirement r = requirement(RequirementStatus.IN_PROGRESS);
        r.setAssigneeId(ASSIGNEE.employeeId());
        assertThat(actions(r, ASSIGNEE, ProjectRole.EXECUTOR)).contains(
                RequirementAction.UPDATE_PROGRESS, RequirementAction.SUBMIT_ACCEPTANCE,
                RequirementAction.HOLD, RequirementAction.TRANSFER);
        assertThat(actions(r, REQUESTER, ProjectRole.EXECUTOR)).doesNotContain(
                RequirementAction.UPDATE_PROGRESS, RequirementAction.SUBMIT_ACCEPTANCE);
        assertThat(actions(r, LEAD, ProjectRole.PROJECT_ADMIN)).contains(RequirementAction.HOLD);
    }

    @Test
    void inReviewOnlyAcceptorOrLeadCanDecide() {
        Requirement r = requirement(RequirementStatus.IN_REVIEW);
        r.setAssigneeId(ASSIGNEE.employeeId());
        assertThat(actions(r, OTHER, ProjectRole.ACCEPTOR))
                .contains(RequirementAction.ACCEPT_PASS, RequirementAction.ACCEPT_REWORK);
        assertThat(actions(r, LEAD, ProjectRole.PROJECT_ADMIN))
                .contains(RequirementAction.ACCEPT_PASS, RequirementAction.ACCEPT_REWORK);
        assertThat(actions(r, ASSIGNEE, ProjectRole.EXECUTOR)).doesNotContain(
                RequirementAction.ACCEPT_PASS, RequirementAction.ACCEPT_REWORK);
    }

    @Test
    void doneAllowsLeadToReopenAndGovernanceAdminHasNoActions() {
        Requirement r = requirement(RequirementStatus.DONE);
        assertThat(actions(r, LEAD, ProjectRole.PROJECT_MANAGER)).contains(RequirementAction.REOPEN);
        assertThat(actions(r, REQUESTER, ProjectRole.EXECUTOR)).containsExactly(RequirementAction.COMMENT);
        // 非项目成员（治理管理员只读）没有任何动作
        assertThat(actions(r, REQUESTER, null)).isEmpty();
        assertThat(actions(r, null, ProjectRole.PROJECT_ADMIN)).isEmpty();
    }

    @Test
    void overdueIgnoresTerminalAndRejectedStatuses() {
        LocalDate today = LocalDate.of(2026, 12, 18);
        Requirement r = requirement(RequirementStatus.IN_PROGRESS);
        r.setDueDate(today.minusDays(1));
        assertThat(WorkflowPolicy.isOverdue(r, today)).isTrue();
        r.setDueDate(today);
        assertThat(WorkflowPolicy.isOverdue(r, today)).isFalse();
        r.setDueDate(today.minusDays(1));
        r.setStatus(RequirementStatus.DONE);
        assertThat(WorkflowPolicy.isOverdue(r, today)).isFalse();
        r.setStatus(RequirementStatus.REJECTED);
        assertThat(WorkflowPolicy.isOverdue(r, today)).isFalse();
        r.setStatus(RequirementStatus.CANCELLED);
        assertThat(WorkflowPolicy.isOverdue(r, today)).isFalse();
        r.setDueDate(null);
        r.setStatus(RequirementStatus.IN_PROGRESS);
        assertThat(WorkflowPolicy.isOverdue(r, today)).isFalse();
    }
}