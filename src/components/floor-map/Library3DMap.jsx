import React, { Suspense, lazy, useCallback, useState } from 'react';
import {
  BookOpen,
  Box,
  Building2,
  Layers,
  Layers3,
  Navigation,
  X,
} from 'lucide-react';
import { NavigationInstructions } from './NavigationInstructions';
import { MapLegend } from './MapLegend';
import { BookLocationPanel } from './BookLocationPanel';
import { BookSearch } from './BookSearch';
import { FloorSelector } from './FloorSelector';
import { LibraryControls } from './LibraryControls';
import { FLOOR_DEFINITIONS, SHELF_LEVELS } from './floorLayouts';
import { LIBRARY_MOCK_BOOKS, LIBRARY_SECTIONS } from './libraryMockData';
import { normalizeFloorId, normalizeRackCode } from './navigationGraph';
import './library3d.css';

const LibraryScene = lazy(() =>
  import('./LibraryScene').then((module) => ({
    default: module.LibraryScene,
  })),
);

function RackDetailsPanel({
  selection,
  selectedShelfId,
  onSelectShelf,
  onSelectBook,
  onClose,
}) {
  if (!selection) return null;
  const { floorId, rack } = selection;
  const floor = FLOOR_DEFINITIONS[floorId];
  const section = LIBRARY_SECTIONS[floorId].find((item) =>
    item.rackIds.includes(rack.id),
  );
  const books = LIBRARY_MOCK_BOOKS.filter(
    (book) =>
      normalizeFloorId(book.floor) === floorId &&
      normalizeRackCode(book.rack) === normalizeRackCode(rack.code),
  );
  const rackNumber = rack.code.replace(/^R/i, '').padStart(2, '0');

  return (
    <section className="library-info-panel">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="library-info-icon">
            <BookOpen className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-300">
              RACK DETAILS
            </p>
            <h3 className="mt-1 text-base font-semibold text-white">
              Rack R-{rackNumber} · {section?.name || 'Library Collection'}
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              {floor.name} · {rack.aisleName} · {SHELF_LEVELS.length} shelf levels
            </p>
          </div>
        </div>
        <button
          type="button"
          className="library-control-button"
          onClick={onClose}
          aria-label="Close rack details"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {selection.volumeLabel && (
        <p className="mt-3 rounded-lg border border-amber-300/20 bg-amber-300/[0.07] px-3 py-2 text-xs text-amber-100">
          Selected 3D spine: <strong>{selection.volumeLabel}</strong>. This
          illustrative volume has no demo catalog record.
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SHELF_LEVELS.map((shelf) => {
          const shelfBooks = books.filter(
            (book) => String(book.shelf).toUpperCase() === shelf.id,
          );
          return (
            <button
              key={shelf.id}
              type="button"
              onClick={() => onSelectShelf(shelf.id)}
              aria-pressed={selectedShelfId === shelf.id}
              className={`library-shelf-choice${selectedShelfId === shelf.id ? ' is-selected' : ''}`}
            >
              <strong>{shelf.id.replace(/^S/, 'S-0')}</strong>
              <span>{shelf.label.replace(/^Shelf S[1-4] /, '')}</span>
              <small>{shelfBooks.length} demo title{shelfBooks.length === 1 ? '' : 's'}</small>
            </button>
          );
        })}
      </div>

      <div className="mt-4 border-t border-white/[0.08] pt-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
          Books on {selectedShelfId ? selectedShelfId.replace(/^S/, 'Shelf S-0') : 'this rack'}
        </p>
        {books.filter(
          (book) =>
            !selectedShelfId ||
            String(book.shelf).toUpperCase() === selectedShelfId,
        ).length ? (
          <div className="mt-2 space-y-1.5">
            {books
              .filter(
                (book) =>
                  !selectedShelfId ||
                  String(book.shelf).toUpperCase() === selectedShelfId,
              )
              .map((book) => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => onSelectBook(book)}
                  className="library-rack-book"
                >
                  <span className="min-w-0">
                    <strong>{book.title}</strong>
                    <small>{book.author}</small>
                  </span>
                  <span className="shrink-0 text-[10px] font-semibold text-cyan-200">
                    {book.shelf.replace(/^S/, 'S-0')} · Find
                  </span>
                </button>
              ))}
          </div>
        ) : (
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            No demo catalog titles are assigned to this shelf yet. The 3D
            book spines are illustrative sample volumes.
          </p>
        )}
      </div>
    </section>
  );
}

