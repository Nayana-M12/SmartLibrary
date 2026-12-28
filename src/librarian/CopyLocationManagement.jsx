import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookCopy, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { DataTable } from '../components/ui/Table';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal, ConfirmDialog } from '../components/ui/Modal';
import { FormField, Input, Select } from '../components/ui/FormField';
import { Badge } from '../components/ui/Badge';
import { useToast } from '../components/ui/useToast';
import { apiRequest } from '../utils/api';

const EMPTY_FORM = { book_id: '', accession_number: '', library_location_id: '' };

function toInventoryRow(copy, bookById, locationById) {
  const book = bookById.get(copy.book_id);
  const location =
    copy.library_location_id == null
      ? null
      : locationById.get(Number(copy.library_location_id)) || copy.location || null;
  const floor =
    !location || location.rack_number === 'Unassigned'
      ? 'Unassigned'
      : location.floor_number === 0
        ? 'Ground Floor'
        : location.floor_number === 1
          ? 'First Floor'
          : location.floor_number === 2
            ? 'Second Floor'
            : `Floor ${location.floor_number}`;

  return {
    ...copy,
    bookTitle: book?.title || `Book ${copy.book_id}`,
    bookAuthor: book?.author || '',
    bookIsbn: book?.isbn || '',
    locationLabel:
      location && location.rack_number !== 'Unassigned'
        ? `${floor} · ${location.rack_number} · ${location.shelf_number}`
        : 'Unassigned',
  };
}

