import React, { useCallback, useEffect, useState } from 'react';
import { SelectedBookContext } from './useSelectedBook';
import { apiRequest } from '../utils/api';
import { groupCatalogBooks } from '../utils/catalogGrouping';

const ACTIVE_REQUEST_STATUSES = new Set([
  'Pending',
  'Notified Borrower',
  'Accepted Return',
  'Awaiting Physical Return',
  'Available for Requester',
]);

/**
 * Shared catalog state connecting Book Search, Book Details, and navigation.
 */
export function SelectedBookProvider({ children }) {
  const [books, setBooks] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');
  const [selectedBook, setSelectedBook] = useState(null);
  const [requests, setRequests] = useState([]);
  const [borrowedBookIds, setBorrowedBookIds] = useState([]);

  const refreshBooks = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError('');
    try {
      const catalog = await apiRequest('/books/catalog');
      const enrichedBooks = catalog.map((book) => {
          const bookCopies = book.copies || [];
          const availableCopies = bookCopies.filter(
            (copy) => copy.status === 'Available',
          );
          const issuedCopies = bookCopies.filter(
            (copy) => copy.status === 'Issued',
          );
          const assignedAvailableCopy = availableCopies.find((copy) => {
            const copyLocation = copy.location;
            return Boolean(
              copyLocation &&
                copyLocation.rack_number !== 'Unassigned' &&
                copyLocation.shelf_number !== 'Unassigned',
            );
          });
          const preferredCopy =
            assignedAvailableCopy || availableCopies[0] || bookCopies[0] || null;
          const location = preferredCopy?.location || null;
          const assignedLocation = location &&
            location.rack_number !== 'Unassigned' &&
            location.shelf_number !== 'Unassigned';
          return {
            ...book,
            category: book.category_name || 'Uncategorized',
            availability:
              availableCopies.length > 0
                ? 'Available'
                : issuedCopies.length > 0
                  ? 'Issued'
                  : 'Unavailable',
            availableCopies: availableCopies.length,
            issuedCopies: issuedCopies.length,
            availableCopyId: availableCopies[0]?.id || null,
            availableCopy: availableCopies[0] || null,
            copyLocations: bookCopies.map((copy) => ({
              id: copy.id,
              book_id: copy.book_id,
              accession_number: copy.accession_number,
              status: copy.status,
              location: copy.location,
            })),
            accessionNumbers: bookCopies.map((copy) => copy.accession_number),
            floor: assignedLocation
              ? location.floor_number === 0
                ? 'Ground Floor'
                : location.floor_number === 1
                  ? 'First Floor'
                  : location.floor_number === 2
                    ? 'Second Floor'
                    : `Floor ${location.floor_number}`
              : 'Unassigned',
            rack: assignedLocation ? location.rack_number : 'Unassigned',
            shelf: assignedLocation ? location.shelf_number : 'Unassigned',
          };
        });
      setBooks(groupCatalogBooks(enrichedBooks));
    } catch (error) {
      setCatalogError(error.message);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const refreshCategories = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoriesError('');
    try {
      setCategories(await apiRequest('/categories/'));
    } catch (error) {
      setCategoriesError(error.message || 'Could not load library categories.');
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshBooks();
    refreshCategories();
  }, [refreshBooks, refreshCategories]);

  const selectBook = useCallback((book) => {
    setSelectedBook(book || null);
  }, []);

  const clearSelectedBook = useCallback(() => {
    setSelectedBook(null);
  }, []);

  const refreshRequests = useCallback(async () => {
    const [records, issues, copies] = await Promise.all([
      apiRequest('/book-requests/my'),
      apiRequest('/book-issues/my'),
      apiRequest('/book-copies/'),
    ]);
    setRequests(records);
    const issuedCopyIds = new Set(
      issues
        .filter((issue) => issue.status === 'Issued')
        .map((issue) => Number(issue.book_copy_id)),
    );
    setBorrowedBookIds(
      copies
        .filter((copy) => issuedCopyIds.has(Number(copy.id)))
        .map((copy) => Number(copy.book_id)),
    );
    return records;
  }, []);

  const hasActiveRequest = useCallback(
    (bookOrId) => {
      const bookIds = Array.isArray(bookOrId?.bookIds)
        ? bookOrId.bookIds.map(Number)
        : [Number(bookOrId?.id ?? bookOrId)];
      return requests.some(
        (request) =>
          bookIds.includes(Number(request.book_id)) &&
          ACTIVE_REQUEST_STATUSES.has(request.status),
      );
    },
    [requests],
  );

  const getActiveRequest = useCallback(
    (bookOrId) => {
      const bookIds = Array.isArray(bookOrId?.bookIds)
        ? bookOrId.bookIds.map(Number)
        : [Number(bookOrId?.id ?? bookOrId)];
      return requests.find(
        (request) =>
          bookIds.includes(Number(request.book_id)) &&
          ACTIVE_REQUEST_STATUSES.has(request.status),
      ) || null;
    },
    [requests],
  );

  const hasActiveLoan = useCallback(
    (bookOrId) => {
      const bookIds = Array.isArray(bookOrId?.bookIds)
        ? bookOrId.bookIds.map(Number)
        : [Number(bookOrId?.id ?? bookOrId)];
      return bookIds.some((bookId) => borrowedBookIds.includes(bookId));
    },
    [borrowedBookIds],
  );

  const raiseBookRequest = useCallback(
    async (book, note = '') => {
      if (!book) {
        throw new Error('Select a book before submitting a request.');
      }
      const request = await apiRequest('/book-requests/', {
        method: 'POST',
        body: JSON.stringify({
          book_id: Number(book.id),
          book_ids: (book.bookIds || [book.id]).map(Number),
          note: note.trim() || null,
        }),
      });
      setRequests((prev) => [request, ...prev]);
      return request;
    },
    [],
  );

  const cancelRequest = useCallback(async (requestId) => {
    await apiRequest(`/book-requests/${requestId}`, { method: 'DELETE' });
    setRequests((prev) =>
      prev.map((request) =>
        request.id === requestId
          ? { ...request, status: 'Cancelled' }
          : request,
      ),
    );
  }, []);

  const borrowBook = useCallback(
    async (book, requestedCopyId = book?.availableCopyId) => {
      const selectedCopy = book?.copyLocations?.find(
        (copy) => Number(copy.id) === Number(requestedCopyId),
      );
      if (!requestedCopyId || !selectedCopy) {
        throw new Error('There is no available copy to borrow.');
      }
      if (selectedCopy.status !== 'Available') {
        throw new Error('That physical copy is no longer available. Refresh the catalog and choose another copy.');
      }
      const issue = await apiRequest('/book-issues/', {
        method: 'POST',
        body: JSON.stringify({ book_copy_id: Number(requestedCopyId) }),
      });
      await Promise.all([refreshBooks(), refreshRequests()]);
      return issue;
    },
    [refreshBooks, refreshRequests],
  );

  const borrowRequestedCopy = useCallback(
    async (request) => {
      if (
        request?.status !== 'Available for Requester' ||
        !request.assigned_copy_id
      ) {
        throw new Error('This request does not have a copy ready to borrow.');
      }
      const issue = await apiRequest('/book-issues/', {
        method: 'POST',
        body: JSON.stringify({
          book_copy_id: Number(request.assigned_copy_id),
        }),
      });
      await Promise.all([refreshBooks(), refreshRequests()]);
      return issue;
    },
    [refreshBooks, refreshRequests],
  );

  return (
    <SelectedBookContext.Provider
      value={{
        books,
        catalogLoading,
        catalogError,
        refreshBooks,
        categories,
        categoriesLoading,
        categoriesError,
        refreshCategories,
        borrowBook,
        selectedBook,
        selectBook,
        clearSelectedBook,
        requests,
        refreshRequests,
        raiseBookRequest,
        cancelRequest,
        hasPendingRequest: hasActiveRequest,
        hasActiveRequest,
        getActiveRequest,
        hasActiveLoan,
        borrowRequestedCopy,
      }}
    >
      {children}
    </SelectedBookContext.Provider>
  );
}
