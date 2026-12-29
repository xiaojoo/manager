package com.enterprise.manager.modules.project.dto;

import com.enterprise.manager.modules.attachment.api.AttachmentResponse;
import com.enterprise.manager.modules.project.enums.ProjectRole;
import com.enterprise.manager.modules.project.enums.ProjectStatus;

import java.time.Instant;
import java.util.List;

public record ProjectDetailResponse(
        Long id,
        String code,
        String name,
        String description,
        Long projectGroupId,
        String projectGroupName,
        ProjectStatus status,
        ProjectRole myRole,
        boolean canManageMembers,
        boolean canEditProject,
        List<AttachmentResponse> attachments,
        List<ProjectMemberResponse> members,
        Instant createdAt,
        Instant updatedAt) {
}
