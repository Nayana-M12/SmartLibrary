import React, { useCallback, useEffect, useState } from 'react';
import { SelectedBookContext } from './useSelectedBook';
import { apiRequest } from '../utils/api';

/**
 * Shared catalog state connecting Book Search, Book Details, and navigation.
 */
export function SelectedBookProvider({ children }) {
  const [books, setBooks] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [selectedBook, setSelectedBook] = useState(null);
  const [requests, setRequests] = useState([]);

  const refreshBooks = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError('');
    try {
      const [catalog, copies, categories, locations] = await Promise.all([
        apiRequest('/books/'),
        apiRequest('/book-copies/'),
        apiRequest('/categories/'),
        apiRequest('/library-locations/'),
      ]);
      const categoryNames = new Map(
        categories.map((category) => [category.id, category.name]),
      );
      const locationRecords = new Map(
        locations.map((location) => [location.id, location]),
      );
      const copiesByBook = new Map();
      copies.forEach((copy) => {
        const group = copiesByBook.get(copy.book_id) || [];
        group.push(copy);
        copiesByBook.set(copy.book_id, group);
      });

      setBooks(
        catalog.map((book) => {
          const bookCopies = copiesByBook.get(book.id) || [];
          const location = locationRecords.get(book.library_location_id);
          const availableCopies = bookCopies.filter(
            (copy) => copy.status === 'Available',
          );
          const issuedCopies = bookCopies.filter(
            (copy) => copy.status === 'Issued',
          );
          return {
            ...book,
            category: categoryNames.get(book.category_id) || 'Uncategorized',
            availability:
              availableCopies.length > 0
                ? 'Available'
                : issuedCopies.length > 0
                  ? 'Issued'
                  : 'Unavailable',
            availableCopies: availableCopies.length,
            issuedCopies: issuedCopies.length,
            availableCopyId: availableCopies[0]?.id || null,
            accessionNumbers: bookCopies.map((copy) => copy.accession_number),
            floor: location && location.location_id !== 'DATASET-UNASSIGNED'
              ? location.floor_number === 0
                ? 'Ground Floor'
                : location.floor_number === 1
                  ? 'First Floor'
                  : location.floor_number === 2
                    ? 'Second Floor'
                    : `Floor ${location.floor_number}`
              : '',
            rack: location?.rack_number || '',
            shelf: location?.shelf_number || '',
          };
        }),
      );
    } catch (error) {
      setCatalogError(error.message);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshBooks();
  }, [refreshBooks]);

  const selectBook = useCallback((book) => {
    setSelectedBook(book || null);
  }, []);

  const clearSelectedBook = useCallback(() => {
    setSelectedBook(null);
  }, []);

  const refreshRequests = useCallback(async () => {
    const records = await apiRequest('/book-requests/my');
    setRequests(records);
    return records;
  }, []);

  const hasPendingRequest = useCallback(
    (bookId) =>
      Boolean(
        bookId &&
          requests.some(
            (req) =>
              Number(req.book_id) === Number(bookId) &&
              req.status === 'Pending',
          ),
      ),
    [requests],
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
    async (book) => {
      if (!book?.availableCopyId) {
        throw new Error('There is no available copy to borrow.');
      }
      await apiRequest('/book-issues/', {
        method: 'POST',
        body: JSON.stringify({ book_copy_id: book.availableCopyId }),
      });
      await refreshBooks();
    },
    [refreshBooks],
  );

  return (
    <SelectedBookContext.Provider
      value={{
        books,
        catalogLoading,
        catalogError,
        refreshBooks,
        borrowBook,
        selectedBook,
        selectBook,
        clearSelectedBook,
        requests,
        refreshRequests,
        raiseBookRequest,
        cancelRequest,
        hasPendingRequest,
      }}
    >
      {children}
    </SelectedBookContext.Provider>
  );
}
