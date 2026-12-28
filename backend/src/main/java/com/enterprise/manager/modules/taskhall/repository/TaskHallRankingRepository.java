package com.enterprise.manager.modules.taskhall.repository;

import com.enterprise.manager.modules.taskhall.entity.TaskHallRanking;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TaskHallRankingRepository extends JpaRepository<TaskHallRanking, Long> {

    List<TaskHallRanking> findAllByOrderByPointsDescCompletedTasksDescEmployeeIdAsc();

    Optional<TaskHallRanking> findByEmployeeId(Long employeeId);
}