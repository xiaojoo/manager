package com.enterprise.manager.modules.evaluation.entity;

import com.enterprise.manager.common.model.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/** 加权验收清单条目：完成百分比由 done 条目的权重之和除以总权重自动计算，不接受单一手填百分比。 */
@Entity
@Table(name = "acceptance_items")
public class AcceptanceItem extends BaseEntity {

    @Column(name = "requirement_id", nullable = false)
    private Long requirementId;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false)
    private int weight;

    @Column(nullable = false)
    private boolean done;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    protected AcceptanceItem() {
    }

    public AcceptanceItem(Long requirementId, String title, int weight, boolean done, int sortOrder) {
        this.requirementId = requirementId;
        this.title = title;
        this.weight = weight;
        this.done = done;
        this.sortOrder = sortOrder;
    }

    public Long getRequirementId() {
        return requirementId;
    }

    public String getTitle() {
        return title;
    }

    public int getWeight() {
        return weight;
    }

    public boolean isDone() {
        return done;
    }

    public int getSortOrder() {
        return sortOrder;
    }
}
