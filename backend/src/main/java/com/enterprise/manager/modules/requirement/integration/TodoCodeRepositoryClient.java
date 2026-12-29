package com.enterprise.manager.modules.requirement.integration;

import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * 代码仓库关联占位实现。
 * TODO(code-repo): 接入真实代码仓库（GitLab/GitHub/Gitea 等）后移除占位返回逻辑。
 */
@Component
public class TodoCodeRepositoryClient implements CodeRepositoryClient {

    @Override
    public Optional<CodeRepositorySnapshot> fetchRequirementCode(Long requirementId, Long projectId) {
        // TODO(code-repo): 调用代码仓库接口查询需求关联仓库、分支与代码变更
        return Optional.empty();
    }
}
