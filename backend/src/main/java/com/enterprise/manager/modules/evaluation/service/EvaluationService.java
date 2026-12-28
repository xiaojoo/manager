package com.enterprise.manager.modules.evaluation.service;

import com.enterprise.manager.common.exception.BadRequestException;
import com.enterprise.manager.common.exception.ConflictException;
import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.modules.attachment.api.AttachmentApi;
import com.enterprise.manager.modules.attachment.api.AttachmentResponse;
import com.enterprise.manager.modules.audit.api.AuditEntry;
import com.enterprise.manager.modules.audit.api.AuditRecorder;
import com.enterprise.manager.modules.evaluation.dto.AcceptanceDecisionRequest;
import com.enterprise.manager.modules.evaluation.dto.AcceptanceRecordResponse;
import com.enterprise.manager.modules.evaluation.dto.ChecklistItemRequest;
import com.enterprise.manager.modules.evaluation.dto.ChecklistItemResponse;
import com.enterprise.manager.modules.evaluation.dto.EvaluationBundleResponse;
import com.enterprise.manager.modules.evaluation.dto.EvaluationResponse;
import com.enterprise.manager.modules.evaluation.dto.FeedbackRequest;
import com.enterprise.manager.modules.evaluation.dto.FeedbackResponse;
import com.enterprise.manager.modules.evaluation.dto.SaveChecklistRequest;
import com.enterprise.manager.modules.evaluation.dto.SaveEvaluationRequest;
import com.enterprise.manager.modules.evaluation.entity.AcceptanceItem;
import com.enterprise.manager.modules.evaluation.entity.AcceptanceRecord;
import com.enterprise.manager.modules.evaluation.entity.FeedbackRecord;
import com.enterprise.manager.modules.evaluation.entity.RequirementEvaluation;
import com.enterprise.manager.modules.evaluation.enums.AcceptanceConclusion;
import com.enterprise.manager.modules.evaluation.repository.AcceptanceItemRepository;
import com.enterprise.manager.modules.evaluation.repository.AcceptanceRecordRepository;
import com.enterprise.manager.modules.evaluation.repository.FeedbackRecordRepository;
import com.enterprise.manager.modules.evaluation.repository.RequirementEvaluationRepository;
import com.enterprise.manager.modules.identity.api.EmployeeRef;
import com.enterprise.manager.modules.identity.api.IdentityQueryApi;
import com.enterprise.manager.modules.project.api.ProjectAccessApi;
import com.enterprise.manager.modules.project.enums.ProjectRole;
import com.enterprise.manager.modules.requirement.api.RequirementCommandApi;
import com.enterprise.manager.modules.requirement.api.RequirementQueryApi;
import com.enterprise.manager.modules.requirement.api.RequirementRef;
import com.enterprise.manager.modules.requirement.enums.RequirementStatus;
import com.enterprise.manager.modules.requirement.service.WorkflowPolicy;
import com.enterprise.manager.security.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 评估与验收服务：
 * <ul>
 *   <li>实施前评估（价值/紧急度/工作量估算）；</li>
 *   <li>加权验收清单与自动计算的完成百分比；</li>
 *   <li>验收结论（通过 / 退回返工）与验收质量评分：保存验收记录后，通过 {@link RequirementCommandApi}
 *       通知需求模块推进工作流，本模块不直接修改需求状态；</li>
 *   <li>提出人反馈（满意度/及时性）：仅提出人、仅已完成需求、每个需求一次。</li>
 * </ul>
 */
@Service
public class EvaluationService {

    private final RequirementQueryApi requirementQueryApi;
    private final RequirementCommandApi requirementCommandApi;
    private final ProjectAccessApi projectAccessApi;
    private final IdentityQueryApi identityQueryApi;
    private final AuditRecorder auditRecorder;
    private final RequirementEvaluationRepository evaluationRepository;
    private final AcceptanceItemRepository acceptanceItemRepository;
    private final AcceptanceRecordRepository acceptanceRecordRepository;
    private final FeedbackRecordRepository feedbackRepository;
    private final AttachmentApi attachmentApi;

