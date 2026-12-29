package com.enterprise.manager.modules.taskhall.dto;

import jakarta.validation.constraints.NotNull;

/** 关闭或重新开启悬赏评论。 */
public record TaskHallCommentStatusRequest(
        @NotNull(message = "请指定评论开关状态")
        Boolean closed) {
}
