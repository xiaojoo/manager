package com.enterprise.manager.modules.identity.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UpdateEmployeeRequest(
        @NotBlank(message = "姓名不能为空")
        @Size(max = 80, message = "姓名不超过 80 字")
        String name,

        @Email(message = "邮箱格式不正确")
        @Size(max = 160, message = "邮箱不超过 160 字")
        String email,

        @Size(max = 100, message = "岗位不超过 100 字")
        String title,

        @NotNull(message = "所属部门不能为空")
        Long departmentId) {
}