export function CopyLocationManagement() {
  const { showToast } = useToast();
  const [copies, setCopies] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [books, setBooks] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [formMode, setFormMode] = useState('add');
  const [form, setForm] = useState(EMPTY_FORM);
  const [selectedCopy, setSelectedCopy] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const loadCopies = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [copyRecords, bookRecords, locationRecords] = await Promise.all([
        apiRequest('/book-copies/'),
        apiRequest('/books/'),
        apiRequest('/library-locations/'),
      ]);
      const bookById = new Map(bookRecords.map((book) => [book.id, book]));
      const locationById = new Map(
        locationRecords.map((location) => [location.id, location]),
      );
      setBooks(bookRecords);
      setLocations(locationRecords);
      setCopies(copyRecords.map((copy) => toInventoryRow(copy, bookById, locationById)));
      return true;
    } catch (error) {
      setLoadError(error.message);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const filteredCopies = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase();
    if (!query) return copies;
    return copies.filter((copy) =>
      [copy.accession_number, copy.bookTitle, copy.bookAuthor, copy.bookIsbn]
        .filter(Boolean)
        .some((value) => String(value).toLocaleLowerCase().includes(query)),
    );
  }, [copies, searchTerm]);

  useEffect(() => {
    loadCopies();
  }, [loadCopies]);

  const openAddModal = () => {
    setSelectedCopy(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setFormMode('add');
    setModalOpen(true);
  };

  const openEditModal = (copy) => {
    setSelectedCopy(copy);
    setForm({
      book_id: String(copy.book_id),
      accession_number: copy.accession_number,
      library_location_id: copy.library_location_id
        ? String(copy.library_location_id)
        : '',
    });
    setErrors({});
    setFormMode('edit');
    setModalOpen(true);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (formMode === 'add' && !form.book_id) {
      nextErrors.book_id = 'Select a catalog book.';
    }
    if (!form.accession_number.trim()) {
      nextErrors.accession_number = 'Accession number is required.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const payload =
        formMode === 'add'
          ? {
              book_id: Number(form.book_id),
              accession_number: form.accession_number.trim(),
              library_location_id: form.library_location_id
                ? Number(form.library_location_id)
                : null,
            }
          : {
              accession_number: form.accession_number.trim(),
              library_location_id: form.library_location_id
                ? Number(form.library_location_id)
                : null,
            };
      const savedCopy = await apiRequest(
        formMode === 'add'
          ? '/book-copies/'
          : `/book-copies/${selectedCopy.id}`,
        {
          method: formMode === 'add' ? 'POST' : 'PUT',
          body: JSON.stringify(payload),
        },
      );
      setModalOpen(false);
      if (savedCopy) {
        const bookById = new Map(books.map((book) => [book.id, book]));
        const locationById = new Map(
          locations.map((location) => [location.id, location]),
        );
        const savedRow = toInventoryRow(savedCopy, bookById, locationById);
        setCopies((current) =>
          formMode === 'add'
            ? [...current, savedRow]
            : current.map((copy) =>
                copy.id === savedCopy.id ? savedRow : copy,
              ),
        );
      }
      const refreshed = await loadCopies();
      const savedLocation = savedCopy?.location;
      const locationDescription =
        savedLocation && savedLocation.rack_number !== 'Unassigned'
          ? `${savedLocation.floor_number === 0 ? 'Ground Floor' : `Floor ${savedLocation.floor_number}`} · ${savedLocation.rack_number} · ${savedLocation.shelf_number}`
          : 'Unassigned';
      showToast({
        title: formMode === 'add' ? 'Book copy added' : 'Copy location updated',
        description: refreshed
          ? `Saved ${savedCopy?.accession_number || form.accession_number} at ${locationDescription}.`
          : 'The copy was saved, but inventory refresh failed. Use Refresh to retry.',
        tone: refreshed ? 'success' : 'warning',
      });
    } catch (error) {
      showToast({
        title: 'Could not save copy',
        description: error.message,
        tone: 'warning',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedCopy) return;
    try {
      await apiRequest(`/book-copies/${selectedCopy.id}`, {
        method: 'DELETE',
      });
      setDeleteOpen(false);
      showToast({
        title: 'Book copy deleted',
        description: `${selectedCopy.accession_number} was removed.`,
        tone: 'success',
      });
      setSelectedCopy(null);
      await loadCopies();
    } catch (error) {
      setDeleteOpen(false);
      showToast({
        title: 'Could not delete copy',
        description: error.message,
        tone: 'warning',
      });
    }
  };

  const columns = [
    { key: 'id', label: 'Copy ID' },
    { key: 'accession_number', label: 'Accession Number' },
    { key: 'bookTitle', label: 'Book Title' },
    { key: 'locationLabel', label: 'Copy Location' },
    {
      key: 'status',
      label: 'Status',
      render: (copy) => (
        <Badge variant={copy.status === 'Available' ? 'teal' : 'amber'}>
          {copy.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (copy) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            icon={Pencil}
            aria-label={`Edit ${copy.accession_number}`}
            onClick={() => openEditModal(copy)}
          />
          <Button
            variant="ghost"
            size="sm"
            icon={Trash2}
            aria-label={`Delete ${copy.accession_number}`}
            onClick={() => {
              setSelectedCopy(copy);
              setDeleteOpen(true);
            }}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Book Copy Inventory"
          subtitle="Copy placements are simulated for project demonstration and are not verified real-world shelf inventory."
          icon={BookCopy}
          action={
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                icon={RefreshCw}
                disabled={loading}
                onClick={() => {
                  loadCopies().then((refreshed) => {
                    showToast({
                      title: refreshed ? 'Inventory refreshed' : 'Refresh failed',
                      description: refreshed
                        ? 'The latest copy locations were loaded from the backend.'
                        : 'The backend could not refresh inventory. Check the error and retry.',
                      tone: refreshed ? 'success' : 'warning',
                    });
                  });
                }}
              >
                Refresh
              </Button>
              <Button
                variant="cyan"
                size="sm"
                icon={Plus}
                disabled={books.length === 0}
                onClick={openAddModal}
              >
                Add Copy
              </Button>
            </div>
          }
        />
        {loadError && (
          <div className="mx-5 mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-100">
            <span>{loadError}</span>
            <Button variant="outline" size="sm" onClick={loadCopies}>
              Retry
            </Button>
          </div>
        )}
        <div className="px-5 pb-4">
          <FormField
            label="Search books and physical copies"
            htmlFor="copy-location-search"
            helper="Search by title, author, ISBN, or accession number."
          >
            <Input
              id="copy-location-search"
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Enter a title, author, ISBN, or accession number"
            />
          </FormField>
        </div>
        <CardContent className="p-0">
          <DataTable
            columns={columns}
            data={filteredCopies}
            emptyState={
              <EmptyState
                icon={BookCopy}
                title={
                  loading
                    ? 'Loading physical copies…'
                    : loadError
                      ? 'Copies unavailable'
                      : searchTerm
                        ? 'No copies match this search'
                        : 'No physical copies registered'
                }
                description={
                  loadError ||
                  (loading
                    ? 'Retrieving copy records from the library API.'
                    : searchTerm
                      ? 'Try another title, author, ISBN, or accession number.'
                      : 'Add book copies to make catalog titles available to borrow.')
                }
                action={
                  !loading && !loadError && books.length > 0 ? (
                    <Button variant="cyan" icon={Plus} onClick={openAddModal}>
                      Add Copy
                    </Button>
                  ) : null
                }
              />
            }
          />
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={formMode === 'add' ? 'Add Physical Copy' : 'Update Physical Copy'}
        subtitle="Assign a confirmed shelf to this physical copy or leave it Unassigned."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="copy-form"
              variant="cyan"
              disabled={saving}
            >
              {saving ? 'Saving…' : 'Save Copy'}
            </Button>
          </>
        }
      >
        <form id="copy-form" onSubmit={handleSave} className="space-y-4">
          {formMode === 'add' ? (
            <FormField
              label="Catalog Book"
              htmlFor="copy-book"
              error={errors.book_id}
              required
            >
              <Select
                id="copy-book"
                value={form.book_id}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, book_id: event.target.value }))
                }
                error={errors.book_id}
              >
                <option value="">Select a book…</option>
                {books.map((book) => (
                  <option key={book.id} value={book.id}>
                    {book.title}
                  </option>
                ))}
              </Select>
            </FormField>
          ) : (
            <p className="text-sm text-slate-300">
              {selectedCopy?.bookTitle} · Copy #{selectedCopy?.id}
            </p>
          )}
          <FormField
            label="Accession Number"
            htmlFor="copy-accession"
            error={errors.accession_number}
            required
          >
            <Input
              id="copy-accession"
              value={form.accession_number}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  accession_number: event.target.value,
                }))
              }
              placeholder="Unique accession / barcode"
              error={errors.accession_number}
            />
          </FormField>
          <FormField label="Physical Location" htmlFor="copy-location">
            <Select
              id="copy-location"
              value={form.library_location_id}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  library_location_id: event.target.value,
                }))
              }
            >
              <option value="">Unassigned</option>
              {locations
                .filter((location) => location.rack_number !== 'Unassigned')
                .map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.floor_number === 0
                      ? 'Ground Floor'
                      : `Floor ${location.floor_number}`}{' '}
                    · {location.rack_number} · {location.shelf_number}
                  </option>
                ))}
            </Select>
          </FormField>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Delete Physical Copy"
        description={`Delete copy ${selectedCopy?.accession_number || ''}? Copies with issue history cannot be deleted.`}
        confirmLabel="Delete Copy"
      />
    </div>
  );
}
