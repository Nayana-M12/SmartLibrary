-- Book request coordination, borrower responses, and persistent notifications.
-- Apply after migration 006. Back up the database before applying this migration.

ALTER TABLE `book_requests`
    DROP CHECK `ck_book_requests_status_valid`,
    MODIFY COLUMN `status` VARCHAR(40) NOT NULL DEFAULT 'Pending',
    ADD COLUMN `assigned_copy_id` INT NULL,
    ADD COLUMN `assigned_borrower_id` INT NULL,
    ADD COLUMN `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    ADD CONSTRAINT `ck_book_requests_status_valid`
        CHECK (`status` COLLATE utf8mb4_0900_bin IN (
            'Pending',
            'Notified Borrower',
            'Accepted Return',
            'Declined',
            'Rejected',
            'Approved',
            'Awaiting Physical Return',
            'Available for Requester',
            'Fulfilled',
            'Cancelled',
            'Expired'
        )),
    ADD KEY `ix_book_requests_book_status_created`
        (`book_id`, `status`, `created_at`),
    ADD CONSTRAINT `fk_book_requests_assigned_copy`
        FOREIGN KEY (`assigned_copy_id`) REFERENCES `book_copies` (`id`),
    ADD CONSTRAINT `fk_book_requests_assigned_borrower`
        FOREIGN KEY (`assigned_borrower_id`) REFERENCES `students` (`student_id`);

CREATE TABLE `book_request_books` (
    `request_id` INT NOT NULL,
    `book_id` INT NOT NULL,
    PRIMARY KEY (`request_id`, `book_id`),
    KEY `ix_book_request_books_book_id` (`book_id`),
    CONSTRAINT `fk_book_request_books_request`
        FOREIGN KEY (`request_id`) REFERENCES `book_requests` (`id`),
    CONSTRAINT `fk_book_request_books_book`
        FOREIGN KEY (`book_id`) REFERENCES `books` (`id`)
) ENGINE=InnoDB;

INSERT INTO `book_request_books` (`request_id`, `book_id`)
SELECT `id`, `book_id` FROM `book_requests`;

ALTER TABLE `book_issues`
    ADD COLUMN `return_intent_at` DATETIME NULL,
    ADD COLUMN `return_intent_message` VARCHAR(500) NULL;

CREATE TABLE `book_request_borrower_responses` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `request_id` INT NOT NULL,
    `issue_id` INT NOT NULL,
    `response_status` VARCHAR(20) NOT NULL DEFAULT 'Pending',
    `message` VARCHAR(500) NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `responded_at` DATETIME NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_request_borrower_response_issue` (`request_id`, `issue_id`),
    KEY `ix_request_borrower_responses_issue_status`
        (`issue_id`, `response_status`),
    CONSTRAINT `ck_book_request_borrower_response_status_valid`
        CHECK (`response_status` COLLATE utf8mb4_0900_bin IN (
            'Pending', 'Accepted', 'Declined', 'Returned'
        )),
    CONSTRAINT `fk_request_borrower_responses_request`
        FOREIGN KEY (`request_id`) REFERENCES `book_requests` (`id`),
    CONSTRAINT `fk_request_borrower_responses_issue`
        FOREIGN KEY (`issue_id`) REFERENCES `book_issues` (`id`)
) ENGINE=InnoDB;

CREATE TABLE `notifications` (
    `id` INT NOT NULL AUTO_INCREMENT,
    `recipient_student_id` INT NOT NULL,
    `request_id` INT NULL,
    `issue_id` INT NULL,
    `notification_type` VARCHAR(50) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `message` TEXT NOT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `read_at` DATETIME NULL,
    PRIMARY KEY (`id`),
    KEY `ix_notifications_recipient_student_id` (`recipient_student_id`),
    KEY `ix_notifications_request_id` (`request_id`),
    KEY `ix_notifications_issue_id` (`issue_id`),
    CONSTRAINT `fk_notifications_recipient`
        FOREIGN KEY (`recipient_student_id`) REFERENCES `students` (`student_id`),
    CONSTRAINT `fk_notifications_request`
        FOREIGN KEY (`request_id`) REFERENCES `book_requests` (`id`),
    CONSTRAINT `fk_notifications_issue`
        FOREIGN KEY (`issue_id`) REFERENCES `book_issues` (`id`)
) ENGINE=InnoDB;
