package com.enterprise.manager.modules.requirement.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 同项目转派：接收人必须是同一项目的有效成员，且必须填写转派理由。 */
public record TransferRequirementRequest(
        @NotNull(message = "接收人不能为空")
        Long assigneeId,

        @NotBlank(message = "转派理由不能为空")
        @Size(max = 500, message = "转派理由不超过 500 字")
        String reason) {
}
