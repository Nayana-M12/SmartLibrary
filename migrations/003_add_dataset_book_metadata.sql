ALTER TABLE `books`
    ADD COLUMN `publication_year` VARCHAR(20) NULL,
    ADD COLUMN `publisher` VARCHAR(255) NULL,
    ADD COLUMN `publication_place` VARCHAR(100) NULL,
    ADD COLUMN `pages` VARCHAR(50) NULL,
    ADD COLUMN `call_number` VARCHAR(100) NULL,
    ADD COLUMN `item_type` VARCHAR(100) NULL,
    ADD COLUMN `price` VARCHAR(20) NULL,
    ADD COLUMN `collection_code` VARCHAR(50) NULL,
    ADD COLUMN `subject` VARCHAR(500) NULL;
