CREATE TABLE IF NOT EXISTS `book_requests` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `book_id` INT NOT NULL,
    `student_id` INT NOT NULL,
    `request_date` DATE NOT NULL,
    `note` VARCHAR(500) NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'Pending',
    PRIMARY KEY (`id`),
    KEY `ix_book_requests_student_status` (`student_id`, `status`),
    CONSTRAINT `ck_book_requests_status_valid`
        CHECK (`status` COLLATE utf8mb4_0900_bin IN
            ('Pending', 'Approved', 'Rejected', 'Cancelled')),
    CONSTRAINT `fk_book_requests_book_id`
        FOREIGN KEY (`book_id`) REFERENCES `books` (`id`),
    CONSTRAINT `fk_book_requests_student_id`
        FOREIGN KEY (`student_id`) REFERENCES `students` (`student_id`)
) ENGINE=InnoDB;
