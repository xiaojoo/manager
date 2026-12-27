package com.enterprise.manager.modules.identity.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateDepartmentRequest(
        @NotBlank(message = "部门名称不能为空")
        @Size(max = 100, message = "部门名称不超过 100 字")
        String name,

        Long parentId) {
}
