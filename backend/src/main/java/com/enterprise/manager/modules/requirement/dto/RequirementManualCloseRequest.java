package com.enterprise.manager.modules.requirement.dto;

import jakarta.validation.constraints.Size;

import java.util.List;

/** 开发者主动关闭需求：必须填写描述或上传附件。 */
public record RequirementManualCloseRequest(
        @Size(max = 2000, message = "关闭描述不超过 2000 字")
        String note,

        @Size(max = 10, message = "单次最多上传 10 个附件")
        List<Long> attachmentIds) {
}
