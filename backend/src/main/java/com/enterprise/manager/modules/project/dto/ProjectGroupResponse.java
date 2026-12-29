package com.enterprise.manager.modules.project.dto;

import java.time.Instant;
import java.util.List;

/** 项目组视图（树形扁平返回，含成员列表）。 */
public record ProjectGroupResponse(
        Long id,
        String name,
        Long parentId,
        long memberCount,
        List<ProjectGroupMemberResponse> members,
        Instant createdAt) {

    public record ProjectGroupMemberResponse(Long employeeId, String employeeNo, String name, String title) {
    }
}
