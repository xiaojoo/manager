package com.enterprise.manager.modules.taskhall.entity;

import com.enterprise.manager.common.model.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/** 任务大厅悬赏评论：任何员工均可发表，发榜人可关闭评论。 */
@Entity
@Table(name = "task_hall_comments")
public class TaskHallComment extends BaseEntity {

    @Column(name = "task_id", nullable = false)
    private Long taskId;

    @Column(name = "author_id")
    private Long authorId;

    @Column(name = "author_name", nullable = false, length = 80)
    private String authorName;

    @Column(nullable = false, length = 1000)
    private String content;

    @Column
    private Integer rating;

    protected TaskHallComment() {
    }

    public TaskHallComment(Long taskId, Long authorId, String authorName, String content, Integer rating) {
        this.taskId = taskId;
        this.authorId = authorId;
        this.authorName = authorName;
        this.content = content;
        this.rating = rating;
    }

    public Long getTaskId() {
        return taskId;
    }

    public Long getAuthorId() {
        return authorId;
    }

    public String getAuthorName() {
        return authorName;
    }

    public String getContent() {
        return content;
    }

    public Integer getRating() {
        return rating;
    }
}
