package com.enterprise.manager.modules.topology.service;

import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.evaluation.entity.AcceptanceRecord;
import com.enterprise.manager.modules.evaluation.repository.AcceptanceRecordRepository;
import com.enterprise.manager.modules.identity.api.EmployeeRef;
import com.enterprise.manager.modules.identity.api.IdentityQueryApi;
import com.enterprise.manager.modules.identity.dto.EmployeeResponse;
import com.enterprise.manager.modules.identity.service.EmployeeService;
import com.enterprise.manager.modules.project.api.ProjectAccessApi;
import com.enterprise.manager.modules.project.api.ProjectRef;
import com.enterprise.manager.modules.requirement.entity.Requirement;
import com.enterprise.manager.modules.requirement.entity.RequirementActivity;
import com.enterprise.manager.modules.requirement.repository.RequirementActivityRepository;
import com.enterprise.manager.modules.topology.dto.EmployeeWorkflowTopologyResponse;
import com.enterprise.manager.modules.topology.dto.EmployeeWorkflowTopologyResponse.EmployeeNode;
import com.enterprise.manager.modules.topology.dto.EmployeeWorkflowTopologyResponse.HrEventNode;
import com.enterprise.manager.modules.topology.dto.EmployeeWorkflowTopologyResponse.TaskNode;
import com.enterprise.manager.modules.topology.entity.CodeChange;
import com.enterprise.manager.modules.topology.entity.TaskRelease;
import com.enterprise.manager.modules.topology.repository.CodeChangeRepository;
import com.enterprise.manager.modules.topology.repository.HrWorkflowEventRepository;
import com.enterprise.manager.modules.topology.repository.TaskReleaseRepository;
import com.enterprise.manager.modules.topology.repository.WorkflowRepository;
import com.enterprise.manager.modules.topology.repository.WorkflowRepository.Event;
import com.enterprise.manager.security.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static java.util.stream.Collectors.groupingBy;
import static java.util.stream.Collectors.toMap;
import static java.util.stream.Collectors.toSet;

@Service
public class TopologyService {

    private static final Map<String, String> HR_ACTIONS = Map.of(
            "EMPLOYEE_CREATED", "建立员工档案", "EMPLOYEE_UPDATED", "变更员工资料",
            "EMPLOYEE_DISABLED", "停用员工账号", "EMPLOYEE_ENABLED", "启用员工账号",
            "PLATFORM_ROLES_UPDATED", "调整平台权限", "EXTERNAL_ACCOUNT_BOUND", "绑定外部账号",
            "EXTERNAL_ACCOUNT_UNBOUND", "解除账号绑定");

    private final EmployeeService employeeService;
    private final IdentityQueryApi identity;
    private final ProjectAccessApi access;
    private final WorkflowRepository workflows;
    private final RequirementActivityRepository activities;
    private final AcceptanceRecordRepository acceptances;
    private final CodeChangeRepository changes;
    private final TaskReleaseRepository releases;
    private final HrWorkflowEventRepository hrEvents;

    public TopologyService(EmployeeService employeeService, IdentityQueryApi identity, ProjectAccessApi access,
                           WorkflowRepository workflows, RequirementActivityRepository activities,
                           AcceptanceRecordRepository acceptances, CodeChangeRepository changes,
                           TaskReleaseRepository releases, HrWorkflowEventRepository hrEvents) {
        this.employeeService = employeeService;
        this.identity = identity;
        this.access = access;
        this.workflows = workflows;
        this.activities = activities;
        this.acceptances = acceptances;
        this.changes = changes;
        this.releases = releases;
        this.hrEvents = hrEvents;
    }

    @Transactional(readOnly = true)
    public EmployeeWorkflowTopologyResponse get(CurrentUser actor, Long requestedEmployeeId, Long requirementId) {
        Long employeeId = requestedEmployeeId == null ? actor.employeeId() : requestedEmployeeId;
        if (!employeeId.equals(actor.employeeId()) && !actor.isGovernanceAdmin()) {
            throw new ForbiddenException("只有平台管理员或组织管理员可以查看其他员工的工作流拓扑");
        }
        EmployeeResponse employee = employeeService.get(employeeId);
        List<String> platformRoles = identity.findById(employeeId)
                .map(ref -> ref.platformRoles().stream().map(Enum::name).sorted().toList())
                .orElse(List.of());
        EmployeeNode subject = new EmployeeNode(employee.id(), employee.employeeNo(), employee.name(), employee.title(),
                employee.departmentName(), employee.status().name(), platformRoles);
        Set<Long> visible = access.findVisibleProjectIds(actor.employeeId(), actor.platformRoles());
        List<Requirement> tasks = visible.isEmpty() ? List.of()
                : workflows.findTasks(visible, employeeId, requirementId, TaskWorkflow.ACTIONS.keySet());
        return new EmployeeWorkflowTopologyResponse(Instant.now(), subject,
                tasks.isEmpty() ? List.of() : loadTasks(tasks), loadHrEvents(employeeId));
    }

