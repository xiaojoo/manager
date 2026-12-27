package com.enterprise.manager.modules.identity.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateDepartmentRequest(
        @NotBlank(message = "部门编码不能为空")
        @Pattern(regexp = "[A-Za-z0-9_-]{2,32}", message = "部门编码为 2-32 位字母、数字、下划线或连字符")
        String code,

        @NotBlank(message = "部门名称不能为空")
        @Size(max = 100, message = "部门名称不超过 100 字")
        String name,

        Long parentId) {
}
