package com.enterprise.manager.modules.topology.repository;

import com.enterprise.manager.modules.topology.entity.HrWorkflowEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface HrWorkflowEventRepository extends JpaRepository<HrWorkflowEvent, Long> {

    List<HrWorkflowEvent> findByEmployeeIdOrderByOccurredAtDesc(Long employeeId);
}
