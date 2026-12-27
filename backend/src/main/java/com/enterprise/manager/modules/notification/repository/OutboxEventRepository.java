package com.enterprise.manager.modules.notification.repository;

import com.enterprise.manager.modules.notification.entity.OutboxEvent;
import com.enterprise.manager.modules.notification.enums.OutboxStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

public interface OutboxEventRepository extends JpaRepository<OutboxEvent, Long> {

    List<OutboxEvent> findByStatusAndAvailableAtLessThanEqualOrderByIdAsc(OutboxStatus status, Instant now,
                                                                         Pageable pageable);

    Page<OutboxEvent> findByStatus(OutboxStatus status, Pageable pageable);

    long countByStatus(OutboxStatus status);
}
