package com.enterprise.manager.modules.identity.repository;

import com.enterprise.manager.modules.identity.entity.Employee;
import com.enterprise.manager.modules.identity.enums.EmployeeStatus;
import com.enterprise.manager.security.PlatformRole;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface EmployeeRepository extends JpaRepository<Employee, Long> {

    Optional<Employee> findByEmployeeNo(String employeeNo);

    boolean existsByEmployeeNo(String employeeNo);

    List<Employee> findByStatusOrderByEmployeeNoAsc(EmployeeStatus status);

    @Query("""
            select e from Employee e
            where (:departmentId is null or e.departmentId = :departmentId)
              and (:status is null or e.status = :status)
              and (:keyword = '' or lower(e.name) like lower(concat('%', :keyword, '%'))
                   or lower(e.employeeNo) like lower(concat('%', :keyword, '%'))
                   or lower(coalesce(e.email, '')) like lower(concat('%', :keyword, '%')))
            order by e.employeeNo asc
            """)
    Page<Employee> search(@Param("keyword") String keyword,
                          @Param("departmentId") Long departmentId,
                          @Param("status") EmployeeStatus status,
                          Pageable pageable);

    long countByDepartmentId(Long departmentId);

    long countByDepartmentIdAndStatus(Long departmentId, EmployeeStatus status);

    @Query("select e.departmentId, count(e) from Employee e where e.departmentId is not null group by e.departmentId")
    List<Object[]> countByDepartment();

    @Query("""
            select count(e) from Employee e join e.platformRoles r
            where r = :role and e.status = :status
            """)
    long countByPlatformRoleAndStatus(@Param("role") PlatformRole role, @Param("status") EmployeeStatus status);

    @Query("""
            select e.title, count(e) from Employee e
            where e.title is not null and trim(e.title) <> ''
            group by e.title
            order by e.title
            """)
    List<Object[]> countByTitle();
}
