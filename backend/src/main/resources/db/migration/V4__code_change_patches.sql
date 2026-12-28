-- Keep patch bodies out of the employee-wide graph and fetch them on demand.
CREATE TABLE code_change_patches (
    code_change_id BIGINT PRIMARY KEY REFERENCES code_changes(id) ON DELETE CASCADE,
    patch_text TEXT NOT NULL
);
