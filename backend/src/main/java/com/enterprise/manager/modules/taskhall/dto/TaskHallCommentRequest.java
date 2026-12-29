package com.enterprise.manager.modules.taskhall.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

/** 新增悬赏评论请求：正文、可选星级评分与附件。 */
public record TaskHallCommentRequest(
        @NotBlank(message = "请填写评论内容")
        @Size(max = 1000, message = "评论内容不超过 1000 字")
        String content,

        Integer rating,

        @Size(max = 10, message = "单次最多上传 10 个附件")
        List<Long> attachmentIds) {
}
