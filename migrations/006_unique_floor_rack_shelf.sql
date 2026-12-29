-- Add one canonical database location for each floor/rack/shelf coordinate.
-- Existing locations are preserved; duplicate coordinates stop this migration.

SET @location_table_ok = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_locations'
      AND TABLE_TYPE = 'BASE TABLE' AND ENGINE = 'InnoDB'
);
SET @coordinate_columns_ok = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_locations'
      AND COLUMN_NAME IN ('floor_number', 'rack_number', 'shelf_number')
);
SET @duplicate_coordinate_groups = (
    SELECT COUNT(*) FROM (
        SELECT floor_number, rack_number, shelf_number
        FROM library_locations
        GROUP BY floor_number, rack_number, shelf_number
        HAVING COUNT(*) > 1
    ) AS duplicate_coordinates
);
SET @named_index_rows = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'library_locations'
      AND INDEX_NAME = 'uq_library_locations_floor_rack_shelf'
);
SET @named_index_valid = (
    SELECT COUNT(*) FROM (
        SELECT INDEX_NAME,
               MIN(NON_UNIQUE) AS non_unique,
               COUNT(*) AS column_count,
               MAX(SEQ_IN_INDEX) AS max_sequence,
               SUM(COLUMN_NAME = 'floor_number') AS floor_columns,
               SUM(COLUMN_NAME = 'rack_number') AS rack_columns,
               SUM(COLUMN_NAME = 'shelf_number') AS shelf_columns
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'library_locations'
          AND INDEX_NAME = 'uq_library_locations_floor_rack_shelf'
        GROUP BY INDEX_NAME
    ) AS named_coordinate_index
    WHERE non_unique = 0 AND column_count = 3 AND max_sequence = 3
      AND floor_columns = 1 AND rack_columns = 1 AND shelf_columns = 1
);
SET @equivalent_index_exists = (
    SELECT COUNT(*) FROM (
        SELECT INDEX_NAME,
               MIN(NON_UNIQUE) AS non_unique,
               COUNT(*) AS column_count,
               MAX(SEQ_IN_INDEX) AS max_sequence,
               SUM(COLUMN_NAME = 'floor_number') AS floor_columns,
               SUM(COLUMN_NAME = 'rack_number') AS rack_columns,
               SUM(COLUMN_NAME = 'shelf_number') AS shelf_columns
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'library_locations'
        GROUP BY INDEX_NAME
    ) AS coordinate_indexes
    WHERE non_unique = 0 AND column_count = 3 AND max_sequence = 3
      AND floor_columns = 1 AND rack_columns = 1 AND shelf_columns = 1
);

SET @migration_sql = IF(
    @location_table_ok = 1 AND @coordinate_columns_ok = 3
      AND @duplicate_coordinate_groups = 0
      AND (@named_index_rows = 0 OR @named_index_valid = 1),
    IF(
        @equivalent_index_exists = 0,
        'ALTER TABLE `library_locations` ADD UNIQUE INDEX `uq_library_locations_floor_rack_shelf` (`floor_number`, `rack_number`, `shelf_number`)',
        'SELECT ''Equivalent unique location-coordinate index already exists'' AS migration_status'
    ),
    'SELECT * FROM `__MIGRATION_006_LOCATION_COORDINATE_PREFLIGHT_FAILED__`'
);
PREPARE migration_006 FROM @migration_sql;
EXECUTE migration_006;
DEALLOCATE PREPARE migration_006;
