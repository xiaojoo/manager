package com.enterprise.manager.modules.evaluation.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 提出人反馈请求：满意度与及时性各 1-5 分，仅用于需求质量改进。 */
public record FeedbackRequest(
        @NotNull(message = "满意度评分不能为空")
        @Min(value = 1, message = "满意度为 1-5 分")
        @Max(value = 5, message = "满意度为 1-5 分")
        Integer satisfactionScore,

        @NotNull(message = "及时性评分不能为空")
        @Min(value = 1, message = "及时性为 1-5 分")
        @Max(value = 5, message = "及时性为 1-5 分")
        Integer timelinessScore,

        @Size(max = 1000, message = "反馈意见不超过 1000 字")
        String comment) {
}
