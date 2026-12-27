package com.enterprise.manager.modules.evaluation.dto;

import java.math.BigDecimal;
import java.time.Instant;

/** 实施前评估视图（与进度、验收、反馈分开返回）。 */
public record EvaluationResponse(
        Long requirementId,
        int businessValue,
        int urgency,
        BigDecimal effortDays,
        Long createdBy,
        String createdByName,
        Instant updatedAt) {
}
