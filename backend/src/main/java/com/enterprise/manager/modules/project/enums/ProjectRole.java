package com.enterprise.manager.modules.project.enums;

/**
 * 项目内角色（资源范围内的角色）。与平台治理角色分离；
 * 需求提出人/业务负责人由需求关系（requesterId / businessOwnerId）决定，不依赖项目角色。
 */
public enum ProjectRole {
    /** 项目管理员：成员与角色管理、需求分派/转派、重开/取消、可参与验收 */
    PROJECT_ADMIN,
    /** 项目经理：成员加入/移除（不能操作项目管理员）、需求分诊/分派、可参与验收 */
    PROJECT_MANAGER,
    /** 验收人：对照验收标准确认完成或退回返工，给出验收评分 */
    ACCEPTOR,
    /** 执行人/协作者：领取、处理、提交验收、补充工时与验收清单 */
    EXECUTOR,
    /** 项目干系人：查看、提出需求、评论；提出人/业务负责人关系决定其额外操作 */
    STAKEHOLDER
}
