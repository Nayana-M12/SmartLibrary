import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Filter,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  Send,
} from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { SearchBar } from '../components/ui/SearchBar';
import { FormField, Select, Textarea } from '../components/ui/FormField';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/useToast';
import { useSelectedBook } from '../navigation/useSelectedBook';
import { createSelectedCopyBook } from '../utils/bookCopyNavigation';
import { normalizeFloorId } from '../components/floor-map/navigationGraph';
import { getDueStatus } from '../utils/dueDateUtils';
import { catalogBookMatchesQuery } from '../utils/catalogGrouping';

const AVAILABILITY_OPTIONS = [
  { value: '', label: 'All Availability States' },
  { value: 'available', label: 'Available' },
  { value: 'issued', label: 'Issued' },
  { value: 'unavailable', label: 'Unavailable' },
];

const FLOOR_OPTIONS = [
  { value: '', label: 'All Floors' },
  { value: 'ground', label: 'Ground Floor' },
  { value: 'first', label: 'First Floor' },
  { value: 'second', label: 'Second Floor' },
];

export function BookSearch() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const {
    books,
    catalogLoading,
    catalogError,
    categories,
    categoriesLoading,
    categoriesError,
    refreshBooks,
    refreshRequests,
    borrowBook,
    selectBook,
    raiseBookRequest,
    hasPendingRequest,
    getActiveRequest,
    hasActiveLoan,
  } = useSelectedBook();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [availability, setAvailability] = useState('');
  const [category, setCategory] = useState('');
  const [floor, setFloor] = useState('');
  const [hasSearched, setHasSearched] = useState(
    Boolean(searchParams.get('q')),
  );

  const [requestTargetBook, setRequestTargetBook] = useState(null);
  const [requestNote, setRequestNote] = useState('');
  const [borrowingCopyId, setBorrowingCopyId] = useState(null);
  const [submittingRequest, setSubmittingRequest] = useState(false);

  useEffect(() => {
    refreshRequests().catch((error) => {
      showToast({
        title: 'Could not load your requests',
        description: error.message,
        tone: 'warning',
      });
    });
  }, [refreshRequests, showToast]);
  const categoryOptions = categories.map((item) => item.name).filter(Boolean).map((name) => ({
    value: name.toLowerCase().replace(/\s+/g, '-'),
    label: name,
  }));

  const filteredBooks = useMemo(() => {
    if (!books || books.length === 0) return [];

    return books.filter((book) => {
      const matchesQuery = catalogBookMatchesQuery(book, query);

      let matchesAvailability = true;
      if (availability === 'available') {
        matchesAvailability = book.availableCopies > 0;
      } else if (availability === 'issued') {
        matchesAvailability = book.issuedCopies > 0;
      } else if (availability === 'unavailable') {
        matchesAvailability = book.totalCopies > 0 && book.availableCopies === 0;
      }

      const matchesCategory =
        !category ||
        (book.categoryValues || []).some(
          (value) => value.toLowerCase().replace(/\s+/g, '-') === category,
        );

      const matchesFloor =
        !floor ||
        (book.locationSummaries || []).some(
          (location) => normalizeFloorId(location.floor) === floor,
        );

      return (
        matchesQuery &&
        matchesAvailability &&
        matchesCategory &&
        matchesFloor
      );
    });
  }, [books, query, availability, category, floor]);

  const handleSearch = (submittedQuery) => {
    const q = typeof submittedQuery === 'string' ? submittedQuery : query;
    setHasSearched(true);
    if (q.trim()) {
      setSearchParams({ q: q.trim() });
    } else {
      setSearchParams({});
    }
  };

  const handleClear = () => {
    setQuery('');
    setAvailability('');
    setCategory('');
    setFloor('');
    setHasSearched(false);
    setSearchParams({});
  };

  const handleOpenDetails = (book) => {
    selectBook(book);
    navigate(`/student/books/${encodeURIComponent(book.id || 'selected')}`, {
      state: { book },
    });
  };

  const handleFindThisBook = (e, book) => {
    e.stopPropagation();
    const assignedAvailableCopy = book.availableCopy?.location &&
      book.availableCopy.location.rack_number !== 'Unassigned'
      ? book.availableCopy
      : null;
    const copy =
      assignedAvailableCopy ||
      book.copyLocations?.find(
        (item) =>
          item.location && item.location.rack_number !== 'Unassigned',
      ) || book.availableCopy;
    if (copy?.location && copy.location.rack_number !== 'Unassigned') {
      handleFindThisCopy(e, book, copy);
      return;
    }
    selectBook(book);
    navigate('/student/navigation', { state: { book } });
  };

  const handleFindThisCopy = (event, book, copy) => {
    event.stopPropagation();
    const selectedCopyBook = createSelectedCopyBook(book, copy);
    if (!selectedCopyBook) {
      showToast({
        title: 'This copy has no routable location',
        description: 'A floor, rack, and shelf must be assigned before navigation can be shown.',
        tone: 'warning',
      });
      return;
    }
    selectBook(selectedCopyBook);
    navigate('/student/navigation', { state: { book: selectedCopyBook } });
  };

  const handleOpenRequestModal = (e, book) => {
    e.stopPropagation();
    setRequestTargetBook(book);
    setRequestNote('');
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    if (!requestTargetBook) return;
    setSubmittingRequest(true);
    try {
      const request = await raiseBookRequest(requestTargetBook, requestNote);
      showToast({
        title: 'Request submitted',
        description: `Your request for "${request.book_title}" was saved to the library.`,
        tone: 'success',
      });
      setRequestTargetBook(null);
      setRequestNote('');
    } catch (error) {
      showToast({
        title: 'Could not submit request',
        description: error.message,
        tone: 'warning',
      });
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleBorrow = async (e, book, copy = book.availableCopy) => {
    e.stopPropagation();
    if (!copy?.id || copy.status !== 'Available') {
      showToast({
        title: 'Copy unavailable',
        description: 'Refresh the catalog and choose an available physical copy.',
        tone: 'warning',
      });
      return;
    }
    setBorrowingCopyId(copy.id);
    try {
      const issue = await borrowBook(book, copy.id);
      showToast({
        title: 'Book issued',
        description: `Copy ${copy.accession_number} of "${book.title}" is due ${issue.due_date}.`,
        tone: 'success',
      });
    } catch (error) {
      showToast({
        title: 'Could not borrow book',
        description: error.message,
        tone: 'warning',
      });
    } finally {
      setBorrowingCopyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {catalogError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-100">
          <span>Catalog refresh failed: {catalogError}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={catalogLoading}
            onClick={refreshBooks}
          >
            Retry
          </Button>
        </div>
      )}
      {categoriesError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-100">
          <span>Categories could not be loaded: {categoriesError}</span>
        </div>
      )}
      {/* Search & Filters */}
      <Card>
        <CardHeader
          title="Search Library Catalog"
          subtitle="Search the live catalog by title, author, ISBN, subject, category, availability, and floor. Shelf placements are simulated for demonstration."
          icon={Search}
        />
        <CardContent className="space-y-4">
          <SearchBar
            value={query}
            onChange={setQuery}
            onSearch={handleSearch}
            onClear={handleClear}
            placeholder="Search by title, author, ISBN, subject, or category..."
          />

          <div className="grid grid-cols-1 gap-4 border-t border-white/10 pt-4 sm:grid-cols-3">
            <FormField label="Availability" htmlFor="filter-availability">
              <Select
                id="filter-availability"
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
              >
                {AVAILABILITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Category" htmlFor="filter-category">
              <Select
                id="filter-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="" disabled={categoriesLoading}>
                  {categoriesLoading ? 'Loading categories…' : 'All Categories'}
                </option>
                {categoryOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Floor" htmlFor="filter-floor">
              <Select
                id="filter-floor"
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
              >
                {FLOOR_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-400">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5">
                <Filter className="h-3.5 w-3.5 text-cyan-400" />
                Active filters:{' '}
                {[
                  query && `Query: "${query}"`,
                  availability && `Availability: ${availability}`,
                  category && `Category: ${category}`,
                  floor && `Floor: ${floor}`,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'None'}
              </span>
            </div>
            <Link
              to="/student/requests"
              className="font-medium text-cyan-300 hover:text-cyan-200"
            >
              View My Requests →
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Search Results */}
      <Card>
        <CardHeader
          title="Search Results"
          subtitle={
            filteredBooks.length > 0
              ? `${filteredBooks.length} matching book(s) — click "Find This Book" for navigation or "Raise Request" on issued books`
              : catalogLoading
                ? 'Loading the live catalog…'
                : catalogError
                  ? 'The catalog could not be loaded'
                  : 'No matching books found for current filters'
          }
          icon={BookOpen}
          action={
            <Button
              variant="outline"
              size="sm"
              icon={RefreshCw}
              onClick={refreshBooks}
              disabled={catalogLoading}
            >
              {catalogLoading ? 'Refreshing…' : 'Refresh'}
            </Button>
          }
        />
        <CardContent className={filteredBooks.length === 0 ? 'p-0' : 'p-5'}>
          {filteredBooks.length === 0 ? (
            <EmptyState
              icon={Search}
              title={
                catalogLoading
                  ? 'Loading catalog…'
                  : catalogError
                    ? 'Catalog unavailable'
                    : hasSearched || query || availability || category || floor
                  ? 'No matching books found'
                  : 'No books available in catalog'
              }
              description={
                catalogError || (catalogLoading
                  ? 'Loading books and physical copy locations from the library API.'
                  : 'Try adjusting your search or filters. The catalog is loaded from the library API.')
              }
              action={
                <>
                  {catalogError && (
                    <Button variant="outline" onClick={refreshBooks}>
                      Retry Catalog
                    </Button>
                  )}
                  <Button variant="cyan" onClick={handleClear}>
                    Reset Search &amp; Filters
                  </Button>
                  <Link to="/student/navigation">
                    <Button variant="outline" icon={Compass}>
                      Open Indoor Map
                    </Button>
                  </Link>
                </>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredBooks.map((book) => {
                const statusText = String(
                  book.availability || book.status || 'Unknown',
                );
                const isIssued = book.availableCopies === 0 && book.issuedCopies > 0;
                const isUnavailable = book.availableCopies === 0;
                const dueStatus = null;
                const alreadyRequested = hasPendingRequest(book);
                const activeRequest = getActiveRequest(book);
                const alreadyBorrowed = hasActiveLoan(book);

                return (
                  <div
                    key={book.identityKey || book.id || book.isbn || book.title}
                    onClick={() => handleOpenDetails(book)}
                    className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-slate-950/60 p-5 transition-all cursor-pointer hover:border-cyan-400/35 hover:bg-slate-900/80"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h4 className="text-base font-semibold text-white group-hover:text-cyan-200">
                            {book.title}
                          </h4>
                          <p className="mt-1 text-xs text-slate-400">
                            {book.edition ? `Edition ${book.edition}` : 'Edition not listed'}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            {book.category || 'Uncategorized'}
                            {book.subject ? ` · ${book.subject}` : ''}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            {book.category || 'Uncategorized'}
                            {book.subject ? ` · ${book.subject}` : ''}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {book.author || 'Author unavailable'}
                            {book.isbn ? ` · ISBN ${book.isbn}` : ''}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <Badge variant={isUnavailable ? 'amber' : 'cyan'}>
                            {statusText}
                          </Badge>
                        </div>
                      </div>

                      {book.isbns.length > 1 && (
                        <p className="mt-2 text-xs text-slate-400">
                          ISBN variants: {book.isbns.join(', ')}
                        </p>
                      )}
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        {[
                          ['Total copies', book.totalCopies],
                          ['Available', book.availableCopies],
                          ['Issued', book.issuedCopies],
                        ].map(([label, count]) => (
                          <div key={label} className="rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2">
                            <p className="text-[10px] uppercase tracking-wide text-slate-500">{label}</p>
                            <p className="mt-0.5 text-sm font-semibold text-white">{count}</p>
                          </div>
                        ))}
                      </div>
                      <div className="mt-4 space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Copies by shelf</p>
                        {book.locationSummaries.map((location) => (
                          <p key={location.key} className="flex justify-between gap-3 rounded-lg bg-white/[0.035] px-3 py-2 text-xs">
                            <span className="text-slate-300">{location.label}</span>
                            <span className="shrink-0 text-slate-400">{location.count} {location.count === 1 ? 'copy' : 'copies'}</span>
                          </p>
                        ))}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                        <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1">
                          <MapPin className="h-3 w-3 text-cyan-400" />
                          {book.floor || 'Floor —'} ·{' '}
                          {book.rack ? `Rack ${book.rack}` : 'Rack —'} ·{' '}
                          {book.shelf ? `Shelf ${book.shelf}` : 'Shelf —'}
                        </span>
                      </div>
                      {book.copyLocations?.length > 0 && (
                        <details className="mt-4 border-t border-white/10 pt-3" onClick={(event) => event.stopPropagation()}>
                          <summary className="cursor-pointer list-none text-xs font-medium text-cyan-300 hover:text-cyan-200">
                            View individual copies ({book.totalCopies})
                          </summary>
                          <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
                          {book.copyLocations.map((copy) => {
                            const location = copy.location;
                            const copyPlace =
                              !location || location.rack_number === 'Unassigned'
                                ? 'Unassigned'
                                : `${location.floor_number === 0 ? 'Ground Floor' : `Floor ${location.floor_number}`} · ${location.rack_number} · ${location.shelf_number}`;
                            return (
                              <div
                                key={copy.id}
                                className="flex flex-wrap items-center justify-between gap-2"
                              >
                                <p>
                                  Copy {copy.accession_number}: {copyPlace}
                                </p>
                                <Badge variant={copy.status === 'Available' ? 'teal' : 'amber'}>
                                  {copy.status}
                                </Badge>
                                {location && location.rack_number !== 'Unassigned' && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    icon={Navigation}
                                    aria-label={`Navigate to copy ${copy.accession_number}`}
                                    onClick={(event) =>
                                      handleFindThisCopy(event, book, copy)
                                    }
                                  >
                                    Find this copy
                                  </Button>
                                )}
                                {copy.status === 'Available' && (
                                  <Button
                                    variant="teal"
                                    size="sm"
                                    disabled={borrowingCopyId === copy.id}
                                    onClick={(event) => handleBorrow(event, book, copy)}
                                  >
                                    {borrowingCopyId === copy.id ? 'Issuing…' : 'Borrow this copy'}
                                  </Button>
                                )}
                              </div>
                            );
                          })}
                          </div>
                        </details>
                      )}
                      {book.subject && (
                        <p className="mt-2 line-clamp-2 text-xs text-slate-400">
                          Subject: {book.subject}
                        </p>
                      )}

                      {isIssued && dueStatus && (
                        <div className="mt-3 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-xs">
                          <span className="text-slate-400">
                            Issued Due Date:{' '}
                          </span>
                          <span className="font-semibold text-white">
                            {dueStatus.formattedDate}
                          </span>
                          <span
                            className={`ml-2 font-medium ${
                              dueStatus.isDueSoon
                                ? 'text-amber-300'
                                : 'text-slate-400'
                            }`}
                          >
                            ({dueStatus.label})
                          </span>
                          {dueStatus.isDueSoon && (
                            <p className="mt-1 text-[11px] text-amber-200/90">
                              Due date is near — you can raise an advance request
                              for when this copy is returned.
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenDetails(book);
                        }}
                      >
                        Details
                      </Button>

                      {book.availableCopy && (
                        <Button
                          variant="teal"
                          size="sm"
                          disabled={borrowingCopyId === book.availableCopy.id}
                          onClick={(e) => handleBorrow(e, book, book.availableCopy)}
                        >
                          {borrowingCopyId === book.availableCopy.id
                            ? 'Issuing…'
                            : `Borrow ${book.availableCopy.accession_number}`}
                        </Button>
                      )}

                      {isIssued &&
                        (alreadyBorrowed ? (
                          <Badge variant="neutral">Already borrowed</Badge>
                        ) : alreadyRequested ? (
                          <Badge variant="teal">
                            <CheckCircle2 className="h-3 w-3" />
                            {activeRequest?.status || 'Requested'}
                          </Badge>
                        ) : (
                          <Button
                            variant="violet"
                            size="sm"
                            icon={Send}
                            onClick={(e) => handleOpenRequestModal(e, book)}
                          >
                            Request This Book
                          </Button>
                        ))}

                      <Button
                        variant="cyan"
                        size="sm"
                        icon={Navigation}
                        onClick={(e) => handleFindThisBook(e, book)}
                      >
                        Find This Book
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Raise Book Request Modal */}
      <Modal
        open={Boolean(requestTargetBook)}
        onClose={() => setRequestTargetBook(null)}
        title="Raise Book Request"
        subtitle="Submit an advance reservation or pickup request for this book"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setRequestTargetBook(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="search-request-form"
              variant="cyan"
              icon={Send}
              disabled={submittingRequest}
            >
              {submittingRequest ? 'Submitting…' : 'Submit Request'}
            </Button>
          </>
        }
      >
        {requestTargetBook && (
          <form
            id="search-request-form"
            onSubmit={handleSubmitRequest}
            className="space-y-4"
          >
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5 text-xs space-y-1.5">
              <p className="text-sm font-semibold text-white">
                {requestTargetBook.title}
              </p>
              <p className="text-slate-400">
                {requestTargetBook.author} · ISBN {requestTargetBook.isbn}
              </p>
              {requestTargetBook.dueDate && (
                <p className="text-amber-300">
                  Current Loan Due:{' '}
                  {getDueStatus(requestTargetBook.dueDate)?.formattedDate} (
                  {getDueStatus(requestTargetBook.dueDate)?.label})
                </p>
              )}
            </div>

            <FormField
              label="Optional Pickup / Priority Note"
              htmlFor="search-request-note"
              helper="Your request will be saved to your library account for staff review."
            >
              <Textarea
                id="search-request-note"
                value={requestNote}
                onChange={(e) => setRequestNote(e.target.value)}
                placeholder="e.g. Please notify me as soon as this copy is returned..."
              />
            </FormField>
          </form>
        )}
      </Modal>
    </div>
  );
}
