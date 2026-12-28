-- PROPOSED MIGRATION 004 (DO NOT EXECUTE WITHOUT APPROVAL)
-- Removes only the confirmed single-column UNIQUE index named `isbn`.
-- Composite indexes are never dropped. Unexpected definitions abort before DDL.

SET @books_table_count = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'books'
      AND TABLE_TYPE = 'BASE TABLE'
);
SET @copies_table_count = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
      AND TABLE_TYPE = 'BASE TABLE'
);
SET @preflight_sql = IF(
    @books_table_count = 1 AND @copies_table_count = 1,
    'SELECT 1',
    'SELECT * FROM `__MIGRATION_004_REQUIRED_TABLES_MISSING__`'
);
PREPARE migration_004_preflight FROM @preflight_sql;
EXECUTE migration_004_preflight;
DEALLOCATE PREPARE migration_004_preflight;

-- The model expects a nullable VARCHAR(20) ISBN.
SET @isbn_column_count = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'books'
      AND COLUMN_NAME = 'isbn'
);
SET @isbn_column_valid = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'books'
      AND COLUMN_NAME = 'isbn' AND DATA_TYPE = 'varchar'
      AND CHARACTER_MAXIMUM_LENGTH = 20 AND IS_NULLABLE = 'YES'
);

-- Validate the confirmed unique index before any change. If it is already
-- dropped, reruns proceed only when the replacement index has the right shape.
SET @isbn_index_rows = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'books'
      AND INDEX_NAME = 'isbn'
);
SET @isbn_unique_index_valid = (
    SELECT COUNT(*) FROM (
        SELECT INDEX_NAME,
               MIN(NON_UNIQUE) AS non_unique,
               COUNT(*) AS column_count,
               MAX(SEQ_IN_INDEX) AS max_seq,
               SUM(COLUMN_NAME = 'isbn') AS isbn_columns,
               MIN(INDEX_TYPE) AS min_index_type,
               MAX(INDEX_TYPE) AS max_index_type
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'books'
          AND INDEX_NAME = 'isbn'
        GROUP BY INDEX_NAME
    ) AS valid_isbn_index
    WHERE non_unique = 0 AND column_count = 1 AND max_seq = 1
      AND isbn_columns = 1 AND min_index_type = 'BTREE'
      AND max_index_type = 'BTREE'
);
SET @other_unique_isbn_indexes = (
    SELECT COUNT(*) FROM (
        SELECT INDEX_NAME,
               MIN(NON_UNIQUE) AS non_unique,
               SUM(COLUMN_NAME = 'isbn') AS isbn_columns
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'books'
        GROUP BY INDEX_NAME
    ) AS other_isbn_indexes
    WHERE non_unique = 0 AND INDEX_NAME <> 'isbn'
      AND isbn_columns > 0
);
SET @replacement_index_rows = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'books'
      AND INDEX_NAME = 'ix_books_isbn'
);
SET @replacement_index_valid = (
    SELECT COUNT(*) FROM (
        SELECT INDEX_NAME,
               MIN(NON_UNIQUE) AS non_unique,
               COUNT(*) AS column_count,
               MAX(SEQ_IN_INDEX) AS max_seq,
               SUM(COLUMN_NAME = 'isbn') AS isbn_columns,
               MIN(INDEX_TYPE) AS min_index_type,
               MAX(INDEX_TYPE) AS max_index_type
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'books'
          AND INDEX_NAME = 'ix_books_isbn'
        GROUP BY INDEX_NAME
    ) AS valid_replacement_index
    WHERE non_unique = 1 AND column_count = 1 AND max_seq = 1
      AND isbn_columns = 1 AND min_index_type = 'BTREE'
      AND max_index_type = 'BTREE'
);
SET @isbn_schema_mismatch = (
    @isbn_column_count <> 1 OR @isbn_column_valid <> 1
    OR (@isbn_index_rows > 0 AND @isbn_unique_index_valid <> 1)
    OR @other_unique_isbn_indexes > 0
    OR (@replacement_index_rows > 0 AND @replacement_index_valid <> 1)
);
SET @preflight_sql = IF(
    @isbn_schema_mismatch = 0,
    'SELECT 1',
    'SELECT * FROM `__MIGRATION_004_ISBN_INDEX_OR_COLUMN_DEFINITION_MISMATCH__`'
);
PREPARE migration_004_isbn_preflight FROM @preflight_sql;
EXECUTE migration_004_isbn_preflight;
DEALLOCATE PREPARE migration_004_isbn_preflight;

