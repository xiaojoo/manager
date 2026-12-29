package com.enterprise.manager.modules.attachment.entity;

import com.enterprise.manager.common.model.BaseEntity;
import com.enterprise.manager.modules.attachment.enums.AttachmentScope;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

/**
 * 附件元数据：先上传到暂存区（requirementId/acceptanceRecordId 为空），
 * 在新建需求或提交验收时通过 {@code bind*} 绑定到对应业务记录。
 */
@Entity
@Table(name = "attachments")
public class Attachment extends BaseEntity {

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private AttachmentScope scope;

    @Column(name = "requirement_id")
    private Long requirementId;

    @Column(name = "acceptance_record_id")
    private Long acceptanceRecordId;

    @Column(name = "project_id")
    private Long projectId;

    @Column(name = "task_hall_task_id")
    private Long taskHallTaskId;

    @Column(name = "task_hall_comment_id")
    private Long taskHallCommentId;

    @Column(name = "uploader_id", nullable = false)
    private Long uploaderId;

    @Column(name = "original_name", nullable = false, length = 255)
    private String originalName;

    @Column(name = "storage_provider", nullable = false, length = 32)
    private String storageProvider;

    @Column(name = "object_key", nullable = false, length = 160)
    private String objectKey;

    @Column(name = "content_type", nullable = false, length = 120)
    private String contentType;

    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;

    protected Attachment() {
    }

    public Attachment(AttachmentScope scope, Long uploaderId, String originalName, String storageProvider,
                      String objectKey, String contentType, long sizeBytes) {
        this.scope = scope;
        this.uploaderId = uploaderId;
        this.originalName = originalName;
        this.storageProvider = storageProvider;
        this.objectKey = objectKey;
        this.contentType = contentType;
        this.sizeBytes = sizeBytes;
    }

    public void bindToProject(Long projectId) {
        this.projectId = projectId;
    }

    public void bindToRequirement(Long requirementId, Long projectId) {
        this.requirementId = requirementId;
        this.projectId = projectId;
    }

    public void bindToAcceptance(Long requirementId, Long acceptanceRecordId, Long projectId) {
        this.requirementId = requirementId;
        this.acceptanceRecordId = acceptanceRecordId;
        this.projectId = projectId;
    }

    public void bindToTaskHall(Long taskHallTaskId) {
        this.taskHallTaskId = taskHallTaskId;
    }

    public void bindToTaskHallComment(Long taskHallCommentId) {
        this.taskHallCommentId = taskHallCommentId;
    }

    public Long getTaskHallTaskId() {
        return taskHallTaskId;
    }

    public Long getTaskHallCommentId() {
        return taskHallCommentId;
    }

    public AttachmentScope getScope() {
        return scope;
    }

    public Long getRequirementId() {
        return requirementId;
    }

    public Long getAcceptanceRecordId() {
        return acceptanceRecordId;
    }

    public Long getProjectId() {
        return projectId;
    }

    public Long getUploaderId() {
        return uploaderId;
    }

    public String getOriginalName() {
        return originalName;
    }

    public String getStorageProvider() {
        return storageProvider;
    }

    public String getObjectKey() {
        return objectKey;
    }

    public String getContentType() {
        return contentType;
    }

    public long getSizeBytes() {
        return sizeBytes;
    }
}