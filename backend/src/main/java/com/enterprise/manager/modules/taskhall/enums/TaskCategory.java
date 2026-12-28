package com.enterprise.manager.modules.taskhall.enums;

/** 任务大厅悬赏类别。 */
public enum TaskCategory {
    ENGINEERING("研发攻坚"),
    TESTING("测试验收"),
    OPERATIONS("运维保障"),
    DATA("数据治理"),
    DOCUMENTATION("文档整理"),
    DESIGN("设计创意");

    private final String label;

    TaskCategory(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }
}