-- Validate all provenance columns before altering any table. Missing columns
-- are expected; present columns must have the exact nullable VARCHAR shape.
SET @provenance_mismatches = (
    SELECT COUNT(*) FROM (
        SELECT expected.column_name, expected.expected_length,
               COUNT(actual.COLUMN_NAME) AS found_count,
               MAX(actual.DATA_TYPE) AS data_type,
               MAX(actual.CHARACTER_MAXIMUM_LENGTH) AS char_length,
               MAX(actual.IS_NULLABLE) AS is_nullable
        FROM (
            SELECT 'source_title' AS column_name, 255 AS expected_length
            UNION ALL SELECT 'source_isbn', 20
            UNION ALL SELECT 'source_edition', 50
            UNION ALL SELECT 'source_note', 500
        ) AS expected
        LEFT JOIN INFORMATION_SCHEMA.COLUMNS AS actual
          ON actual.TABLE_SCHEMA = DATABASE()
         AND actual.TABLE_NAME = 'book_copies'
         AND actual.COLUMN_NAME = expected.column_name
        GROUP BY expected.column_name, expected.expected_length
    ) AS column_definitions
    WHERE found_count > 0
      AND (found_count <> 1 OR data_type <> 'varchar'
           OR char_length <> expected_length OR is_nullable <> 'YES')
);
SET @preflight_sql = IF(
    @provenance_mismatches = 0,
    'SELECT 1',
    'SELECT * FROM `__MIGRATION_004_PROVENANCE_COLUMN_DEFINITION_MISMATCH__`'
);
PREPARE migration_004_provenance_preflight FROM @preflight_sql;
EXECUTE migration_004_provenance_preflight;
DEALLOCATE PREPARE migration_004_provenance_preflight;

-- Drop only the verified, single-column UNIQUE index named `isbn`.
SET @drop_isbn_sql = IF(
    @isbn_index_rows = 1,
    'ALTER TABLE `books` DROP INDEX `isbn`',
    'SELECT ''Verified ISBN-only unique index is already absent; skipping'' AS migration_status'
);
PREPARE drop_verified_isbn_index FROM @drop_isbn_sql;
EXECUTE drop_verified_isbn_index;
DEALLOCATE PREPARE drop_verified_isbn_index;

-- Add the expected nonunique ISBN index, or leave an already validated one.
SET @add_isbn_sql = IF(
    @replacement_index_rows = 0,
    'CREATE INDEX `ix_books_isbn` ON `books` (`isbn`)',
    'SELECT ''Verified ix_books_isbn already exists; skipping'' AS migration_status'
);
PREPARE add_verified_isbn_index FROM @add_isbn_sql;
EXECUTE add_verified_isbn_index;
DEALLOCATE PREPARE add_verified_isbn_index;

-- Add the four nullable copy-level provenance fields.
SET @add_source_title_sql = IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
       AND COLUMN_NAME = 'source_title') = 0,
    'ALTER TABLE `book_copies` ADD COLUMN `source_title` VARCHAR(255) NULL',
    'SELECT 1'
);
PREPARE add_source_title FROM @add_source_title_sql;
EXECUTE add_source_title;
DEALLOCATE PREPARE add_source_title;

SET @add_source_isbn_sql = IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
       AND COLUMN_NAME = 'source_isbn') = 0,
    'ALTER TABLE `book_copies` ADD COLUMN `source_isbn` VARCHAR(20) NULL',
    'SELECT 1'
);
PREPARE add_source_isbn FROM @add_source_isbn_sql;
EXECUTE add_source_isbn;
DEALLOCATE PREPARE add_source_isbn;

