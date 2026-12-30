package com.enterprise.manager.modules.permission.service;

import com.enterprise.manager.common.exception.BadRequestException;
import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.json.JsonCodec;
import com.enterprise.manager.modules.audit.api.AuditEntry;
import com.enterprise.manager.modules.audit.api.AuditRecorder;
import com.enterprise.manager.modules.identity.api.JobTitleCount;
import com.enterprise.manager.modules.identity.api.IdentityQueryApi;
import com.enterprise.manager.modules.permission.dto.JobPermissionConfigResponse;
import com.enterprise.manager.modules.permission.dto.PermissionConfigResponse;
import com.enterprise.manager.modules.permission.dto.PermissionPointResponse;
import com.enterprise.manager.modules.permission.dto.RolePermissionConfigResponse;
import com.enterprise.manager.modules.permission.dto.SaveJobPermissionsRequest;
import com.enterprise.manager.modules.permission.entity.PermissionGrant;
import com.enterprise.manager.modules.permission.entity.PermissionPoint;
import com.enterprise.manager.modules.permission.enums.PermissionSubjectType;
import com.enterprise.manager.modules.permission.repository.PermissionGrantRepository;
import com.enterprise.manager.modules.permission.repository.PermissionPointRepository;
import com.enterprise.manager.security.CurrentUser;
import com.enterprise.manager.security.PlatformRole;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

/** 岗位与平台角色权限点配置：读取权限点目录与已开通权限，按岗位 / 平台角色整体保存勾选结果。 */
@Service
public class PermissionConfigService {

    /** 员工岗位为空或未匹配到任何已配置岗位时使用的兜底岗位键。 */
    public static final String DEFAULT_JOB_KEY = "__DEFAULT__";

    private final PermissionPointRepository pointRepository;
    private final PermissionGrantRepository grantRepository;
    private final IdentityQueryApi identityQueryApi;
    private final AuditRecorder auditRecorder;
    private final JsonCodec jsonCodec;

    public PermissionConfigService(PermissionPointRepository pointRepository,
                                   PermissionGrantRepository grantRepository,
                                   IdentityQueryApi identityQueryApi,
                                   AuditRecorder auditRecorder,
                                   JsonCodec jsonCodec) {
        this.pointRepository = pointRepository;
        this.grantRepository = grantRepository;
        this.identityQueryApi = identityQueryApi;
        this.auditRecorder = auditRecorder;
        this.jsonCodec = jsonCodec;
    }

    @Transactional(readOnly = true)
    public PermissionConfigResponse getConfig() {
        List<PermissionPoint> pointEntities = pointRepository.findAllByOrderBySortOrderAscIdAsc();
        List<PermissionPointResponse> points = pointEntities.stream()
                .map(p -> new PermissionPointResponse(p.getCode(), p.getName(), p.getCategory(),
                        p.getDescription(), p.getSortOrder()))
                .toList();
        List<String> order = pointEntities.stream().map(PermissionPoint::getCode).toList();

        Map<String, List<String>> jobGrants = new HashMap<>();
        for (PermissionGrant grant : grantRepository.findBySubjectType(PermissionSubjectType.JOB)) {
            jobGrants.computeIfAbsent(grant.getSubjectKey(), k -> new ArrayList<>()).add(grant.getPermissionCode());
        }
        Map<String, List<String>> roleGrants = new HashMap<>();
        for (PermissionGrant grant : grantRepository.findBySubjectType(PermissionSubjectType.PLATFORM_ROLE)) {
            roleGrants.computeIfAbsent(grant.getSubjectKey(), k -> new ArrayList<>()).add(grant.getPermissionCode());
        }

        Map<String, Long> employeeCounts = new HashMap<>();
        for (JobTitleCount count : identityQueryApi.countByJobTitle()) {
            employeeCounts.put(count.title(), count.count());
        }
        Set<String> titles = new TreeSet<>(employeeCounts.keySet());
        titles.addAll(jobGrants.keySet());
        titles.remove(DEFAULT_JOB_KEY);
        List<JobPermissionConfigResponse> jobs = titles.stream()
                .map(title -> new JobPermissionConfigResponse(title, employeeCounts.getOrDefault(title, 0L),
                        sortCodes(jobGrants.get(title), order)))
                .sorted(Comparator.comparingLong(JobPermissionConfigResponse::employeeCount).reversed()
                        .thenComparing(JobPermissionConfigResponse::title))
                .toList();

        List<String> defaultJobCodes = sortCodes(jobGrants.get(DEFAULT_JOB_KEY), order);

        List<RolePermissionConfigResponse> roles = new ArrayList<>();
        for (PlatformRole role : PlatformRole.values()) {
            roles.add(new RolePermissionConfigResponse(role, roleLabel(role),
                    sortCodes(roleGrants.get(role.name()), order)));
        }
        return new PermissionConfigResponse(points, defaultJobCodes, jobs, roles);
    }

