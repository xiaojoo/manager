package com.enterprise.manager.modules.attachment.enums;

/** 附件用途：项目新建/编辑时上传、需求新建时上传，验收时上传，或任务大厅交付/评论时上传。 */
public enum AttachmentScope {
    PROJECT,
    REQUIREMENT,
    ACCEPTANCE,
    REQUIREMENT_DELIVERY,
    TASK_HALL,
    TASK_HALL_COMMENT
}