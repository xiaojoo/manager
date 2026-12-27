package com.enterprise.manager.modules.evaluation.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * 评估与验收聚合视图：一次返回实施前评估、加权验收清单及自动计算完成度、历次验收记录、提出人反馈，
 * 以及当前用户在该需求评估维度上的可执行权限（can* 标志）。
 */
public record EvaluationBundleResponse(
        Long requirementId,
        EvaluationResponse evaluation,
        List<ChecklistItemResponse> checklist,
        int totalWeight,
        int doneWeight,
        BigDecimal completionPercent,
        List<AcceptanceRecordResponse> acceptanceRecords,
        FeedbackResponse feedback,
        boolean canEditEvaluation,
        boolean canEditChecklist,
        boolean canAccept,
        boolean canSubmitFeedback) {
}
