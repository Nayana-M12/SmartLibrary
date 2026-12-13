-- Re-runs skip the ALTER if the role column already exists.
-- The NOT NULL default assigns student to existing rows and future inserts.
SET @student_role_column_exists = (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'students'
      AND COLUMN_NAME = 'role'
);

SET @student_role_migration = IF(
    @student_role_column_exists = 0,
    'ALTER TABLE `students` ADD COLUMN `role` VARCHAR(20) NOT NULL DEFAULT ''student''',
    'SELECT ''students.role already exists; skipping migration'' AS migration_status'
);

PREPARE add_student_role FROM @student_role_migration;
EXECUTE add_student_role;
DEALLOCATE PREPARE add_student_role;
