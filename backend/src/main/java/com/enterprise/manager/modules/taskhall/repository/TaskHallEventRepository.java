package com.enterprise.manager.modules.taskhall.repository;

import com.enterprise.manager.modules.taskhall.entity.TaskHallEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TaskHallEventRepository extends JpaRepository<TaskHallEvent, Long> {

    List<TaskHallEvent> findByTaskIdOrderByCreatedAtAscIdAsc(Long taskId);
}