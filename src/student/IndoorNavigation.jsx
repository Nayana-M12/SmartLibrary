import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Library3DMap } from '../components/floor-map/Library3DMap';
import { computeGraphNavigation } from '../components/floor-map/navigationGraph';
import { useSelectedBook } from '../navigation/useSelectedBook';
import { useToast } from '../components/ui/useToast';

export function IndoorNavigation() {
  const location = useLocation();
  const { showToast } = useToast();
  const {
    selectedBook,
    selectBook,
    refreshRequests,
    raiseBookRequest,
    hasPendingRequest,
  } = useSelectedBook();
  const [demoBook, setDemoBook] = useState(null);

  useEffect(() => {
    refreshRequests().catch((error) => {
      showToast({
        title: 'Could not load your requests',
        description: error.message,
        tone: 'warning',
      });
    });
  }, [refreshRequests, showToast]);

  const activeBook = demoBook || location.state?.book || selectedBook || null;
  const availabilityText = String(
    activeBook?.availability || activeBook?.status || '',
  ).trim();
  const isUnavailable = ['issued', 'unavailable', 'checked_out'].includes(
    availabilityText.toLowerCase(),
  );

  const navigation = useMemo(() => {
    if (!activeBook?.floor || !activeBook?.rack) return null;
    return computeGraphNavigation(
      activeBook.floor,
      activeBook.rack,
      activeBook.shelf,
    );
  }, [activeBook]);

  const missingLocation = Boolean(activeBook && !navigation);
  const alreadyRequested = activeBook
    ? hasPendingRequest(activeBook.id)
    : false;

  const handleSelectBook = (book) => {
    setDemoBook(book);
    selectBook(book);
  };

  const handleRaiseRequestFromMap = async () => {
    if (!activeBook) return;
    try {
      const request = await raiseBookRequest(
        activeBook,
        'Requested from Indoor Map view',
      );
      showToast({
        title: 'Request submitted',
        description: `Your request for "${request.book_title}" was saved to the library.`,
        tone: 'success',
      });
    } catch (error) {
      showToast({
        title: 'Could not submit request',
        description: error.message,
        tone: 'warning',
      });
    }
  };

  return (
    <Library3DMap
      book={activeBook}
      navigation={navigation}
      missingLocation={missingLocation}
      isUnavailable={isUnavailable}
      alreadyRequested={alreadyRequested}
      onSelectBook={handleSelectBook}
      onRaiseRequest={handleRaiseRequestFromMap}
    />
  );
}