export function Library3DMap({
  book,
  navigation,
  missingLocation = false,
  isUnavailable = false,
  alreadyRequested = false,
  onSelectBook,
  onRaiseRequest,
}) {
  const [floorSelection, setFloorSelection] = useState(null);
  const [rackSelection, setRackSelection] = useState(null);
  const [manualShelfId, setManualShelfId] = useState('');
  const [viewMode, setViewMode] = useState(
    book && navigation ? 'navigation' : 'floor',
  );
  const [cameraControls, setCameraControls] = useState(null);
  const bookKey = book
    ? book.id || book.bookId || book.isbn || book.title
    : 'browse';
  const selectedFloorId =
    floorSelection?.bookKey === bookKey
      ? floorSelection.floorId
      : navigation?.floor.id || 'ground';

  const handleControlsReady = useCallback((controls) => {
    setCameraControls(controls);
  }, []);

  const floorMatchesDestination = navigation?.floor.id === selectedFloorId;
  const activeFloor = navigation?.floor;
  const activeRackSelection =
    rackSelection?.floorId === selectedFloorId ? rackSelection : null;
  const selectedRackId =
    activeRackSelection?.rack.id ||
    (floorMatchesDestination ? navigation?.rack?.id : '') ||
    '';
  const selectedShelfId = activeRackSelection
    ? manualShelfId
    : floorMatchesDestination
      ? navigation?.shelfId || ''
      : '';
  const selectedBookId = activeRackSelection
    ? ''
    : book?.id || book?.bookId || book?.isbn || '';
  const selectedVolumeId = activeRackSelection?.volumeId || '';
  const selectedRackSection = activeRackSelection
    ? LIBRARY_SECTIONS[selectedFloorId].find((section) =>
        section.rackIds.includes(activeRackSelection.rack.id),
      )?.name || ''
    : '';

  const handleSelectBook = (selectedBook) => {
    const selectedBookKey =
      selectedBook.id ||
      selectedBook.bookId ||
      selectedBook.isbn ||
      selectedBook.title;
    const selectedBookFloor = normalizeFloorId(selectedBook.floor);
    if (selectedBookFloor) {
      setFloorSelection({
        bookKey: selectedBookKey,
        floorId: selectedBookFloor,
      });
    }
    setRackSelection(null);
    setManualShelfId('');
    setViewMode('navigation');
    onSelectBook?.(selectedBook);
  };

  const handleRackSelect = ({
    floorId,
    rack,
    shelfId = '',
    volumeId = '',
    volumeLabel = '',
  }) => {
    setFloorSelection({ bookKey, floorId });
    setRackSelection({ floorId, rack, volumeId, volumeLabel });
    setManualShelfId(shelfId);
    setViewMode('floor');
  };

  const handleManualShelfSelect = (shelfId) => {
    setManualShelfId((current) => (current === shelfId ? '' : shelfId));
    setRackSelection((current) =>
      current ? { ...current, volumeId: '', volumeLabel: '' } : current,
    );
  };

  const selectViewMode = (mode) => {
    if (mode === 'navigation' && navigation) {
      setFloorSelection({ bookKey, floorId: navigation.floor.id });
    }
    setViewMode(mode);
  };

  return (
    <div className="library-3d-page space-y-5">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-300">
            <Building2 className="h-3.5 w-3.5" />
            Explore · Discover · Navigate
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Smart Library 3D Map
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Explore a three-level library, find a book, and follow the route
            straight to its shelf.
          </p>
        </div>
        <div className="flex w-fit items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-3 py-1.5 text-[11px] text-emerald-200">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
          DEMO CATALOG · 3 FLOORS
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <BookSearch onSelectBook={handleSelectBook} selectedBook={book} />
        <FloorSelector
          floorId={selectedFloorId}
          onSelectFloor={(floorId) => {
            setFloorSelection({ bookKey, floorId });
            setRackSelection(null);
            setManualShelfId('');
          }}
          destinationFloorId={navigation?.floor?.id}
        />
      </div>

      <section className="library-viewer overflow-hidden rounded-2xl border border-white/10 bg-slate-950/70 shadow-[0_20px_70px_rgba(0,0,0,0.35)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-slate-900/60 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-400/10 text-cyan-200">
              <Box className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white">
                {viewMode === 'building'
                  ? 'Three-floor architectural view'
                  : viewMode === 'navigation' && floorMatchesDestination
                    ? `${activeFloor.name} · Route to ${navigation.rack.label}`
                    : `${selectedFloorId === 'ground' ? 'Ground Floor' : selectedFloorId === 'first' ? 'First Floor' : 'Second Floor'} · 3D Floor View`}
              </p>
              <p className="text-[11px] text-slate-400">
                {viewMode === 'building'
                  ? 'Complete building overview · drag to orbit, scroll to zoom, right-drag to pan'
                  : viewMode === 'navigation' && floorMatchesDestination
                    ? 'Elevated floor view · walking route, rack and shelf highlighted'
                    : 'Elevated isometric view · click a rack or book spine to inspect its location'}
              </p>
            </div>
          </div>
          <div
            className="library-view-modes"
            role="group"
            aria-label="Map viewing mode"
          >
            {[
              { id: 'building', label: '3D Building View', icon: Box },
              { id: 'floor', label: '3D Floor View', icon: Layers },
              { id: 'navigation', label: 'Navigation View', icon: Navigation },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={viewMode === id}
                onClick={() => selectViewMode(id)}
                className="library-view-mode"
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div
          className={`library-canvas-wrap relative ${
            viewMode === 'building' ? '' : 'library-floor-scene-wrap'
          }`}
        >
          <Suspense
            fallback={
              <div className="library-scene-loading">
                Assembling the 3D library…
              </div>
            }
          >
            <LibraryScene
              selectedFloorId={selectedFloorId}
              navigation={
                viewMode === 'building' ||
                (viewMode === 'navigation' && floorMatchesDestination)
                  ? navigation
                  : null
              }
              selectedRackId={selectedRackId}
              selectedShelfId={selectedShelfId}
              selectedBookId={selectedBookId}
              selectedVolumeId={selectedVolumeId}
              selectedSection={
                activeRackSelection
                  ? selectedRackSection
                  : viewMode === 'navigation' && floorMatchesDestination
                  ? book?.section || book?.category || ''
                  : ''
              }
              viewMode={viewMode}
              onControlsReady={handleControlsReady}
              onRackSelect={handleRackSelect}
              onSelectBook={handleSelectBook}
            />
          </Suspense>
          <div className="absolute left-3 top-3 z-10 sm:left-4 sm:top-4">
            <LibraryControls
              onZoomIn={cameraControls?.zoomIn}
              onZoomOut={cameraControls?.zoomOut}
              onReset={cameraControls?.reset}
              onFit={cameraControls?.fit}
            />
          </div>
          <div className="pointer-events-none absolute bottom-3 right-3 rounded-lg border border-white/10 bg-slate-950/75 px-2.5 py-1.5 text-[10px] tracking-wide text-slate-200 backdrop-blur-md sm:bottom-4 sm:right-4">
            {viewMode === 'building'
              ? '3 FLOORS · OVERVIEW'
              : `${selectedFloorId === 'ground' ? 'GROUND' : selectedFloorId.toUpperCase()} FLOOR · 3D`}
          </div>
          {viewMode === 'navigation' && !floorMatchesDestination && (
            <div className="pointer-events-none absolute bottom-3 right-3 rounded-lg border border-amber-400/30 bg-slate-950/85 px-3 py-2 text-xs text-amber-200">
              Select {navigation?.floor.name || 'a book with a valid location'} to show its route.
            </div>
          )}
          {viewMode !== 'building' && (
            <div className="pointer-events-none absolute right-3 top-3 z-10 flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white/90 px-2.5 py-1.5 text-[10px] font-semibold tracking-wide text-slate-600 shadow-sm sm:right-4 sm:top-4">
              <Layers3 className="h-3 w-3 text-cyan-700" />
              {selectedFloorId === 'ground'
                ? 'GROUND FLOOR'
                : selectedFloorId === 'first'
                  ? 'FIRST FLOOR'
                  : 'SECOND FLOOR'}
            </div>
          )}
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-7">
          <RackDetailsPanel
            selection={activeRackSelection}
            selectedShelfId={selectedShelfId}
            onSelectShelf={handleManualShelfSelect}
            onSelectBook={handleSelectBook}
            onClose={() => setRackSelection(null)}
          />
          <BookLocationPanel book={book} navigation={navigation} />
          <MapLegend />
        </div>
        <div className="xl:col-span-5">
          {book && (
            <NavigationInstructions
              book={book}
              navigation={navigation}
              missingLocation={missingLocation}
              isUnavailable={isUnavailable}
              alreadyRequested={alreadyRequested}
              onRaiseRequest={onRaiseRequest}
            />
          )}
        </div>
      </div>
    </div>
  );
}
