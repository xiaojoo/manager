package com.enterprise.manager.modules.requirement.api;

/**
 * 需求写入门面（供评估模块回写验收结果）。
 * 工作流规则仍由 requirement 模块内部实现并校验状态与验收角色。
 */
public interface RequirementCommandApi {

    /**
     * 验收结论落地：待验收 -> 已完成（通过）或返工（退回）。
     *
     * @param actorEmployeeId 提交验收结论的员工（必须是验收人、项目管理员或项目经理）
     */
    void applyAcceptanceOutcome(Long requirementId, boolean passed, Long actorEmployeeId, String reason);
}
