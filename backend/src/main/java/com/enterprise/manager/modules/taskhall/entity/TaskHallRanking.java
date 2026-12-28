package com.enterprise.manager.modules.taskhall.entity;

import com.enterprise.manager.common.model.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/** 天骄榜排名快照：按累计功勋与已结榜数量排行。 */
@Entity
@Table(name = "task_hall_rankings")
public class TaskHallRanking extends BaseEntity {

    @Column(name = "employee_id", nullable = false, unique = true)
    private Long employeeId;

    @Column(nullable = false)
    private int points;

    @Column(name = "completed_tasks", nullable = false)
    private int completedTasks;

    @Column(name = "streak_days", nullable = false)
    private int streakDays;

    @Column(name = "honor_title", nullable = false, length = 64)
    private String honorTitle;

    protected TaskHallRanking() {
    }

    public TaskHallRanking(Long employeeId, int points, int completedTasks, int streakDays, String honorTitle) {
        this.employeeId = employeeId;
        this.points = points;
        this.completedTasks = completedTasks;
        this.streakDays = streakDays;
        this.honorTitle = honorTitle;
    }

    public Long getEmployeeId() {
        return employeeId;
    }

    public int getPoints() {
        return points;
    }

    public int getCompletedTasks() {
        return completedTasks;
    }

    public int getStreakDays() {
        return streakDays;
    }

    public String getHonorTitle() {
        return honorTitle;
    }

    /** 悬赏结榜时发放功勋并累计结榜数。 */
    public void award(int rewardPoints) {
        this.points += rewardPoints;
        this.completedTasks += 1;
    }
}