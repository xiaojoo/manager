package com.enterprise.manager.modules.requirement.dto;

import jakarta.validation.constraints.Size;

/** 操作理由（拒绝、取消、挂起、重开等）。是否必填由服务端按动作校验。 */
public record ReasonRequest(
        @Size(max = 500, message = "理由不超过 500 字")
        String reason) {
}
