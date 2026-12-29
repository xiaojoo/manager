package com.enterprise.manager.modules.topology.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record EmployeeWorkflowTopologyResponse(
        Instant generatedAt,
        EmployeeNode employee,
        List<TaskNode> tasks,
        List<HrEventNode> hrEvents) {

    public record EmployeeNode(
            Long id,
            String employeeNo,
            String name,
            String title,
            String department,
            String status,
            List<String> platformRoles) {
    }

    public record TaskNode(
            Long id,
            Long projectId,
            String projectCode,
            String projectName,
            String title,
            String status,
            String priority,
            BigDecimal spentHours,
            Instant createdAt,
            Instant completedAt,
            PersonNode requester,
            PersonNode businessOwner,
            PersonNode assignee,
            PersonNode tester,
            List<PersonNode> participants,
            List<StageNode> stages,
            List<CodeChangeNode> codeChanges,
            List<ReleaseNode> releases) {
    }

    public record PersonNode(
            Long id,
            String employeeNo,
            String name,
            String title,
            String role) {
    }

    public record StageNode(
            String key,
            Long recordId,
            String label,
            String state,
            String actorName,
            Instant occurredAt,
            String detail) {
    }

    public record CodeChangeNode(
            Long id,
            String commitSha,
            String branchName,
            String title,
            String summary,
            int changedFiles,
            int insertedLines,
            int deletedLines,
            String status,
            String authorName,
            Instant occurredAt,
            boolean hasPatch,
            List<FileNode> files) {
    }

    public record FileNode(String path, int insertedLines, int deletedLines) {
    }

    public record ReleaseNode(
            Long id,
            Long codeChangeId,
            String releaseTag,
            String environment,
            String notes,
            String publisherName,
            Instant releasedAt) {
    }

    public record HrEventNode(
            Long id,
            String source,
            String eventType,
            String title,
            String detail,
            String status,
            String actorName,
            Instant occurredAt) {
    }
}
