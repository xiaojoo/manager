package com.enterprise.manager.modules.attachment.enums;

/** 附件用途：项目新建/编辑时上传、需求新建时上传，或验收（测试通过/返工）时上传。 */
public enum AttachmentScope {
    PROJECT,
    REQUIREMENT,
    ACCEPTANCE
}