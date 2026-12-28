package com.enterprise.manager.modules.taskhall.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 发榜人退回交付并要求修改。 */
public record TaskHallRejectRequest(
        @NotBlank(message = "请填写退回原因")
        @Size(max = 1000, message = "退回原因不超过 1000 字")
        String note) {
}