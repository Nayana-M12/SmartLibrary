# 📚 Smart Library Management System

A web-based library management platform designed to simplify library operations, improve book accessibility, and manage library resources efficiently.

Built using **React.js, Vite, Python (FastAPI), and MySQL**, this project integrates a real-world library accession-register dataset containing **15,570 book records and 15,570 book copies**.

## 🚀 Project Overview

The Smart Library Management System provides a centralized platform for students and librarians to manage and access library resources.

It reduces manual library operations through digital book catalog management, real-time book search, borrowing and returning facilities, reservation management, and book-location tracking.

## ✨ Key Features

### 📖 Book Management
- Search books by title, author, ISBN, and available metadata.
- Manage books, categories, and individual book copies.
- Track book availability.

### 👨‍🎓 Student Management
- Email and password authentication.
- Role-based access for students and librarians.
- View student profiles and borrowing history.

### 🔄 Library Circulation
- Borrow, renew, and return books.
- Manage book reservation requests.
- Librarian approval of reservation requests.
- Circulation reporting.

### 📍 Smart Book Location
- Manage library locations.
- Generate QR codes for book locations.
- Track physical shelf assignments.

### 📊 Real Dataset Integration
- Import original library accession-register data.
- Process ODS spreadsheet records using Python.
- Preserve existing book details.
- Use barcodes as book-copy accession numbers.

## 📊 Dataset Information

This project integrates an original library accession-register dataset.

| Dataset Details | Information |
|---|---|
| Source file | All Accession Register Book Bank for CS Students.ods |
| File format | ODS (OpenDocument Spreadsheet) |
| Total imported book records | 15,570 |
| Total imported book copies | 15,570 |
| Import script | `import_dataset.py` |

**Dataset Processing:**
- Reads the original ODS spreadsheet.
- Imports book information into MySQL.
- Uses each barcode as a book-copy accession number.
- Preserves existing book details.
- Supports safe rerunning of the importer.
- Assigns an unassigned location where floor, rack, and shelf details are unavailable.

The original source dataset remains unchanged during importing.

## 🛠️ Technologies Used

| Technology | Purpose |
|---|---|
| React.js | Frontend development |
| Vite | Frontend development server |
| Python | Backend programming |
| FastAPI | REST API development |
| MySQL | Database management |
| PyMySQL | Python-MySQL connectivity |
| JavaScript | Frontend functionality |
| Git & GitHub | Version control |

## 📁 Project Structure

```text
SmartLibrary/
│
├── app/
├── migrations/
├── src/
├── main.py
├── create_tables.py
├── import_dataset.py
├── requirements.txt
├── package.json
├── index.html
├── .env.example
├── .gitignore
└── README.md
```

The original ODS dataset is stored in the parent `dataset` directory.

## ⚙️ Installation and Setup

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd SmartLibrary
```

### 2. Install Python Dependencies

```bash
python -m pip install -r requirements.txt
```

### 3. Configure MySQL Database

Install MySQL Server and MySQL Workbench.

Create the database:

```sql
CREATE DATABASE smart_library;
```

Configure your database credentials in the `.env` file using the project's expected environment variables.

**Important:** Never upload your actual `.env` file or database password to GitHub.

### 4. Create Database Tables

For a new installation:

```bash
python create_tables.py
```

For an existing database, apply the required migrations once:

```text
migrations/001_add_student_role.sql
migrations/002_create_book_requests.sql
migrations/003_add_dataset_book_metadata.sql
migrations/004_allow_shared_isbn_and_copy_provenance.sql
migrations/005_add_copy_level_locations.sql
migrations/006_unique_floor_rack_shelf.sql
migrations/007_book_request_return_coordination.sql
```

Migration 005 adds a nullable `book_copies.library_location_id` foreign key to
`library_locations.id`. Existing copies remain unassigned until their actual
locations are confirmed. Apply migrations manually in order; do not run the
importer until migration 004 and migration 005 have both completed.

Migration 007 extends the existing book-request workflow with borrower
responses, librarian-confirmed physical returns, request availability states,
and persistent in-app notifications. Back up the database and apply it once,
after migration 006, before using these request-coordination features.

### 5. Import the Library Dataset

The importer defaults to the validated 5,000-row file
`dataset/filtered_5000_valid_books.ods`. The original register remains available
for reference and is not used as the default import source.

Run:

```bash
python import_dataset.py
```

To explicitly select a different source file, use:

```text
python import_dataset.py --ods dataset/filtered_5000_valid_books.ods
```

The source register does not contain confirmed floor, rack, and shelf
assignments. Newly imported copies therefore start unassigned. For the
demonstration allocation, the project can generate a deterministic plan over
the existing Ground Floor racks and shelves. These placements are simulated
and are not verified real-world inventory.

Create and inspect the complete 5,000-copy preview before applying it:

```bash
python scripts/allocate_simulated_shelf_locations.py --preview
```

The full row-level CSV and validation/distribution report are written to
`reports/simulated_shelf_allocation_preview.csv` and
`reports/simulated_shelf_allocation_validation.json`. After reviewing that
preview, apply the same plan in one transaction:

```bash
python scripts/allocate_simulated_shelf_locations.py --apply
python scripts/allocate_simulated_shelf_locations.py --verify
```

The allocator uses R-01 through R-04 for general collection records and uses
R-05 through R-08 only when periodical metadata is present. It keeps copies
of a book together where possible, and reruns use the same deterministic
metadata ordering.

Do not run `seed_sample_data.py` for the real catalog because it inserts demonstration records.

### Demonstration Circulation Rules

On backend startup, the application creates the default rule row only when
`library_rules` is empty. The defaults are at most 3 active loans per student,
14 days per loan, and 1 renewal for another 14 days when no request for that
book is pending. Fines and penalties are not configured. Librarians can review
and change these demonstration settings at `/librarian/rules`; they are not
official institutional policies.

### 6. Start the FastAPI Backend

Open a terminal inside the project directory:

```bash
python -m uvicorn main:app --reload --port 8001
```

Backend URL:

http://127.0.0.1:8001

API Documentation:

http://127.0.0.1:8001/docs

### 7. Start the React Frontend

Open another terminal:

Install dependencies:

```bash
npm install
```

Start the Vite development server:

```bash
npm run dev
```

Frontend URL:

http://localhost:5173/

## 🔗 API Configuration

Vite proxies `/api` requests to:

```text
http://127.0.0.1:8001
```

By default, configure `API_PROXY_TARGET` if your backend runs at a different address.

For production deployment without the Vite development proxy:
- Configure `VITE_API_BASE_URL` with the deployed API URL.
- Configure `SMART_LIBRARY_CORS_ORIGINS` with the permitted frontend origins.

## 🔄 Application Workflow

1. Original library accession-register dataset is provided in ODS format.
2. Python processes and imports the dataset.
3. MySQL stores book and book-copy information.
4. FastAPI provides backend API services.
5. React displays the user interface.
6. Students and librarians access the available library services.

## 🎯 Project Objective

To develop an efficient and user-friendly digital library management system that simplifies book discovery, automates circulation activities, improves resource management, and provides easy access to library information.

## 🔮 Future Enhancements

- Advanced book recommendation system.
- Improved indoor library navigation.
- Automated overdue notifications.
- Enhanced analytics and reporting.
- Deployment with cloud database support.

## 👩‍💻 Project Information

**Project Name:** Smart Library Management System

**Project Type:** Academic / Web Development Project

**Domain:** Full Stack Web Development

**Status:** Development

---

*Developed using modern web technologies and real-world library dataset integration.*
