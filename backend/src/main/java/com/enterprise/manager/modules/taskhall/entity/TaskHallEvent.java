package com.enterprise.manager.modules.taskhall.entity;

import com.enterprise.manager.common.model.BaseEntity;
import com.enterprise.manager.modules.taskhall.enums.TaskHallEventType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

/** 任务大厅交互动态：发榜、接榜、提交、审批与关闭等记录，所有员工可见。 */
@Entity
@Table(name = "task_hall_events")
public class TaskHallEvent extends BaseEntity {

    @Column(name = "task_id", nullable = false)
    private Long taskId;

    @Column(name = "actor_id")
    private Long actorId;

    @Column(name = "actor_name", nullable = false, length = 80)
    private String actorName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private TaskHallEventType type;

    @Column(length = 2000)
    private String content;

    protected TaskHallEvent() {
    }

    public TaskHallEvent(Long taskId, Long actorId, String actorName, TaskHallEventType type, String content) {
        this.taskId = taskId;
        this.actorId = actorId;
        this.actorName = actorName;
        this.type = type;
        this.content = content;
    }

    public Long getTaskId() {
        return taskId;
    }

    public Long getActorId() {
        return actorId;
    }

    public String getActorName() {
        return actorName;
    }

    public TaskHallEventType getType() {
        return type;
    }

    public String getContent() {
        return content;
    }
}