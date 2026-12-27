package com.enterprise.manager.modules.identity.entity;

import com.enterprise.manager.common.model.BaseEntity;
import com.enterprise.manager.modules.identity.enums.EmployeeStatus;
import com.enterprise.manager.security.PlatformRole;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;

import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "employees")
public class Employee extends BaseEntity {

    @Column(name = "employee_no", nullable = false, length = 32)
    private String employeeNo;

    @Column(nullable = false, length = 80)
    private String name;

    @Column(length = 160)
    private String email;

    @Column(length = 100)
    private String title;

    @Column(name = "department_id")
    private Long departmentId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private EmployeeStatus status = EmployeeStatus.ACTIVE;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "employee_platform_roles", joinColumns = @JoinColumn(name = "employee_id"))
    @Column(name = "platform_role", nullable = false, length = 32)
    @Enumerated(EnumType.STRING)
    private Set<PlatformRole> platformRoles = new HashSet<>();

    protected Employee() {
    }

    public Employee(String employeeNo, String name, String email, String title, Long departmentId) {
        this.employeeNo = employeeNo;
        this.name = name;
        this.email = email;
        this.title = title;
        this.departmentId = departmentId;
        this.status = EmployeeStatus.ACTIVE;
    }

    public String getEmployeeNo() {
        return employeeNo;
    }

    public void setEmployeeNo(String employeeNo) {
        this.employeeNo = employeeNo;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public Long getDepartmentId() {
        return departmentId;
    }

    public void setDepartmentId(Long departmentId) {
        this.departmentId = departmentId;
    }

    public EmployeeStatus getStatus() {
        return status;
    }

    public void setStatus(EmployeeStatus status) {
        this.status = status;
    }

    public Set<PlatformRole> getPlatformRoles() {
        return platformRoles;
    }

    public void setPlatformRoles(Set<PlatformRole> roles) {
        this.platformRoles.clear();
        if (roles != null) {
            this.platformRoles.addAll(roles);
        }
    }
}
