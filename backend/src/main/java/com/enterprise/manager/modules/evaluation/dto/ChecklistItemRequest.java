package com.enterprise.manager.modules.evaluation.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 加权验收清单条目请求：weight 为相对权重（1-100），完成百分比按权重自动计算。 */
public record ChecklistItemRequest(
        @NotBlank(message = "验收条目名称不能为空")
        @Size(max = 200, message = "验收条目名称不超过 200 字")
        String title,

        @NotNull(message = "权重不能为空")
        @Min(value = 1, message = "权重为 1-100 的整数")
        @Max(value = 100, message = "权重为 1-100 的整数")
        Integer weight,

        Boolean done,

        Integer sortOrder) {
}
