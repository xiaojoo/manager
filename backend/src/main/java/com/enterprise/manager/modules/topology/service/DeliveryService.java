package com.enterprise.manager.modules.topology.service;

import com.enterprise.manager.common.exception.BadRequestException;
import com.enterprise.manager.common.exception.ConflictException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.audit.api.AuditEntry;
import com.enterprise.manager.modules.audit.api.AuditRecorder;
import com.enterprise.manager.modules.project.api.ProjectAccessApi;
import com.enterprise.manager.modules.project.enums.ProjectRole;
import com.enterprise.manager.modules.requirement.entity.Requirement;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.modules.topology.dto.RegisterCodeChangeRequest;
import com.enterprise.manager.modules.topology.dto.RegisterReleaseRequest;
import com.enterprise.manager.modules.topology.entity.CodeChange;
import com.enterprise.manager.modules.topology.entity.TaskRelease;
import com.enterprise.manager.modules.topology.repository.CodeChangeRepository;
import com.enterprise.manager.modules.topology.repository.TaskReleaseRepository;
import com.enterprise.manager.modules.topology.repository.WorkflowRepository;
import com.enterprise.manager.security.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Locale;

@Service
public class DeliveryService {

    private final WorkflowRepository workflows;
    private final ProjectAccessApi access;
    private final CodeChangeRepository changes;
    private final TaskReleaseRepository releases;
    private final AuditRecorder audit;

    public DeliveryService(WorkflowRepository workflows, ProjectAccessApi access, CodeChangeRepository changes,
                           TaskReleaseRepository releases, AuditRecorder audit) {
        this.workflows = workflows;
        this.access = access;
        this.changes = changes;
        this.releases = releases;
        this.audit = audit;
    }

    @Transactional
    public Long registerChange(Long id, RegisterCodeChangeRequest request, CurrentUser actor) {
        Requirement task = lockTask(id);
        access.requireAnyRole(task.getProjectId(), actor.employeeId(), ProjectRole.EXECUTOR,
                ProjectRole.PROJECT_MANAGER, ProjectRole.PROJECT_ADMIN);
        String sha = request.commitSha().toLowerCase(Locale.ROOT);
        if (changes.existsByRequirementIdAndCommitShaIgnoreCase(id, sha)) {
            throw new ConflictException("该任务已关联此提交");
        }
        var files = request.files().stream()
                .map(file -> new CodeChange.FileChange(file.path().strip(), file.insertedLines(), file.deletedLines()))
                .toList();
        if (files.stream().map(CodeChange.FileChange::path).distinct().count() != files.size()) {
            throw new BadRequestException("同一次提交中的文件路径不能重复");
        }
        Instant occurredAt = request.occurredAt() == null ? Instant.now() : request.occurredAt();
        CodeChange change = new CodeChange(task.getProjectId(), id, actor.employeeId(), sha, request.branchName().strip(),
                request.title().strip(), request.summary(), files, request.status().name(), occurredAt);
        changes.save(change);
        if (request.patch() != null && !request.patch().isBlank()) {
            changes.savePatch(change.getId(), request.patch());
        }
        record(actor, task, "CODE_CHANGE_REGISTERED", "关联代码提交 " + sha + " · " + change.getTitle());
        return change.getId();
    }

    @Transactional
    public Long registerRelease(Long id, RegisterReleaseRequest request, CurrentUser actor) {
        Requirement task = lockTask(id);
        access.requireAnyRole(task.getProjectId(), actor.employeeId(), ProjectRole.PROJECT_MANAGER, ProjectRole.PROJECT_ADMIN);
        if (task.getStatus() != RequirementStatus.DONE) {
            throw new ConflictException("仅已验收完成的任务可以登记发布");
        }
        Instant releasedAt = request.releasedAt() == null ? Instant.now() : request.releasedAt();
        if (task.getCompletedAt() != null && releasedAt.isBefore(task.getCompletedAt())) {
            throw new BadRequestException("发布时间不能早于本轮验收完成时间");
        }
        if (request.codeChangeId() != null) {
            CodeChange change = changes.findByIdAndRequirementIdAndProjectId(request.codeChangeId(), id, task.getProjectId())
                    .orElseThrow(() -> new BadRequestException("关联的代码变更不属于当前任务"));
            if (releasedAt.isBefore(change.getOccurredAt())) {
                throw new BadRequestException("发布时间不能早于关联提交时间");
            }
        }
        String tag = request.releaseTag().strip();
        String environment = request.environment().strip();
        if (releases.existsByRequirementIdAndEnvironmentAndReleaseTag(id, environment, tag)) {
            throw new ConflictException("该任务已在此环境登记过该版本");
        }
        TaskRelease release = releases.save(new TaskRelease(id, request.codeChangeId(), actor.employeeId(),
                tag, environment, request.notes(), releasedAt));
        record(actor, task, "RELEASE_REGISTERED", "登记发布 " + release.getEnvironment() + " · " + release.getReleaseTag());
        return release.getId();
    }

    private Requirement lockTask(Long id) {
        return workflows.lockTask(id).orElseThrow(() -> new NotFoundException("需求不存在"));
    }

    private void record(CurrentUser actor, Requirement task, String action, String summary) {
        audit.record(AuditEntry.builder().actor(actor).action(action).resource("REQUIREMENT", task.getId())
                .projectId(task.getProjectId()).summary(summary).build());
    }
}
