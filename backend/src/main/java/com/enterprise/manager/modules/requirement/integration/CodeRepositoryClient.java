package com.enterprise.manager.modules.requirement.integration;

import java.util.Optional;

/**
 * 代码仓库关联接口（TODO: 后续接入真实代码仓库/代码托管平台）。
 * <p>后续实现应从需求关联的仓库拉取分支、提交、变更文件与代码差异，供 AI 完成度评估使用。</p>
 */
public interface CodeRepositoryClient {

    // TODO(code-repo): 接入代码仓库 API，根据 requirement/project 查询关联仓库、提交记录与改动文件
    Optional<CodeRepositorySnapshot> fetchRequirementCode(Long requirementId, Long projectId);

    record CodeRepositorySnapshot(String repositoryUrl, String branch, int changedFiles, String summary) {
    }
}
