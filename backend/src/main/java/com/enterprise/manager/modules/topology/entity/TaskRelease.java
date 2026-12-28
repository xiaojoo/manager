package com.enterprise.manager.modules.topology.entity;

import com.enterprise.manager.common.model.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "task_releases")
public class TaskRelease extends BaseEntity {

    @Column(name = "requirement_id", nullable = false)
    private Long requirementId;

    @Column(name = "code_change_id")
    private Long codeChangeId;

    @Column(name = "publisher_id", nullable = false)
    private Long publisherId;

    @Column(name = "release_tag", nullable = false, length = 100)
    private String releaseTag;

    @Column(nullable = false, length = 80)
    private String environment;

    @Column(length = 1000)
    private String notes;

    @Column(name = "released_at", nullable = false)
    private Instant releasedAt;

    protected TaskRelease() {
    }

    public TaskRelease(Long requirementId, Long codeChangeId, Long publisherId, String releaseTag,
                       String environment, String notes, Instant releasedAt) {
        this.requirementId = requirementId;
        this.codeChangeId = codeChangeId;
        this.publisherId = publisherId;
        this.releaseTag = releaseTag;
        this.environment = environment;
        this.notes = notes;
        this.releasedAt = releasedAt;
    }

    public Long getRequirementId() { return requirementId; }
    public Long getCodeChangeId() { return codeChangeId; }
    public Long getPublisherId() { return publisherId; }
    public String getReleaseTag() { return releaseTag; }
    public String getEnvironment() { return environment; }
    public String getNotes() { return notes; }
    public Instant getReleasedAt() { return releasedAt; }
}