SET @add_source_edition_sql = IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
       AND COLUMN_NAME = 'source_edition') = 0,
    'ALTER TABLE `book_copies` ADD COLUMN `source_edition` VARCHAR(50) NULL',
    'SELECT 1'
);
PREPARE add_source_edition FROM @add_source_edition_sql;
EXECUTE add_source_edition;
DEALLOCATE PREPARE add_source_edition;

SET @add_source_note_sql = IF(
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'book_copies'
       AND COLUMN_NAME = 'source_note') = 0,
    'ALTER TABLE `book_copies` ADD COLUMN `source_note` VARCHAR(500) NULL',
    'SELECT 1'
);
PREPARE add_source_note FROM @add_source_note_sql;
EXECUTE add_source_note;
DEALLOCATE PREPARE add_source_note;

-- Verify the complete resulting schema. This also makes reruns fail clearly
-- if a same-named index or provenance column was changed after migration.
SET @final_isbn_index_rows = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'books'
      AND INDEX_NAME = 'isbn'
);
SET @final_replacement_index_valid = (
    SELECT COUNT(*) FROM (
        SELECT INDEX_NAME,
               MIN(NON_UNIQUE) AS non_unique,
               COUNT(*) AS column_count,
               MAX(SEQ_IN_INDEX) AS max_seq,
               SUM(COLUMN_NAME = 'isbn') AS isbn_columns,
               MIN(INDEX_TYPE) AS min_index_type,
               MAX(INDEX_TYPE) AS max_index_type
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'books'
          AND INDEX_NAME = 'ix_books_isbn'
        GROUP BY INDEX_NAME
    ) AS final_isbn_index
    WHERE non_unique = 1 AND column_count = 1 AND max_seq = 1
      AND isbn_columns = 1 AND min_index_type = 'BTREE'
      AND max_index_type = 'BTREE'
);
SET @final_unique_isbn_indexes = (
    SELECT COUNT(*) FROM (
        SELECT INDEX_NAME,
               MIN(NON_UNIQUE) AS non_unique,
               SUM(COLUMN_NAME = 'isbn') AS isbn_columns
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'books'
        GROUP BY INDEX_NAME
    ) AS final_unique_isbn_index
    WHERE non_unique = 0 AND isbn_columns > 0
);
SET @final_provenance_mismatches = (
    SELECT COUNT(*) FROM (
        SELECT expected.column_name, expected.expected_length,
               COUNT(actual.COLUMN_NAME) AS found_count,
               MAX(actual.DATA_TYPE) AS data_type,
               MAX(actual.CHARACTER_MAXIMUM_LENGTH) AS char_length,
               MAX(actual.IS_NULLABLE) AS is_nullable
        FROM (
            SELECT 'source_title' AS column_name, 255 AS expected_length
            UNION ALL SELECT 'source_isbn', 20
            UNION ALL SELECT 'source_edition', 50
            UNION ALL SELECT 'source_note', 500
        ) AS expected
        LEFT JOIN INFORMATION_SCHEMA.COLUMNS AS actual
          ON actual.TABLE_SCHEMA = DATABASE()
         AND actual.TABLE_NAME = 'book_copies'
         AND actual.COLUMN_NAME = expected.column_name
        GROUP BY expected.column_name, expected.expected_length
    ) AS final_column_definitions
    WHERE found_count <> 1 OR data_type <> 'varchar'
       OR char_length <> expected_length OR is_nullable <> 'YES'
);
SET @final_schema_mismatch = (
    @final_isbn_index_rows <> 0
    OR @final_replacement_index_valid <> 1
    OR @final_unique_isbn_indexes <> 0
    OR @final_provenance_mismatches <> 0
);
SET @preflight_sql = IF(
    @final_schema_mismatch = 0,
    'SELECT ''Migration 004 schema verified'' AS migration_status',
    'SELECT * FROM `__MIGRATION_004_RESULTING_SCHEMA_MISMATCH__`'
);
PREPARE migration_004_postcondition FROM @preflight_sql;
EXECUTE migration_004_postcondition;
DEALLOCATE PREPARE migration_004_postcondition;
