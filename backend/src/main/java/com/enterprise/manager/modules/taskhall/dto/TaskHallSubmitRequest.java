package com.enterprise.manager.modules.taskhall.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

/** 接榜人提交交付说明与附件。 */
public record TaskHallSubmitRequest(
        @NotBlank(message = "请填写交付说明")
        @Size(max = 2000, message = "交付说明不超过 2000 字")
        String note,

        @Size(max = 10, message = "单次最多上传 10 个附件")
        List<Long> attachmentIds) {
}