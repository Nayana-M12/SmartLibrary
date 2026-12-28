-- PROPOSED MIGRATION 005 (DO NOT EXECUTE WITHOUT APPROVAL)
-- Run after migration 004. Adds a nullable location FK to physical copies.
-- Existing rows are preserved and remain NULL/Unassigned; this migration does
-- not infer, update, or delete any book-copy locations.

-- Required tables, engines, and referenced primary key.
SET @copy_table_ok = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
      AND TABLE_TYPE = 'BASE TABLE' AND ENGINE = 'InnoDB'
);
SET @location_table_ok = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_locations'
      AND TABLE_TYPE = 'BASE TABLE' AND ENGINE = 'InnoDB'
);
SET @location_primary_key_ok = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_locations'
      AND COLUMN_NAME = 'id' AND DATA_TYPE = 'int'
      AND COLUMN_KEY = 'PRI' AND COLUMN_TYPE NOT LIKE '%unsigned%'
);
SET @location_id_primary_index_valid = (
    SELECT COUNT(*) FROM (
        SELECT INDEX_NAME
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_locations'
          AND INDEX_NAME = 'PRIMARY'
        GROUP BY INDEX_NAME
        HAVING COUNT(*) = 1 AND MAX(SEQ_IN_INDEX) = 1
           AND SUM(COLUMN_NAME = 'id') = 1
    ) AS valid_location_primary_key
);
SET @preflight_sql = IF(
    @copy_table_ok = 1 AND @location_table_ok = 1
      AND @location_primary_key_ok = 1
      AND @location_id_primary_index_valid = 1,
    'SELECT 1',
    'SELECT * FROM `__MIGRATION_005_REQUIRED_INNODB_TABLE_OR_LOCATION_PRIMARY_KEY_MISMATCH__`'
);
PREPARE migration_005_tables_preflight FROM @preflight_sql;
EXECUTE migration_005_tables_preflight;
DEALLOCATE PREPARE migration_005_tables_preflight;

SET @copy_location_column_rows = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
      AND COLUMN_NAME = 'library_location_id'
);
SET @copy_location_column_valid = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
      AND COLUMN_NAME = 'library_location_id' AND DATA_TYPE = 'int'
      AND COLUMN_TYPE NOT LIKE '%unsigned%' AND IS_NULLABLE = 'YES'
);

-- If the expected index name is already used, it must be a nonunique
-- single-column index on library_location_id. Never accept a same-name mismatch.
SET @named_location_index_rows = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
      AND INDEX_NAME = 'ix_book_copies_library_location_id'
);
SET @named_location_index_valid = (
    SELECT COUNT(*) FROM (
        SELECT INDEX_NAME,
               MIN(NON_UNIQUE) AS non_unique,
               MAX(NON_UNIQUE) AS max_non_unique,
               COUNT(*) AS column_count,
               MAX(SEQ_IN_INDEX) AS max_seq,
               SUM(COLUMN_NAME = 'library_location_id') AS location_columns,
               MIN(INDEX_TYPE) AS min_index_type,
               MAX(INDEX_TYPE) AS max_index_type
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
          AND INDEX_NAME = 'ix_book_copies_library_location_id'
        GROUP BY INDEX_NAME
    ) AS valid_location_index
    WHERE non_unique = 1 AND max_non_unique = 1
      AND column_count = 1 AND max_seq = 1 AND location_columns = 1
      AND min_index_type = 'BTREE' AND max_index_type = 'BTREE'
);
SET @unique_location_indexes = (
    SELECT COUNT(*) FROM (
        SELECT INDEX_NAME,
               MIN(NON_UNIQUE) AS non_unique,
               MAX(NON_UNIQUE) AS max_non_unique,
               SUM(COLUMN_NAME = 'library_location_id') AS location_columns
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
        GROUP BY INDEX_NAME
    ) AS unique_location_indexes
    WHERE non_unique = 0 AND max_non_unique = 0
      AND location_columns > 0
);

