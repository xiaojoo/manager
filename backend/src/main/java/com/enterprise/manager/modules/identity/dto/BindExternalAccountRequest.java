package com.enterprise.manager.modules.identity.dto;

import com.enterprise.manager.modules.identity.enums.ExternalProvider;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record BindExternalAccountRequest(
        @NotNull(message = "身份提供方不能为空")
        ExternalProvider provider,

        @NotBlank(message = "租户/企业 ID 不能为空")
        @Size(max = 64, message = "租户/企业 ID 不超过 64 字")
        String tenantId,

        @NotBlank(message = "外部用户 ID 不能为空")
        @Size(max = 128, message = "外部用户 ID 不超过 128 字")
        String externalUserId,

        @Size(max = 120, message = "显示名不超过 120 字")
        String displayName) {
}
