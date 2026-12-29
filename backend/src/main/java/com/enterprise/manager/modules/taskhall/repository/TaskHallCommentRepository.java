package com.enterprise.manager.modules.taskhall.repository;

import com.enterprise.manager.modules.taskhall.entity.TaskHallComment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TaskHallCommentRepository extends JpaRepository<TaskHallComment, Long> {

    List<TaskHallComment> findByTaskIdOrderByCreatedAtAscIdAsc(Long taskId);
}
