package com.enterprise.manager.modules.evaluation.dto;

import com.enterprise.manager.modules.evaluation.enums.AcceptanceConclusion;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/** 验收结论请求：质量评分 1-5 分；退回返工（REWORK）时 comment 必填。 */
public record AcceptanceDecisionRequest(
        @NotNull(message = "验收结论不能为空")
        AcceptanceConclusion conclusion,

        @NotNull(message = "验收质量评分不能为空")
        @Min(value = 1, message = "验收质量评分为 1-5 分")
        @Max(value = 5, message = "验收质量评分为 1-5 分")
        Integer qualityScore,

        @Size(max = 1000, message = "验收意见不超过 1000 字")
        String comment,

        @Size(max = 10, message = "单次最多上传 10 个附件")
        List<Long> attachmentIds) {
}
