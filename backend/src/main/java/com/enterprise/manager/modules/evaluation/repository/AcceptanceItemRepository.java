package com.enterprise.manager.modules.evaluation.repository;

import com.enterprise.manager.modules.evaluation.entity.AcceptanceItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface AcceptanceItemRepository extends JpaRepository<AcceptanceItem, Long> {

    List<AcceptanceItem> findByRequirementIdOrderBySortOrderAscIdAsc(Long requirementId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from AcceptanceItem i where i.requirementId = :requirementId")
    int deleteAllByRequirementId(@Param("requirementId") Long requirementId);
}
