# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## Run the application

Before the first run, prepare the database tables. For an existing database,
apply `migrations/002_create_book_requests.sql` once. For a new installation,
create the tables with:

```powershell
python create_tables.py
```

To add the original accession-register fields to an existing database, apply
`migrations/003_add_dataset_book_metadata.sql` once. Then import the ODS
catalog (the source file remains unchanged):

```powershell
python import_dataset.py
```

The importer reads `..\dataset\All Accession Register Book Bank for CS Students.ods`
relative to this project, preserves existing book details, uses each barcode as
a book-copy accession number, and can be safely rerun. Source rows do not
contain structured floor/rack/shelf values, so imported books use an explicitly
unassigned location until staff record a physical shelf assignment.

Do not run `seed_sample_data.py` for the real catalog; it inserts demonstration
records. Use the ODS importer above to load the original library records.

Start the FastAPI backend from this directory:

```powershell
python -m uvicorn main:app --reload
```

In another terminal, install frontend dependencies if needed and start Vite:

```powershell
npm install
npm run dev
```

Vite proxies `/api` requests to `http://127.0.0.1:8000` by default. Set
`API_PROXY_TARGET` when the backend runs at a different address. For a frontend
deployment without the Vite development proxy, set `VITE_API_BASE_URL` to the
deployed API base URL and configure the backend's comma-separated
`SMART_LIBRARY_CORS_ORIGINS` allowlist with the frontend origin(s).

The connected flows include email/password sign-in with role validation, live
catalog search, librarian book/category/copy/location management and
circulation reporting, student profile and loan views, borrowing/renewal/return
actions, persistent reservation requests with librarian approval, and
book-location QR generation. Profile editing is unavailable because there is
no profile-update endpoint.

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
