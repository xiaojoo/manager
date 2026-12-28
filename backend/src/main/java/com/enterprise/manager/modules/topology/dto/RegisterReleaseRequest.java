package com.enterprise.manager.modules.topology.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public record RegisterReleaseRequest(
        Long codeChangeId,
        @NotBlank @Size(max = 100) String releaseTag,
        @NotBlank @Size(max = 80) String environment,
        @Size(max = 1000) String notes,
        @PastOrPresent Instant releasedAt) {
}
