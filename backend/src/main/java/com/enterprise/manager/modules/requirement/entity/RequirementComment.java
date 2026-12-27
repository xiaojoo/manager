package com.enterprise.manager.modules.requirement.entity;

import com.enterprise.manager.common.model.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

@Entity
@Table(name = "requirement_comments")
public class RequirementComment extends BaseEntity {

    @Column(name = "requirement_id", nullable = false)
    private Long requirementId;

    @Column(name = "author_id", nullable = false)
    private Long authorId;

    @Column(nullable = false, length = 2000)
    private String body;

    protected RequirementComment() {
    }

    public RequirementComment(Long requirementId, Long authorId, String body) {
        this.requirementId = requirementId;
        this.authorId = authorId;
        this.body = body;
    }

    public Long getRequirementId() {
        return requirementId;
    }

    public Long getAuthorId() {
        return authorId;
    }

    public String getBody() {
        return body;
    }
}
