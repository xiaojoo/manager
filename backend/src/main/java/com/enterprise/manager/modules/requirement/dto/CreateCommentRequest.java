package com.enterprise.manager.modules.requirement.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateCommentRequest(
        @NotBlank(message = "评论内容不能为空")
        @Size(max = 2000, message = "评论内容不超过 2000 字")
        String body) {
}