    @Transactional(readOnly = true)
    public String getPatch(CurrentUser actor, Long requirementId, Long changeId) {
        var task = workflows.findById(requirementId).orElseThrow(() -> new NotFoundException("需求不存在"));
        if (!access.canReadProject(task.getProjectId(), actor.employeeId(), actor.platformRoles())) {
            throw new ForbiddenException("无权查看该项目");
        }
        if (!actor.isGovernanceAdmin() && workflows.findTasks(Set.of(task.getProjectId()), actor.employeeId(),
                requirementId, TaskWorkflow.ACTIONS.keySet()).isEmpty()) {
            throw new ForbiddenException("仅任务参与者可以查看代码差异");
        }
        return changes.findPatch(changeId, requirementId, task.getProjectId())
                .orElseThrow(() -> new NotFoundException("该需求下没有对应的代码差异"));
    }

    private List<HrEventNode> loadHrEvents(Long employeeId) {
        List<HrEventNode> events = new ArrayList<>();
        for (var hr : hrEvents.findByEmployeeIdOrderByOccurredAtDesc(employeeId)) {
            events.add(new HrEventNode(hr.getId(), "HR", hr.getEventType(), hr.getTitle(), hr.getDetail(),
                    hr.getStatus(), null, hr.getOccurredAt()));
        }
        for (Event event : workflows.findEvents("EMPLOYEE", List.of(employeeId), HR_ACTIONS.keySet())) {
            events.add(new HrEventNode(event.getId(), "DIRECTORY", event.getAction(), HR_ACTIONS.get(event.getAction()),
                    event.getSummary(), "COMPLETED", event.getActorName(), event.getOccurredAt()));
        }
        events.sort(Comparator.comparing(HrEventNode::occurredAt).thenComparing(HrEventNode::id).reversed());
        return events;
    }

    private List<TaskNode> loadTasks(List<Requirement> tasks) {
        Map<Long, Long> projectIds = tasks.stream().collect(toMap(Requirement::getId, Requirement::getProjectId));
        Set<Long> ids = projectIds.keySet();
        Map<Long, ProjectRef> projects = access.findProjectsByIds(new HashSet<>(projectIds.values()));
        var activityList = activities.findByRequirementIdInOrderByCreatedAtAscIdAsc(ids);
        var reviews = acceptances.findByRequirementIdInOrderByReviewRoundAscIdAsc(ids);
        var code = changes.findByRequirementIdInOrderByOccurredAtDescIdDesc(ids).stream()
                .filter(c -> c.getProjectId().equals(projectIds.get(c.getRequirementId()))).toList();
        Set<Long> patched = code.isEmpty() ? Set.of() : changes.findIdsWithPatch(code.stream().map(CodeChange::getId).toList());
        var deployments = releases.findByRequirementIdInOrderByReleasedAtDescIdDesc(ids);
        var events = workflows.findEvents("REQUIREMENT", ids, TaskWorkflow.ACTIONS.keySet());

        Set<Long> peopleIds = tasks.stream().map(Requirement::getRequesterId).collect(toSet());
        for (Requirement task : tasks) {
            peopleIds.add(task.getAssigneeId());
            peopleIds.add(task.getBusinessOwnerId());
        }
        for (RequirementActivity activity : activityList) {
            peopleIds.add(activity.getActorId());
            peopleIds.add(activity.getAssignedToId());
        }
        reviews.forEach(review -> peopleIds.add(review.getReviewerId()));
        code.forEach(change -> peopleIds.add(change.getAuthorId()));
        deployments.forEach(release -> peopleIds.add(release.getPublisherId()));
        events.forEach(event -> peopleIds.add(event.getActorId()));
        peopleIds.remove(null);
        Map<Long, EmployeeRef> people = identity.findAllById(peopleIds);

        var activityByTask = activityList.stream().collect(groupingBy(RequirementActivity::getRequirementId));
        var reviewByTask = reviews.stream().collect(groupingBy(AcceptanceRecord::getRequirementId));
        var codeByTask = code.stream().collect(groupingBy(CodeChange::getRequirementId));
        var releaseByTask = deployments.stream().collect(groupingBy(TaskRelease::getRequirementId));
        var eventByTask = events.stream().collect(groupingBy(Event::getResourceId));
        return tasks.stream().map(task -> new TaskWorkflow(people, patched).build(task, projects.get(task.getProjectId()),
                activityByTask.getOrDefault(task.getId(), List.of()), reviewByTask.getOrDefault(task.getId(), List.of()),
                codeByTask.getOrDefault(task.getId(), List.of()), releaseByTask.getOrDefault(task.getId(), List.of()),
                eventByTask.getOrDefault(task.getId(), List.of()))).toList();
    }
}
