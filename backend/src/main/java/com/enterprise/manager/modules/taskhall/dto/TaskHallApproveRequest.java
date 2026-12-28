package com.enterprise.manager.modules.taskhall.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 发榜人审批通过并评分。 */
public record TaskHallApproveRequest(
        @NotNull(message = "请填写评分")
        @Min(value = 1, message = "评分最低为 1 分")
        @Max(value = 100, message = "评分最高为 100 分")
        Integer score,

        @Size(max = 1000, message = "审批评语不超过 1000 字")
        String note) {
}