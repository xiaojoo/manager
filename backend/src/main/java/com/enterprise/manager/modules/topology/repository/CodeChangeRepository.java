package com.enterprise.manager.modules.topology.repository;

import com.enterprise.manager.modules.topology.entity.CodeChange;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;

public interface CodeChangeRepository extends JpaRepository<CodeChange, Long> {

    @EntityGraph(attributePaths = "files")
    List<CodeChange> findByRequirementIdInOrderByOccurredAtDescIdDesc(Collection<Long> requirementIds);

    boolean existsByRequirementIdAndCommitShaIgnoreCase(Long requirementId, String commitSha);

    Optional<CodeChange> findByIdAndRequirementIdAndProjectId(Long id, Long requirementId, Long projectId);

    @Modifying
    @Query(value = "insert into code_change_patches (code_change_id, patch_text) values (:id, :patch)", nativeQuery = true)
    void savePatch(@Param("id") Long id, @Param("patch") String patch);

    @Query(value = "select code_change_id from code_change_patches where code_change_id in (:ids)", nativeQuery = true)
    Set<Long> findIdsWithPatch(@Param("ids") Collection<Long> ids);

    @Query(value = """
            select p.patch_text from code_change_patches p
            join code_changes c on c.id = p.code_change_id
            where c.id = :id and c.requirement_id = :task and c.project_id = :project
            """, nativeQuery = true)
    Optional<String> findPatch(@Param("id") Long id, @Param("task") Long task, @Param("project") Long project);
}