    public EvaluationService(RequirementQueryApi requirementQueryApi,
                             RequirementCommandApi requirementCommandApi,
                             ProjectAccessApi projectAccessApi,
                             IdentityQueryApi identityQueryApi,
                             AuditRecorder auditRecorder,
                             RequirementEvaluationRepository evaluationRepository,
                             AcceptanceItemRepository acceptanceItemRepository,
                             AcceptanceRecordRepository acceptanceRecordRepository,
                             FeedbackRecordRepository feedbackRepository,
                             AttachmentApi attachmentApi) {
        this.requirementQueryApi = requirementQueryApi;
        this.requirementCommandApi = requirementCommandApi;
        this.projectAccessApi = projectAccessApi;
        this.identityQueryApi = identityQueryApi;
        this.auditRecorder = auditRecorder;
        this.evaluationRepository = evaluationRepository;
        this.acceptanceItemRepository = acceptanceItemRepository;
        this.acceptanceRecordRepository = acceptanceRecordRepository;
        this.feedbackRepository = feedbackRepository;
        this.attachmentApi = attachmentApi;
    }

    @Transactional(readOnly = true)
    public EvaluationBundleResponse getBundle(Long requirementId, CurrentUser actor) {
        RequirementRef ref = requirementQueryApi.requireRequirement(requirementId);
        if (!projectAccessApi.canReadProject(ref.projectId(), actor.employeeId(), actor.platformRoles())) {
            throw new ForbiddenException("无权查看该需求的评估与验收信息");
        }
        return buildBundle(ref, actor);
    }

