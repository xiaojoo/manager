package com.enterprise.manager.modules.requirement.dto;

import jakarta.validation.constraints.Size;

import java.util.List;

/** 开发者提交验收材料：说明与代码/截图/文档附件，用于 AI 完成度评估与人工验收。 */
public record RequirementSubmitAcceptanceRequest(
        @Size(max = 2000, message = "交付说明不超过 2000 字")
        String note,

        @Size(max = 10, message = "单次最多上传 10 个附件")
        List<Long> attachmentIds) {
}