    @Transactional
    public PermissionConfigResponse saveJobPermissions(SaveJobPermissionsRequest request, CurrentUser actor) {
        if (!actor.isGovernanceAdmin()) {
            throw new ForbiddenException("仅平台管理员或组织管理员可配置岗位权限");
        }
        String key = normalizeJobTitle(request.title());
        Set<String> target = validateCodes(request.permissionCodes());
        List<String> before = currentCodes(PermissionSubjectType.JOB, key);
        replaceGrants(PermissionSubjectType.JOB, key, target);
        List<String> after = sortedCodes(target);
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("JOB_PERMISSIONS_UPDATED")
                .resource("PERMISSION_CONFIG", 0L)
                .summary("更新岗位权限配置 · " + (DEFAULT_JOB_KEY.equals(key) ? "默认岗位" : key))
                .before(jsonCodec.write(before))
                .after(jsonCodec.write(after))
                .build());
        return getConfig();
    }

    @Transactional
    public PermissionConfigResponse saveRolePermissions(String roleValue, Set<String> permissionCodes,
                                                        CurrentUser actor) {
        if (!actor.isPlatformAdmin()) {
            throw new ForbiddenException("仅平台管理员可配置平台角色权限");
        }
        PlatformRole role = parseRole(roleValue);
        Set<String> target = validateCodes(permissionCodes);
        List<String> before = currentCodes(PermissionSubjectType.PLATFORM_ROLE, role.name());
        replaceGrants(PermissionSubjectType.PLATFORM_ROLE, role.name(), target);
        List<String> after = sortedCodes(target);
        auditRecorder.record(AuditEntry.builder()
                .actor(actor)
                .action("PLATFORM_ROLE_PERMISSIONS_UPDATED")
                .resource("PERMISSION_CONFIG", 0L)
                .summary("更新平台角色权限配置 · " + roleLabel(role))
                .before(jsonCodec.write(before))
                .after(jsonCodec.write(after))
                .build());
        return getConfig();
    }

    private String normalizeJobTitle(String rawTitle) {
        String title = rawTitle == null ? "" : rawTitle.strip();
        if (title.isEmpty() || DEFAULT_JOB_KEY.equals(title)) {
            return DEFAULT_JOB_KEY;
        }
        if (title.length() > 100) {
            throw new BadRequestException("岗位名称不能超过 100 个字符");
        }
        return title;
    }

    private PlatformRole parseRole(String roleValue) {
        if (roleValue == null || roleValue.isBlank()) {
            throw new BadRequestException("平台角色不能为空");
        }
        try {
            return PlatformRole.valueOf(roleValue.strip().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("未知的平台角色：" + roleValue);
        }
    }

    private Set<String> validateCodes(Set<String> codes) {
        if (codes == null) {
            throw new BadRequestException("权限点集合不能为空");
        }
        Set<String> known = pointRepository.findAllByOrderBySortOrderAscIdAsc().stream()
                .map(PermissionPoint::getCode)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        Set<String> normalized = new LinkedHashSet<>();
        for (String code : codes) {
            if (code == null || !known.contains(code.strip())) {
                throw new BadRequestException("存在未知的权限点：" + code);
            }
            normalized.add(code.strip());
        }
        return normalized;
    }

    private List<String> currentCodes(PermissionSubjectType type, String key) {
        return sortedCodes(grantRepository.findBySubjectTypeAndSubjectKey(type, key).stream()
                .map(PermissionGrant::getPermissionCode)
                .collect(Collectors.toSet()));
    }

    private void replaceGrants(PermissionSubjectType type, String key, Set<String> targetCodes) {
        List<PermissionGrant> existing = grantRepository.findBySubjectTypeAndSubjectKey(type, key);
        Set<String> existingCodes = existing.stream()
                .map(PermissionGrant::getPermissionCode)
                .collect(Collectors.toSet());
        List<PermissionGrant> removed = existing.stream()
                .filter(grant -> !targetCodes.contains(grant.getPermissionCode()))
                .toList();
        if (!removed.isEmpty()) {
            grantRepository.deleteAll(removed);
            // 先落库删除，避免与随后的新增在同一唯一键上冲突
            grantRepository.flush();
        }
        List<PermissionGrant> added = targetCodes.stream()
                .filter(code -> !existingCodes.contains(code))
                .map(code -> new PermissionGrant(type, key, code))
                .toList();
        if (!added.isEmpty()) {
            grantRepository.saveAll(added);
        }
    }

    private List<String> sortedCodes(Set<String> codes) {
        if (codes == null || codes.isEmpty()) {
            return List.of();
        }
        List<String> order = pointRepository.findAllByOrderBySortOrderAscIdAsc().stream()
                .map(PermissionPoint::getCode)
                .toList();
        List<String> result = sortCodes(codes, order);
        if (result.size() != codes.size()) {
            // 理论上不会出现；兜底保留未知编码，便于排查历史脏数据
            Set<String> unknown = new LinkedHashSet<>(codes);
            unknown.removeAll(result);
            List<String> merged = new ArrayList<>(result);
            merged.addAll(unknown);
            return List.copyOf(merged);
        }
        return result;
    }

    private static List<String> sortCodes(Iterable<String> codes, List<String> order) {
        if (codes == null) {
            return List.of();
        }
        Set<String> present = new LinkedHashSet<>();
        codes.forEach(present::add);
        List<String> sorted = new ArrayList<>();
        for (String code : order) {
            if (present.remove(code)) {
                sorted.add(code);
            }
        }
        sorted.addAll(present);
        return List.copyOf(sorted);
    }

    private static String roleLabel(PlatformRole role) {
        return switch (role) {
            case PLATFORM_ADMIN -> "平台管理员";
            case ORG_ADMIN -> "组织管理员";
        };
    }
}