    @Transactional
    public EvaluationBundleResponse saveEvaluation(Long requirementId, SaveEvaluationRequest request, CurrentUser actor) {
        RequirementRef ref = requirementQueryApi.requireRequirement(requirementId);
        ProjectRole role = requireMember(ref, actor);
        if (!WorkflowPolicy.PRE_WORK_STATUSES.contains(ref.status())) {
            throw new ConflictException("仅实施前阶段（草稿、已提交、待分诊、待领取）可维护实施前评估");
        }
        if (!(WorkflowPolicy.isLead(role) || isRequesterOrOwner(ref, actor))) {
            throw new ForbiddenException("仅需求提出人、业务负责人、项目管理员或项目经理可维护实施前评估");
        }
        BigDecimal effort = request.effortDays().setScale(2, RoundingMode.HALF_UP);
        RequirementEvaluation evaluation = evaluationRepository.findByRequirementId(requirementId).orElse(null);
        String before = evaluation == null ? null : describeEvaluation(evaluation);
        if (evaluation == null) {
            evaluation = new RequirementEvaluation(requirementId, request.businessValue(), request.urgency(),
                    effort, actor.employeeId());
        } else {
            evaluation.update(request.businessValue(), request.urgency(), effort);
        }
        evaluationRepository.save(evaluation);
        String after = describeEvaluation(evaluation);
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("EVALUATION_SAVED")
                .resource("REQUIREMENT", requirementId)
                .projectId(ref.projectId())
                .summary("维护实施前评估：业务价值 " + request.businessValue() + "/5，紧急度 " + request.urgency()
                        + "/5，工作量估算 " + effort.toPlainString() + " 人天")
                .before(before)
                .after(after)
                .build());
        return buildBundle(requirementQueryApi.requireRequirement(requirementId), actor);
    }

    @Transactional
    public EvaluationBundleResponse saveChecklist(Long requirementId, SaveChecklistRequest request, CurrentUser actor) {
        RequirementRef ref = requirementQueryApi.requireRequirement(requirementId);
        ProjectRole role = requireMember(ref, actor);
        if (!WorkflowPolicy.CHECKLIST_EDITABLE_STATUSES.contains(ref.status())) {
            throw new ConflictException("当前状态验收清单已冻结（待验收及之后不可修改）");
        }
        boolean assignee = actor.employeeId().equals(ref.assigneeId());
        if (!(WorkflowPolicy.isLead(role) || isRequesterOrOwner(ref, actor) || assignee)) {
            throw new ForbiddenException("仅当前执行人、需求提出人、业务负责人、项目管理员或项目经理可维护验收清单");
        }
        List<AcceptanceItem> existing = acceptanceItemRepository.findByRequirementIdOrderBySortOrderAscIdAsc(requirementId);
        String before = describeItems(existing);
        int oldPercent = percentOf(existing);

        List<AcceptanceItem> fresh = new ArrayList<>();
        int index = 0;
        for (ChecklistItemRequest item : request.items()) {
            int order = item.sortOrder() != null ? item.sortOrder() : index;
            fresh.add(new AcceptanceItem(requirementId, item.title().trim(), item.weight(),
                    Boolean.TRUE.equals(item.done()), order));
            index++;
        }
        acceptanceItemRepository.deleteAllByRequirementId(requirementId);
        if (!fresh.isEmpty()) {
            acceptanceItemRepository.saveAll(fresh);
        }
        String after = describeItems(fresh);
        int totalWeight = totalWeight(fresh);
        int newPercent = percentOf(fresh);
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("CHECKLIST_UPDATED")
                .resource("REQUIREMENT", requirementId)
                .projectId(ref.projectId())
                .summary("更新加权验收清单：" + fresh.size() + " 条，合计权重 " + totalWeight + "，自动计算完成度 "
                        + oldPercent + "% → " + newPercent + "%")
                .before(before)
                .after(after)
                .build());
        return buildBundle(requirementQueryApi.requireRequirement(requirementId), actor);
    }

    /**
     * 提交验收结论：先保存本轮验收记录（含当时清单完成度快照与质量评分），再通过需求模块门面推进工作流。
     */
    @Transactional
    public EvaluationBundleResponse decideAcceptance(Long requirementId, AcceptanceDecisionRequest request,
                                                     CurrentUser actor) {
        RequirementRef ref = requirementQueryApi.requireRequirement(requirementId);
        ProjectRole role = requireMember(ref, actor);
        if (!(role == ProjectRole.ACCEPTOR || WorkflowPolicy.isLead(role))) {
            throw new ForbiddenException("仅项目验收人、项目管理员或项目经理可提交验收结论");
        }
        if (ref.status() != RequirementStatus.IN_REVIEW) {
            throw new ConflictException("仅待验收状态的需求可提交验收结论");
        }
        boolean passed = request.conclusion() == AcceptanceConclusion.PASS;
        String comment = trimToNull(request.comment());
        if (!passed && comment == null) {
            throw new BadRequestException("退回返工必须填写验收意见（理由）");
        }
        List<AcceptanceItem> items = acceptanceItemRepository.findByRequirementIdOrderBySortOrderAscIdAsc(requirementId);
        int total = totalWeight(items);
        int done = doneWeight(items);
        BigDecimal completion = percent(done, total);
        int round = acceptanceRecordRepository.maxReviewRound(requirementId) + 1;
        AcceptanceRecord record = acceptanceRecordRepository.save(new AcceptanceRecord(requirementId, actor.employeeId(),
                round, request.conclusion(), request.qualityScore(), completion, comment));
        int attachmentCount = request.attachmentIds() == null ? 0 : new LinkedHashSet<>(request.attachmentIds()).size();
        attachmentApi.bindToAcceptance(request.attachmentIds(), requirementId, record.getId(), ref.projectId(),
                actor.employeeId());
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("ACCEPTANCE_RECORDED")
                .resource("REQUIREMENT", requirementId)
                .projectId(ref.projectId())
                .summary("验收" + (passed ? "通过" : "退回返工") + "（第 " + round + " 轮）：验收质量评分 "
                        + request.qualityScore() + "/5，加权清单完成度 " + completion.toPlainString() + "%"
                        + (attachmentCount > 0 ? "，附件 " + attachmentCount + " 个" : ""))
                .before("status=IN_REVIEW, completionPercent=" + completion.toPlainString())
                .after("conclusion=" + request.conclusion() + ", qualityScore=" + request.qualityScore()
                        + ", reviewRound=" + round)
                .reason(comment == null ? null : abbreviate(comment, 500))
                .build());
        requirementCommandApi.applyAcceptanceOutcome(requirementId, passed, actor.employeeId(), comment);
        return buildBundle(requirementQueryApi.requireRequirement(requirementId), actor);
    }

    @Transactional
    public EvaluationBundleResponse submitFeedback(Long requirementId, FeedbackRequest request, CurrentUser actor) {
        RequirementRef ref = requirementQueryApi.requireRequirement(requirementId);
        requireMember(ref, actor);
        if (!actor.employeeId().equals(ref.requesterId())) {
            throw new ForbiddenException("仅需求提出人可提交完成反馈");
        }
        if (ref.status() != RequirementStatus.DONE) {
            throw new ConflictException("仅已完成的需求可提交反馈");
        }
        if (feedbackRepository.findByRequirementId(requirementId).isPresent()) {
            throw new ConflictException("该需求已提交过反馈，每个需求仅可提交一次");
        }
        String comment = trimToNull(request.comment());
        feedbackRepository.save(new FeedbackRecord(requirementId, actor.employeeId(), request.satisfactionScore(),
                request.timelinessScore(), comment));
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("FEEDBACK_SUBMITTED")
                .resource("REQUIREMENT", requirementId)
                .projectId(ref.projectId())
                .summary("提交提出人反馈：满意度 " + request.satisfactionScore() + "/5，及时性 "
                        + request.timelinessScore() + "/5（仅用于需求质量与协作改进，不直接关联绩效）")
                .after("satisfactionScore=" + request.satisfactionScore() + ", timelinessScore="
                        + request.timelinessScore())
                .reason(comment == null ? null : abbreviate(comment, 500))
                .build());
        return buildBundle(requirementQueryApi.requireRequirement(requirementId), actor);
    }

    // ------------------------------------------------------------------ 内部辅助

    private EvaluationBundleResponse buildBundle(RequirementRef ref, CurrentUser actor) {
        Long id = ref.id();
        ProjectRole role = projectAccessApi.findActiveRole(ref.projectId(), actor.employeeId()).orElse(null);
        RequirementEvaluation evaluation = evaluationRepository.findByRequirementId(id).orElse(null);
        List<AcceptanceItem> items = acceptanceItemRepository.findByRequirementIdOrderBySortOrderAscIdAsc(id);
        List<AcceptanceRecord> records = acceptanceRecordRepository.findByRequirementIdOrderByReviewRoundDescIdDesc(id);
        Map<Long, List<AttachmentResponse>> recordAttachments = attachmentApi.listForAcceptanceRecords(
                records.stream().map(AcceptanceRecord::getId).toList());
        FeedbackRecord feedback = feedbackRepository.findByRequirementId(id).orElse(null);

        Set<Long> personIds = new HashSet<>();
        if (evaluation != null) {
            personIds.add(evaluation.getCreatedBy());
        }
        records.forEach(r -> personIds.add(r.getReviewerId()));
        if (feedback != null) {
            personIds.add(feedback.getRequesterId());
        }
        Map<Long, EmployeeRef> people = identityQueryApi.findAllById(personIds);

        EvaluationResponse evaluationResponse = evaluation == null ? null : new EvaluationResponse(
                id, evaluation.getBusinessValue(), evaluation.getUrgency(),
                evaluation.getEffortDays().setScale(2, RoundingMode.HALF_UP),
                evaluation.getCreatedBy(), nameOf(people, evaluation.getCreatedBy()), evaluation.getUpdatedAt());

        List<ChecklistItemResponse> checklist = items.stream()
                .map(i -> new ChecklistItemResponse(i.getId(), i.getRequirementId(), i.getTitle(), i.getWeight(),
                        i.isDone(), i.getSortOrder()))
                .toList();
        int totalWeight = totalWeight(items);
        int doneWeight = doneWeight(items);
        BigDecimal completionPercent = percent(doneWeight, totalWeight);

        List<AcceptanceRecordResponse> acceptanceRecords = records.stream()
                .map(r -> new AcceptanceRecordResponse(r.getId(), r.getRequirementId(), r.getReviewerId(),
                        nameOf(people, r.getReviewerId()), r.getReviewRound(), r.getConclusion(), r.getQualityScore(),
                        r.getCompletionPercent().setScale(2, RoundingMode.HALF_UP), r.getCommentText(), r.getCreatedAt(),
                        recordAttachments.getOrDefault(r.getId(), List.of())))
                .toList();
        FeedbackResponse feedbackResponse = feedback == null ? null : new FeedbackResponse(
                feedback.getId(), feedback.getRequirementId(), feedback.getRequesterId(),
                nameOf(people, feedback.getRequesterId()), feedback.getSatisfactionScore(),
                feedback.getTimelinessScore(), feedback.getCommentText(), feedback.getCreatedAt());

        boolean member = role != null;
        boolean lead = WorkflowPolicy.isLead(role);
        boolean participant = isRequesterOrOwner(ref, actor);
        boolean assignee = actor.employeeId().equals(ref.assigneeId());
        boolean canEditEvaluation = member && WorkflowPolicy.PRE_WORK_STATUSES.contains(ref.status())
                && (lead || participant);
        boolean canEditChecklist = member && WorkflowPolicy.CHECKLIST_EDITABLE_STATUSES.contains(ref.status())
                && (lead || participant || assignee);
        boolean canAccept = member && ref.status() == RequirementStatus.IN_REVIEW
                && (role == ProjectRole.ACCEPTOR || lead);
        boolean canSubmitFeedback = member && ref.status() == RequirementStatus.DONE
                && actor.employeeId().equals(ref.requesterId()) && feedback == null;

        return new EvaluationBundleResponse(id, evaluationResponse, checklist, totalWeight, doneWeight,
                completionPercent, acceptanceRecords, feedbackResponse, canEditEvaluation, canEditChecklist,
                canAccept, canSubmitFeedback);
    }

    private ProjectRole requireMember(RequirementRef ref, CurrentUser actor) {
        return projectAccessApi.findActiveRole(ref.projectId(), actor.employeeId())
                .orElseThrow(() -> new ForbiddenException("非该项目有效成员，无权执行该操作"));
    }

    private static boolean isRequesterOrOwner(RequirementRef ref, CurrentUser actor) {
        return actor.employeeId().equals(ref.requesterId()) || actor.employeeId().equals(ref.businessOwnerId());
    }

    private static int totalWeight(List<AcceptanceItem> items) {
        return items.stream().mapToInt(AcceptanceItem::getWeight).sum();
    }

    private static int doneWeight(List<AcceptanceItem> items) {
        return items.stream().filter(AcceptanceItem::isDone).mapToInt(AcceptanceItem::getWeight).sum();
    }

    private static BigDecimal percent(int doneWeight, int totalWeight) {
        if (totalWeight <= 0) {
            return new BigDecimal("0.00");
        }
        return BigDecimal.valueOf(doneWeight * 100L)
                .divide(BigDecimal.valueOf(totalWeight), 2, RoundingMode.HALF_UP);
    }

    private static int percentOf(List<AcceptanceItem> items) {
        return percent(doneWeight(items), totalWeight(items)).setScale(0, RoundingMode.HALF_UP).intValue();
    }

    private String nameOf(Map<Long, EmployeeRef> people, Long employeeId) {
        if (employeeId == null) {
            return null;
        }
        EmployeeRef ref = people.get(employeeId);
        return ref == null ? "员工#" + employeeId : ref.name();
    }

    private static String describeEvaluation(RequirementEvaluation e) {
        return "businessValue=" + e.getBusinessValue() + ", urgency=" + e.getUrgency()
                + ", effortDays=" + e.getEffortDays().toPlainString();
    }

    private static String describeItems(List<AcceptanceItem> items) {
        if (items == null || items.isEmpty()) {
            return "（空清单）";
        }
        StringBuilder sb = new StringBuilder();
        for (AcceptanceItem item : items) {
            if (sb.length() > 0) {
                sb.append("；");
            }
            sb.append(item.isDone() ? "[x] " : "[ ] ").append(item.getTitle())
                    .append("（权重").append(item.getWeight()).append("）");
        }
        return abbreviate(sb.toString(), 1500);
    }

    private static String abbreviate(String value, int max) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() <= max ? trimmed : trimmed.substring(0, max) + "…";
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
