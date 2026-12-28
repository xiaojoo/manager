package com.enterprise.manager.modules.taskhall.enums;

/** 悬赏等级：天 / 地 / 玄 / 黄。 */
public enum TaskRarity {
    TIAN("天级"),
    DI("地级"),
    XUAN("玄级"),
    HUANG("黄级");

    private final String label;

    TaskRarity(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }
}