-- Validate any existing FK on the copy location column and the planned name.
SET @location_fk_invalid = (
    SELECT COUNT(*) FROM (
        SELECT all_fk_columns.CONSTRAINT_NAME,
               COUNT(*) AS column_count,
               SUM(all_fk_columns.COLUMN_NAME = 'library_location_id') AS location_columns,
               SUM(all_fk_columns.COLUMN_NAME = 'library_location_id'
                   AND all_fk_columns.REFERENCED_TABLE_NAME = 'library_locations'
                   AND all_fk_columns.REFERENCED_COLUMN_NAME = 'id') AS correct_location_columns
        FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE AS all_fk_columns
        WHERE all_fk_columns.CONSTRAINT_SCHEMA = DATABASE()
          AND all_fk_columns.TABLE_NAME = 'book_copies'
          AND all_fk_columns.CONSTRAINT_NAME IN (
              SELECT location_fk.CONSTRAINT_NAME
              FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE AS location_fk
              WHERE location_fk.CONSTRAINT_SCHEMA = DATABASE()
                AND location_fk.TABLE_NAME = 'book_copies'
                AND location_fk.COLUMN_NAME = 'library_location_id'
                AND location_fk.REFERENCED_TABLE_NAME IS NOT NULL
          )
        GROUP BY all_fk_columns.CONSTRAINT_NAME
    ) AS invalid_location_fks
    WHERE column_count <> 1 OR location_columns <> 1
       OR correct_location_columns <> 1
);
SET @location_fk_valid = (
    SELECT COUNT(DISTINCT CONSTRAINT_NAME)
    FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
    WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
      AND COLUMN_NAME = 'library_location_id'
      AND REFERENCED_TABLE_NAME = 'library_locations'
      AND REFERENCED_COLUMN_NAME = 'id'
);
SET @planned_fk_name_rows = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND CONSTRAINT_NAME = 'fk_book_copies_library_location_id'
);
SET @planned_fk_name_valid = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND CONSTRAINT_NAME = 'fk_book_copies_library_location_id'
      AND TABLE_NAME = 'book_copies' AND COLUMN_NAME = 'library_location_id'
      AND REFERENCED_TABLE_NAME = 'library_locations'
      AND REFERENCED_COLUMN_NAME = 'id'
);

SET @location_schema_mismatch = (
    (@copy_location_column_rows > 0 AND @copy_location_column_valid <> 1)
    OR (@named_location_index_rows > 0 AND @named_location_index_valid <> 1)
    OR @unique_location_indexes > 0
    OR @location_fk_invalid > 0
    OR (@planned_fk_name_rows > 0
        AND (@planned_fk_name_rows <> 1 OR @planned_fk_name_valid <> 1))
);
SET @preflight_sql = IF(
    @location_schema_mismatch = 0,
    'SELECT 1',
    'SELECT * FROM `__MIGRATION_005_COPY_LOCATION_COLUMN_INDEX_OR_FOREIGN_KEY_MISMATCH__`'
);
PREPARE migration_005_location_preflight FROM @preflight_sql;
EXECUTE migration_005_location_preflight;
DEALLOCATE PREPARE migration_005_location_preflight;

-- Existing non-NULL values must all point to a real location before adding FK.
SET @copy_location_orphan_count = 0;
SET @orphan_check_sql = IF(
    @copy_location_column_rows = 0,
    'SELECT 0 INTO @copy_location_orphan_count',
    'SELECT COUNT(*) INTO @copy_location_orphan_count FROM `book_copies` AS bc LEFT JOIN `library_locations` AS ll ON ll.id = bc.library_location_id WHERE bc.library_location_id IS NOT NULL AND ll.id IS NULL'
);
PREPARE migration_005_orphan_check FROM @orphan_check_sql;
EXECUTE migration_005_orphan_check;
DEALLOCATE PREPARE migration_005_orphan_check;
SET @preflight_sql = IF(
    @copy_location_orphan_count = 0,
    'SELECT 1',
    'SELECT * FROM `__MIGRATION_005_ORPHANED_COPY_LOCATION_REFERENCE__`'
);
PREPARE migration_005_orphan_preflight FROM @preflight_sql;
EXECUTE migration_005_orphan_preflight;
DEALLOCATE PREPARE migration_005_orphan_preflight;

-- Add the nullable column only when absent. Existing copy rows receive NULL.
SET @add_copy_location_column_sql = IF(
    @copy_location_column_rows = 0,
    'ALTER TABLE `book_copies` ADD COLUMN `library_location_id` INT NULL',
    'SELECT ''Verified library_location_id already exists; skipping'' AS migration_status'
);
PREPARE add_copy_location_column FROM @add_copy_location_column_sql;
EXECUTE add_copy_location_column;
DEALLOCATE PREPARE add_copy_location_column;

-- Do not create a redundant index when an equivalent nonunique single-column
-- index already exists under another name.
SET @equivalent_location_index_count = (
    SELECT COUNT(*) FROM (
        SELECT INDEX_NAME,
               MIN(NON_UNIQUE) AS non_unique,
               MAX(NON_UNIQUE) AS max_non_unique,
               COUNT(*) AS column_count,
               MAX(SEQ_IN_INDEX) AS max_seq,
               SUM(COLUMN_NAME = 'library_location_id') AS location_columns,
               MIN(INDEX_TYPE) AS min_index_type,
               MAX(INDEX_TYPE) AS max_index_type
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
        GROUP BY INDEX_NAME
    ) AS equivalent_location_indexes
    WHERE non_unique = 1 AND max_non_unique = 1
      AND column_count = 1 AND max_seq = 1 AND location_columns = 1
      AND min_index_type = 'BTREE' AND max_index_type = 'BTREE'
);
SET @add_copy_location_index_sql = IF(
    @equivalent_location_index_count = 0,
    'CREATE INDEX `ix_book_copies_library_location_id` ON `book_copies` (`library_location_id`)',
    'SELECT ''Verified copy-location index already exists; skipping'' AS migration_status'
);
PREPARE add_copy_location_index FROM @add_copy_location_index_sql;
EXECUTE add_copy_location_index;
DEALLOCATE PREPARE add_copy_location_index;

