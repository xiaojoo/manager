package com.enterprise.manager.modules.evaluation.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

/** 实施前评估请求：业务价值 1-5、紧急度 1-5、工作量估算（人天）。 */
public record SaveEvaluationRequest(
        @NotNull(message = "业务价值不能为空")
        @Min(value = 1, message = "业务价值为 1-5 分")
        @Max(value = 5, message = "业务价值为 1-5 分")
        Integer businessValue,

        @NotNull(message = "紧急度不能为空")
        @Min(value = 1, message = "紧急度为 1-5 分")
        @Max(value = 5, message = "紧急度为 1-5 分")
        Integer urgency,

        @NotNull(message = "工作量估算不能为空")
        @DecimalMin(value = "0.25", message = "工作量估算不少于 0.25 人天")
        @DecimalMax(value = "9999.00", message = "工作量估算不超过 9999 人天")
        @Digits(integer = 4, fraction = 2, message = "工作量估算最多 4 位整数、2 位小数")
        BigDecimal effortDays) {
}
