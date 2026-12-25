import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Pencil, Plus, RefreshCw, Tags, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { SearchBar } from '../components/ui/SearchBar';
import { DataTable } from '../components/ui/Table';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { FormField, Input, Select } from '../components/ui/FormField';
import { useToast } from '../components/ui/useToast';
import { apiRequest } from '../utils/api';

const EMPTY_BOOK = {
  title: '',
  author: '',
  isbn: '',
  edition: '',
  category_id: '',
  library_location_id: '',
};

export function BookManagement() {
  const { showToast } = useToast();
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState('add');
  const [selectedBook, setSelectedBook] = useState(null);
  const [bookForm, setBookForm] = useState(EMPTY_BOOK);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [catalog, copies, categoryRecords, locationRecords] =
        await Promise.all([
          apiRequest('/books/'),
          apiRequest('/book-copies/'),
          apiRequest('/categories/'),
          apiRequest('/library-locations/'),
        ]);
      const categoryById = new Map(
        categoryRecords.map((category) => [category.id, category.name]),
      );
      const locationById = new Map(
        locationRecords.map((location) => [location.id, location]),
      );
      const copyCounts = new Map();
      copies.forEach((copy) => {
        const counts = copyCounts.get(copy.book_id) || {
          total: 0,
          available: 0,
        };
        counts.total += 1;
        if (copy.status === 'Available') counts.available += 1;
        copyCounts.set(copy.book_id, counts);
      });

      setBooks(
        catalog.map((book) => {
          const counts = copyCounts.get(book.id) || { total: 0, available: 0 };
          const location = locationById.get(book.library_location_id);
          return {
            ...book,
            category: categoryById.get(book.category_id) || 'Uncategorized',
            location: location
              ? `Floor ${location.floor_number} · ${location.rack_number} · ${location.shelf_number}`
              : '—',
            copies: counts.total,
            availableCopies: counts.available,
          };
        }),
      );
      setCategories(categoryRecords);
      setLocations(locationRecords);
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const filteredBooks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return books.filter((book) => {
      const matchesQuery =
        !query ||
        [book.title, book.author, book.isbn, book.subject, book.category]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query));
      const matchesCategory =
        !categoryFilter || String(book.category_id) === categoryFilter;
      const matchesAvailability =
        !availabilityFilter ||
        (availabilityFilter === 'available'
          ? book.availableCopies > 0
          : book.availableCopies === 0);
      return matchesQuery && matchesCategory && matchesAvailability;
    });
  }, [books, searchQuery, categoryFilter, availabilityFilter]);

  const openAddForm = () => {
    setSelectedBook(null);
    setBookForm(EMPTY_BOOK);
    setErrors({});
    setFormMode('add');
    setFormOpen(true);
  };

  const openEditForm = (book) => {
    setSelectedBook(book);
    setBookForm({
      title: book.title,
      author: book.author,
      isbn: book.isbn || '',
      edition: book.edition || '',
      category_id: String(book.category_id),
      library_location_id: String(book.library_location_id),
    });
    setErrors({});
    setFormMode('edit');
    setFormOpen(true);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!bookForm.title.trim()) nextErrors.title = 'Book title is required.';
    if (!bookForm.author.trim()) nextErrors.author = 'Author is required.';
    if (!bookForm.category_id) nextErrors.category_id = 'Select a category.';
    if (!bookForm.library_location_id) {
      nextErrors.library_location_id = 'Select a library location.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const payload = {
        title: bookForm.title.trim(),
        author: bookForm.author.trim(),
        isbn: bookForm.isbn.trim() || null,
        edition: bookForm.edition.trim() || null,
        category_id: Number(bookForm.category_id),
        library_location_id: Number(bookForm.library_location_id),
      };
      await apiRequest(
        formMode === 'add' ? '/books/' : `/books/${selectedBook.id}`,
        {
          method: formMode === 'add' ? 'POST' : 'PUT',
          body: JSON.stringify(payload),
        },
      );
      setFormOpen(false);
      showToast({
        title: formMode === 'add' ? 'Book added' : 'Book updated',
        description: `"${payload.title}" has been saved to the catalog.`,
        tone: 'success',
      });
      await loadCatalog();
    } catch (error) {
      showToast({
        title: 'Could not save book',
        description: error.message,
        tone: 'warning',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedBook) return;
    try {
      await apiRequest(`/books/${selectedBook.id}`, { method: 'DELETE' });
      setDeleteOpen(false);
      showToast({
        title: 'Book deleted',
        description: `"${selectedBook.title}" was removed from the catalog.`,
        tone: 'success',
      });
      setSelectedBook(null);
      await loadCatalog();
    } catch (error) {
      setDeleteOpen(false);
      showToast({
        title: 'Could not delete book',
        description: error.message,
        tone: 'warning',
      });
    }
  };

  const handleCreateCategory = async (event) => {
    event.preventDefault();
    if (!categoryName.trim()) return;
    setSavingCategory(true);
    try {
      await apiRequest('/categories/', {
        method: 'POST',
        body: JSON.stringify({ name: categoryName.trim() }),
      });
      setCategoryModalOpen(false);
      setCategoryName('');
      showToast({
        title: 'Category added',
        description: 'The new category is available in the book editor.',
        tone: 'success',
      });
      await loadCatalog();
    } catch (error) {
      showToast({
        title: 'Could not add category',
        description: error.message,
        tone: 'warning',
      });
    } finally {
      setSavingCategory(false);
    }
  };

  const columns = [
    { key: 'title', label: 'Title' },
    { key: 'author', label: 'Author' },
    { key: 'isbn', label: 'ISBN' },
    { key: 'category', label: 'Category' },
    {
      key: 'copies',
      label: 'Copies',
      render: (book) => `${book.availableCopies} / ${book.copies} available`,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (book) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            icon={Pencil}
            aria-label={`Edit ${book.title}`}
            onClick={() => openEditForm(book)}
          />
          <Button
            variant="ghost"
            size="sm"
            icon={Trash2}
            aria-label={`Delete ${book.title}`}
            onClick={() => {
              setSelectedBook(book);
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
          title="Book Catalog Management"
          subtitle="Manage live catalog records, categories, and shelf locations"
          icon={BookOpen}
          action={
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                icon={RefreshCw}
                disabled={loading}
                onClick={loadCatalog}
              >
                Refresh
              </Button>
              <Button
                variant="outline"
                size="sm"
                icon={Tags}
                onClick={() => setCategoryModalOpen(true)}
              >
                Add Category
              </Button>
              <Button variant="cyan" size="sm" icon={Plus} onClick={openAddForm}>
                Add Book
              </Button>
            </div>
          }
        />
        <CardContent className="space-y-4">
          {loadError && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-100">
              <span>{loadError}</span>
              <Button variant="outline" size="sm" onClick={loadCatalog}>
                Retry
              </Button>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <SearchBar
                value={searchQuery}
                onChange={setSearchQuery}
                onSearch={setSearchQuery}
                onClear={() => {
                  setSearchQuery('');
                  setCategoryFilter('');
                  setAvailabilityFilter('');
                }}
                placeholder="Search title, author, ISBN, subject, or category..."
              />
            </div>
            <div className="lg:col-span-3">
              <Select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
              >
                <option value="">All Categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="lg:col-span-3">
              <Select
                aria-label="Filter by availability"
                value={availabilityFilter}
                onChange={(event) => setAvailabilityFilter(event.target.value)}
              >
                <option value="">All Availability</option>
                <option value="available">Available</option>
                <option value="unavailable">Out of Stock</option>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <DataTable
            columns={columns}
            data={filteredBooks}
            emptyState={
              <EmptyState
                icon={BookOpen}
                title={
                  loading
                    ? 'Loading catalog…'
                    : loadError
                      ? 'Catalog unavailable'
                      : 'No books in catalog'
                }
                description={
                  loadError ||
                  (loading
                    ? 'Retrieving books from the library API.'
                    : 'Add a book to begin building the catalog.')
                }
                action={
                  !loading && !loadError ? (
                    <Button variant="cyan" icon={Plus} onClick={openAddForm}>
                      Add Book
                    </Button>
                  ) : null
                }
              />
            }
          />
        </CardContent>
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={formMode === 'add' ? 'Add New Book' : 'Edit Book'}
        subtitle="Changes are saved to the live catalog."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="book-form"
              variant="cyan"
              disabled={saving}
            >
              {saving ? 'Saving…' : 'Save Book'}
            </Button>
          </>
        }
      >
        <form id="book-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Title" htmlFor="book-title" error={errors.title} required>
              <Input
                id="book-title"
                value={bookForm.title}
                onChange={(event) =>
                  setBookForm((prev) => ({ ...prev, title: event.target.value }))
                }
                error={errors.title}
              />
            </FormField>
            <FormField
              label="Author"
              htmlFor="book-author"
              error={errors.author}
              required
            >
              <Input
                id="book-author"
                value={bookForm.author}
                onChange={(event) =>
                  setBookForm((prev) => ({ ...prev, author: event.target.value }))
                }
                error={errors.author}
              />
            </FormField>
            <FormField label="ISBN" htmlFor="book-isbn">
              <Input
                id="book-isbn"
                value={bookForm.isbn}
                onChange={(event) =>
                  setBookForm((prev) => ({ ...prev, isbn: event.target.value }))
                }
              />
            </FormField>
            <FormField label="Edition" htmlFor="book-edition">
              <Input
                id="book-edition"
                value={bookForm.edition}
                onChange={(event) =>
                  setBookForm((prev) => ({ ...prev, edition: event.target.value }))
                }
              />
            </FormField>
            <FormField
              label="Category"
              htmlFor="book-category"
              error={errors.category_id}
              required
            >
              <Select
                id="book-category"
                value={bookForm.category_id}
                onChange={(event) =>
                  setBookForm((prev) => ({
                    ...prev,
                    category_id: event.target.value,
                  }))
                }
                error={errors.category_id}
              >
                <option value="">Select category…</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField
              label="Library Location"
              htmlFor="book-location"
              error={errors.library_location_id}
              required
            >
              <Select
                id="book-location"
                value={bookForm.library_location_id}
                onChange={(event) =>
                  setBookForm((prev) => ({
                    ...prev,
                    library_location_id: event.target.value,
                  }))
                }
                error={errors.library_location_id}
              >
                <option value="">Select location…</option>
                {locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.location_id} · Floor {location.floor_number} ·{' '}
                    {location.rack_number} · {location.shelf_number}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          {(categories.length === 0 || locations.length === 0) && (
            <p className="text-xs text-amber-200">
              Add at least one category and library location before saving a book.
            </p>
          )}
        </form>
      </Modal>

      <Modal
        open={categoryModalOpen}
        onClose={() => setCategoryModalOpen(false)}
        title="Add Book Category"
        subtitle="Create a catalog category in the library database."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setCategoryModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="category-form"
              variant="cyan"
              disabled={savingCategory}
            >
              {savingCategory ? 'Saving…' : 'Save Category'}
            </Button>
          </>
        }
      >
        <form id="category-form" onSubmit={handleCreateCategory}>
          <FormField label="Category Name" htmlFor="category-name" required>
            <Input
              id="category-name"
              value={categoryName}
              onChange={(event) => setCategoryName(event.target.value)}
              placeholder="e.g. Computer Science"
            />
          </FormField>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Delete Book"
        description={`Delete "${selectedBook?.title || 'this book'}"? The API will prevent deletion when copies or issue history are linked.`}
        confirmLabel="Delete Book"
      />
    </div>
  );
}
