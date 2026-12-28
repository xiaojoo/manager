package com.enterprise.manager.modules.topology.entity;

import com.enterprise.manager.common.model.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Entity;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "code_changes")
public class CodeChange extends BaseEntity {

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    @Column(name = "requirement_id")
    private Long requirementId;

    @Column(name = "author_id", nullable = false)
    private Long authorId;

    @Column(name = "commit_sha", nullable = false, length = 64)
    private String commitSha;

    @Column(name = "branch_name", nullable = false, length = 160)
    private String branchName;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(length = 1000)
    private String summary;

    @Column(name = "changed_files", nullable = false)
    private int changedFiles;

    @Column(name = "inserted_lines", nullable = false)
    private int insertedLines;

    @Column(name = "deleted_lines", nullable = false)
    private int deletedLines;

    @Column(nullable = false, length = 24)
    private String status;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    @Embeddable
    public record FileChange(
            @Column(name = "file_path", nullable = false, length = 512) String path,
            @Column(name = "inserted_lines", nullable = false) int insertedLines,
            @Column(name = "deleted_lines", nullable = false) int deletedLines) {
    }

    @ElementCollection
    @CollectionTable(name = "code_change_files", joinColumns = @JoinColumn(name = "code_change_id"))
    @OrderBy("path")
    private List<FileChange> files = new ArrayList<>();

    protected CodeChange() {
    }

    public CodeChange(Long projectId, Long requirementId, Long authorId, String commitSha, String branchName,
                      String title, String summary, List<FileChange> files, String status, Instant occurredAt) {
        this.projectId = projectId;
        this.requirementId = requirementId;
        this.authorId = authorId;
        this.commitSha = commitSha;
        this.branchName = branchName;
        this.title = title;
        this.summary = summary;
        this.files.addAll(files);
        this.changedFiles = files.size();
        this.insertedLines = files.stream().mapToInt(FileChange::insertedLines).sum();
        this.deletedLines = files.stream().mapToInt(FileChange::deletedLines).sum();
        this.status = status;
        this.occurredAt = occurredAt;
    }

    public Long getProjectId() { return projectId; }
    public Long getRequirementId() { return requirementId; }
    public Long getAuthorId() { return authorId; }
    public String getCommitSha() { return commitSha; }
    public String getBranchName() { return branchName; }
    public String getTitle() { return title; }
    public String getSummary() { return summary; }
    public int getChangedFiles() { return changedFiles; }
    public int getInsertedLines() { return insertedLines; }
    public int getDeletedLines() { return deletedLines; }
    public String getStatus() { return status; }
    public Instant getOccurredAt() { return occurredAt; }
    public List<FileChange> getFiles() { return List.copyOf(files); }

}
