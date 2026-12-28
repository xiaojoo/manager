package com.enterprise.manager.modules.taskhall.enums;

/** 悬赏任务状态。 */
public enum TaskStatus {
    OPEN("可接榜"),
    CLAIMED("进行中"),
    DONE("已结榜");

    private final String label;

    TaskStatus(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }
}