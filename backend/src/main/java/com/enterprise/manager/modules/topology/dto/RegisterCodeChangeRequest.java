package com.enterprise.manager.modules.topology.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public record RegisterCodeChangeRequest(
        @NotBlank @Pattern(regexp = "[a-fA-F0-9]{7,64}", message = "提交哈希应为 7 至 64 位十六进制字符") String commitSha,
        @NotBlank @Size(max = 160) String branchName,
        @NotBlank @Size(max = 200) String title,
        @Size(max = 1000) String summary,
        @NotNull Status status,
        @PastOrPresent Instant occurredAt,
        @Size(max = 262144, message = "代码差异最多 262144 个字符") String patch,
        @NotEmpty @Size(max = 500) List<@NotNull @Valid FileChange> files) {

    public enum Status {
        IN_PROGRESS, READY, REVIEW, MERGED
    }

    public record FileChange(
            @NotBlank @Size(max = 512) String path,
            @NotNull @PositiveOrZero @Max(4_000_000) Integer insertedLines,
            @NotNull @PositiveOrZero @Max(4_000_000) Integer deletedLines) {
    }
}
