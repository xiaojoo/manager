package com.enterprise.manager.modules.identity.dto;

import jakarta.validation.constraints.Size;

public record DisableEmployeeRequest(
        @Size(max = 500, message = "原因不超过 500 字")
        String reason) {
}
