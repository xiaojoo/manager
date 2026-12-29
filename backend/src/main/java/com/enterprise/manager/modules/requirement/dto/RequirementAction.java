package com.enterprise.manager.modules.requirement.dto;

/**
 * 需求关键操作（服务端根据“角色 + 资源范围 + 关系 + 当前状态”计算，供前端展示按钮；
 * 每个写接口仍会在服务端独立校验，前端动作列表不作为授权依据）。
 */
public enum RequirementAction {
    EDIT,
    SUBMIT,
    WITHDRAW,
    START_TRIAGE,
    ACCEPT_POOL,
    ASSIGN,
    REJECT,
    HOLD,
    RESUME,
    CLAIM,
    UPDATE_PROGRESS,
    SUBMIT_ACCEPTANCE,
    ACCEPT_PASS,
    ACCEPT_REWORK,
    CONFIRM_AI_COMPLETE,
    CLOSE_MANUALLY,
    REOPEN,
    CANCEL,
    TRANSFER,
    COMMENT,
    EDIT_EVALUATION,
    EDIT_CHECKLIST
}
