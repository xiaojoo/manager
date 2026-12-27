package com.enterprise.manager.modules.requirement.enums;

public enum RequirementStatus {
    /** 草稿 */
    DRAFT,
    /** 已提交 */
    SUBMITTED,
    /** 待分诊 */
    TRIAGE,
    /** 待领取/待分配 */
    OPEN,
    /** 进行中 */
    IN_PROGRESS,
    /** 待验收 */
    IN_REVIEW,
    /** 已完成 */
    DONE,
    /** 已拒绝 */
    REJECTED,
    /** 已挂起 */
    ON_HOLD,
    /** 返工 */
    REWORK,
    /** 已取消 */
    CANCELLED;

    public boolean isTerminal() {
        return this == DONE || this == REJECTED || this == CANCELLED;
    }
}