-- Add the FK only if no valid FK already references library_locations.id.
SET @add_copy_location_fk_sql = IF(
    @location_fk_valid = 0,
    'ALTER TABLE `book_copies` ADD CONSTRAINT `fk_book_copies_library_location_id` FOREIGN KEY (`library_location_id`) REFERENCES `library_locations` (`id`)',
    'SELECT ''Verified copy-location foreign key already exists; skipping'' AS migration_status'
);
PREPARE add_copy_location_fk FROM @add_copy_location_fk_sql;
EXECUTE add_copy_location_fk;
DEALLOCATE PREPARE add_copy_location_fk;

-- Verify the resulting nullable column, a valid supporting index, and exactly
-- one single-column FK to library_locations.id. Reruns pass the same checks.
SET @final_copy_location_column_valid = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
      AND COLUMN_NAME = 'library_location_id' AND DATA_TYPE = 'int'
      AND COLUMN_TYPE NOT LIKE '%unsigned%' AND IS_NULLABLE = 'YES'
);
SET @final_location_index_count = (
    SELECT COUNT(*) FROM (
        SELECT INDEX_NAME,
               MIN(NON_UNIQUE) AS non_unique,
               MAX(NON_UNIQUE) AS max_non_unique,
               COUNT(*) AS column_count,
               MAX(SEQ_IN_INDEX) AS max_seq,
               SUM(COLUMN_NAME = 'library_location_id') AS location_columns,
               MIN(INDEX_TYPE) AS min_index_type,
               MAX(INDEX_TYPE) AS max_index_type
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
        GROUP BY INDEX_NAME
    ) AS final_location_indexes
    WHERE non_unique = 1 AND max_non_unique = 1
      AND column_count = 1 AND max_seq = 1 AND location_columns = 1
      AND min_index_type = 'BTREE' AND max_index_type = 'BTREE'
);
SET @final_location_fk_count = (
    SELECT COUNT(*) FROM (
        SELECT all_fk_columns.CONSTRAINT_NAME,
               COUNT(*) AS column_count,
               SUM(all_fk_columns.COLUMN_NAME = 'library_location_id') AS location_columns,
               SUM(all_fk_columns.COLUMN_NAME = 'library_location_id'
                   AND all_fk_columns.REFERENCED_TABLE_NAME = 'library_locations'
                   AND all_fk_columns.REFERENCED_COLUMN_NAME = 'id') AS correct_location_columns
        FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE AS all_fk_columns
        WHERE all_fk_columns.CONSTRAINT_SCHEMA = DATABASE()
          AND all_fk_columns.TABLE_NAME = 'book_copies'
          AND all_fk_columns.CONSTRAINT_NAME IN (
              SELECT location_fk.CONSTRAINT_NAME
              FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE AS location_fk
              WHERE location_fk.CONSTRAINT_SCHEMA = DATABASE()
                AND location_fk.TABLE_NAME = 'book_copies'
                AND location_fk.COLUMN_NAME = 'library_location_id'
                AND location_fk.REFERENCED_TABLE_NAME IS NOT NULL
          )
        GROUP BY all_fk_columns.CONSTRAINT_NAME
    ) AS final_location_fks
    WHERE column_count = 1 AND location_columns = 1
      AND correct_location_columns = 1
);
SET @final_location_fk_rows = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
    WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
      AND COLUMN_NAME = 'library_location_id'
      AND REFERENCED_TABLE_NAME IS NOT NULL
);
SET @final_location_unique_indexes = (
    SELECT COUNT(*) FROM (
        SELECT INDEX_NAME,
               MIN(NON_UNIQUE) AS non_unique,
               MAX(NON_UNIQUE) AS max_non_unique,
               SUM(COLUMN_NAME = 'library_location_id') AS location_columns
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
        GROUP BY INDEX_NAME
    ) AS final_unique_location_indexes
    WHERE non_unique = 0 AND max_non_unique = 0
      AND location_columns > 0
);
SET @final_location_schema_mismatch = (
    @final_copy_location_column_valid <> 1
    OR @final_location_index_count < 1
    OR @final_location_fk_count <> 1
    OR @final_location_fk_rows <> 1
    OR @final_location_unique_indexes <> 0
);
SET @preflight_sql = IF(
    @final_location_schema_mismatch = 0,
    'SELECT ''Migration 005 schema verified'' AS migration_status',
    'SELECT * FROM `__MIGRATION_005_RESULTING_SCHEMA_MISMATCH__`'
);
PREPARE migration_005_postcondition FROM @preflight_sql;
EXECUTE migration_005_postcondition;
DEALLOCATE PREPARE migration_005_postcondition;
