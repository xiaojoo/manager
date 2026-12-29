package com.enterprise.manager.modules.taskhall.enums;

/** 任务大厅交互动态类型。 */
public enum TaskHallEventType {
    PUBLISH("发榜"),
    CLAIM("接榜"),
    SUBMIT("提交交付"),
    APPEND("追加交付"),
    APPROVE("审批通过"),
    REJECT("退回修改"),
    CLOSE("关闭悬赏"),
    COMMENT_CLOSED("关闭评论"),
    COMMENT_OPENED("开启评论");

    private final String label;

    TaskHallEventType(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }
}