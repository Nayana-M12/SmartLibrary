import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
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
import { LIBRARY_SECTIONS } from './libraryMockData';
import {
  formatRackCode,
  formatShelfId,
  normalizeFloorId,
  normalizeShelfId,
  resolveRackOnFloor,
} from './navigationGraph';
import {
  createSelectedCopyBook,
  getCopiesAtLocation,
} from '../../utils/bookCopyNavigation';
import './library3d.css';

const LibraryScene = lazy(() =>
  import('./LibraryScene').then((module) => ({
    default: module.LibraryScene,
  })),
);

function getBookKey(book) {
  if (!book) return 'browse';
  const bookId = book.id || book.bookId || book.isbn || book.title;
  return `${bookId}:${book.selectedCopyId ?? ''}`;
}

function RackDetailsPanel({
  selection,
  selectedShelfId,
  onSelectShelf,
  onSelectBook,
  onClose,
  catalogBooks,
  catalogLoading,
  catalogError,
}) {
  const [inventoryShelfId, setInventoryShelfId] = useState(selectedShelfId || '');
  const [visibleCopyCount, setVisibleCopyCount] = useState(24);
  const selectionKey = selection
    ? `${selection.floorId}:${selection.rack.id}`
    : '';
  useEffect(() => {
    setInventoryShelfId(selectedShelfId || '');
    setVisibleCopyCount(24);
  }, [selectionKey, selectedShelfId]);

  if (!selection) return null;
  const { floorId, rack } = selection;
  const floor = FLOOR_DEFINITIONS[floorId];
  const section = LIBRARY_SECTIONS[floorId].find((item) =>
    item.rackIds.includes(rack.id),
  );
  const rackCopies = getCopiesAtLocation(catalogBooks, floorId, rack.code);
  const actualCollectionCodes = [
    ...new Set(
      rackCopies
        .map(({ book }) => book.collection_code)
        .filter((code) => typeof code === 'string' && code.trim()),
    ),
  ].sort();
  const visibleShelfId = normalizeShelfId(inventoryShelfId);
  const displayedCopies = visibleShelfId
    ? rackCopies.filter(
        ({ copy }) =>
          normalizeShelfId(copy.location.shelf_number) === visibleShelfId,
      )
    : rackCopies;
  const visibleCopies = displayedCopies.slice(0, visibleCopyCount);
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
              Rack {formatRackCode(rack.code)}
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              {floor.name} · {rack.aisleName} · {SHELF_LEVELS.length} shelf levels
            </p>
            <p className="mt-1 text-[10px] text-slate-500">
              Map bay label: {section?.name || 'Library Collection'}
            </p>
            <p className="mt-1 text-[10px] text-cyan-200">
              Database collection codes:{' '}
              {actualCollectionCodes.length
                ? actualCollectionCodes.join(', ')
                : 'No database inventory'}
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            className="library-control-button"
            onClick={onClose}
            aria-label="Close rack details"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {selection.isDestination && selectedShelfId && (
        <p className="mt-3 text-xs text-cyan-100/80">
          Destination: {formatRackCode(rack.code)} · {formatShelfId(selectedShelfId)}. Browsing another shelf here does not change this copy&apos;s route.
        </p>
      )}

      {selection.volumeLabel && (
        <p className="mt-3 rounded-lg border border-amber-300/20 bg-amber-300/[0.07] px-3 py-2 text-xs text-amber-100">
          Selected 3D spine: <strong>{selection.volumeLabel}</strong>. This
          illustrative model is not a physical inventory record.
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SHELF_LEVELS.map((shelf) => {
          const shelfCopies = getCopiesAtLocation(
            catalogBooks,
            floorId,
            rack.code,
            shelf.id,
          );
          return (
            <button
              key={shelf.id}
              type="button"
              onClick={() => {
                const nextShelfId =
                  inventoryShelfId === shelf.id ? '' : shelf.id;
                setInventoryShelfId(nextShelfId);
                onSelectShelf?.(nextShelfId);
              }}
              aria-pressed={inventoryShelfId === shelf.id}
              className={`library-shelf-choice${inventoryShelfId === shelf.id ? ' is-selected' : ''}`}
            >
              <strong>{shelf.id.replace(/^S/, 'S-0')}</strong>
              <span>{shelf.label.replace(/^Shelf S[1-4] /, '')}</span>
              <small>
                {catalogLoading
                  ? 'Loading…'
                  : catalogError
                    ? 'Unavailable'
                    : `${shelfCopies.length} physical cop${shelfCopies.length === 1 ? 'y' : 'ies'}`}
              </small>
            </button>
          );
        })}
      </div>

      <div className="mt-4 border-t border-white/[0.08] pt-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
          Physical copies on {inventoryShelfId ? `Shelf ${formatShelfId(inventoryShelfId)}` : 'this rack'}
        </p>
        {catalogLoading ? (
          <p className="mt-2 text-xs text-slate-400">Loading live inventory…</p>
        ) : catalogError ? (
          <p className="mt-2 text-xs text-amber-200">
            Live inventory could not be loaded: {catalogError}
          </p>
        ) : displayedCopies.length ? (
          <div className="mt-2 space-y-1.5">
            {visibleCopies.map(({ book, copy }) => (
              <button
                key={copy.id}
                type="button"
                onClick={() => {
                  const selectedCopy = createSelectedCopyBook(book, copy);
                  if (selectedCopy) onSelectBook(selectedCopy);
                }}
                className="library-rack-book"
              >
                <span className="min-w-0">
                  <strong>{book.title}</strong>
                  <small>
                    {book.author || 'Author not listed'} · {copy.accession_number}
                  </small>
                </span>
                <span className="shrink-0 text-right text-[10px] font-semibold text-cyan-200">
                  {`${formatRackCode(copy.location.rack_number)} · ${formatShelfId(copy.location.shelf_number)}`}
                  <br />
                  {copy.status}
                </span>
              </button>
            ))}
            {displayedCopies.length > visibleCopies.length && (
              <button
                type="button"
                onClick={() =>
                  setVisibleCopyCount((count) => count + 24)
                }
                className="w-full rounded-lg px-3 py-2 text-xs font-medium text-cyan-200 hover:bg-white/[0.06]"
              >
                Show more ({visibleCopies.length} of {displayedCopies.length})
              </button>
            )}
          </div>
        ) : (
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            No physical copies are assigned to this {inventoryShelfId ? 'shelf' : 'rack'}.
          </p>
        )}
        {!catalogLoading && !catalogError && displayedCopies.length > 0 && (
          <p className="mt-2 text-[10px] text-slate-500">
            Live database inventory · 3D book spines are illustrative.
          </p>
        )}
      </div>
    </section>
  );
}

export function Library3DMap({
  book,
  navigation,
  floorId = 'ground',
  browseSelection,
  onSelectFloor,
  onSelectLocation,
  missingLocation = false,
  isUnavailable = false,
  alreadyRequested = false,
  onSelectBook,
  onRaiseRequest,
  catalogBooks = [],
  catalogLoading = false,
  catalogError = '',
}) {
  const [floorSelection, setFloorSelection] = useState(null);
  const [rackSelection, setRackSelection] = useState(null);
  const [manualShelfId, setManualShelfId] = useState('');
  const [viewSelection, setViewSelection] = useState(null);
  const [cameraControls, setCameraControls] = useState(null);
  const bookKey = getBookKey(book);
  const viewMode =
    viewSelection?.bookKey === bookKey
      ? viewSelection.mode
      : book && navigation
        ? 'navigation'
        : 'floor';
  const selectedFloorId =
    floorId ||
    (floorSelection?.bookKey === bookKey
      ? floorSelection.floorId
      : navigation?.floor.id || 'ground');

  const handleControlsReady = useCallback((controls) => {
    setCameraControls(controls);
  }, []);

  const floorMatchesDestination = navigation?.floor.id === selectedFloorId;
  const activeFloor = navigation?.floor;
  const localRackSelection =
    rackSelection?.bookKey === bookKey &&
    rackSelection.floorId === selectedFloorId
      ? rackSelection
      : null;
  const browseRack =
    browseSelection?.floorId === selectedFloorId
      ? resolveRackOnFloor(selectedFloorId, browseSelection.rackId)
      : null;
  const activeRackSelection = browseRack
    ? {
        floorId: selectedFloorId,
        rack: browseRack,
        volumeId:
          localRackSelection?.rack.id === browseRack.id
            ? localRackSelection.volumeId
            : '',
        volumeLabel:
          localRackSelection?.rack.id === browseRack.id
            ? localRackSelection.volumeLabel
            : '',
      }
    : localRackSelection;
  const destinationRackSelection =
    floorMatchesDestination && navigation?.rack
      ? {
          floorId: selectedFloorId,
          rack: navigation.rack,
          isDestination: true,
        }
      : null;
  const rackDetailsSelection =
    activeRackSelection || destinationRackSelection;
  const selectedRackId =
    activeRackSelection?.rack.id ||
    (floorMatchesDestination ? navigation?.rack?.id : '') ||
    '';
  const selectedShelfId = activeRackSelection
    ? browseRack
      ? normalizeShelfId(browseSelection.shelfNumber) || ''
      : manualShelfId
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
    const selectedBookKey = getBookKey(selectedBook);
    const selectedBookFloor = normalizeFloorId(selectedBook.floor);
    if (selectedBookFloor) {
      setFloorSelection({
        bookKey: selectedBookKey,
        floorId: selectedBookFloor,
      });
    }
    setRackSelection(null);
    setManualShelfId('');
    setViewSelection({ bookKey: selectedBookKey, mode: 'navigation' });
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
    setRackSelection({ bookKey, floorId, rack, volumeId, volumeLabel });
    setManualShelfId(shelfId);
    setViewSelection({ bookKey, mode: 'floor' });
    onSelectFloor?.(floorId);
    onSelectLocation?.({
      floorId,
      rackId: rack.id,
      shelfNumber: shelfId,
    });
  };

  const handleManualShelfSelect = (shelfId) => {
    setManualShelfId(shelfId);
    setRackSelection((current) =>
      current ? { ...current, volumeId: '', volumeLabel: '' } : current,
    );
    if (activeRackSelection) {
      onSelectLocation?.({
        floorId: selectedFloorId,
        rackId: activeRackSelection.rack.id,
        shelfNumber: shelfId,
      });
    }
  };

  const selectViewMode = (mode) => {
    if (mode === 'navigation' && navigation) {
      setFloorSelection({ bookKey, floorId: navigation.floor.id });
      onSelectFloor?.(navigation.floor.id);
    }
    setViewSelection({ bookKey, mode });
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
            Explore a three-level library, find a physical copy, and follow its
            route. Rack inventory is live; 3D book spines are illustrative.
          </p>
        </div>
        <div
          className={`flex w-fit items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] ${
            catalogError
              ? 'border-amber-400/20 bg-amber-400/[0.07] text-amber-200'
              : 'border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-200'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              catalogError ? 'bg-amber-400' : 'bg-emerald-400'
            }`}
          />
          {catalogLoading
            ? 'LOADING INVENTORY'
            : catalogError
              ? 'INVENTORY UNAVAILABLE'
              : 'LIVE INVENTORY · 3 FLOORS'}
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <BookSearch
          books={catalogBooks}
          loading={catalogLoading}
          error={catalogError}
          onSelectBook={handleSelectBook}
          selectedBook={book}
        />
        <FloorSelector
          floorId={selectedFloorId}
          onSelectFloor={(floorId) => {
            setFloorSelection({ bookKey, floorId });
            setRackSelection(null);
            setManualShelfId('');
            onSelectFloor?.(floorId);
          }}
          destinationFloorId={navigation?.floor?.id}
        />
      </div>
      <p className="text-xs text-slate-400">
        {catalogLoading
          ? `Loading ${FLOOR_DEFINITIONS[selectedFloorId].name} inventory…`
          : catalogError
            ? `Live inventory unavailable: ${catalogError}`
            : (() => {
                const copyCount = FLOOR_DEFINITIONS[
                  selectedFloorId
                ].racks.reduce(
                  (total, rack) =>
                    total +
                    getCopiesAtLocation(
                      catalogBooks,
                      selectedFloorId,
                      rack.code,
                    ).length,
                  0,
                );
                return copyCount === 0
                  ? `No physical copies are currently assigned to ${FLOOR_DEFINITIONS[selectedFloorId].name}. Its layout remains available to explore.`
                  : `${FLOOR_DEFINITIONS[selectedFloorId].name}: ${copyCount.toLocaleString()} physical copies`;
              })()}
      </p>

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
                    : 'Elevated isometric view · illustrative book spines; click a rack to inspect live inventory'}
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
                viewMode === 'building' || floorMatchesDestination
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
            selection={rackDetailsSelection}
            selectedShelfId={selectedShelfId}
            onSelectShelf={
              activeRackSelection ? handleManualShelfSelect : undefined
            }
            onSelectBook={handleSelectBook}
            onClose={
              activeRackSelection ? () => setRackSelection(null) : undefined
            }
            catalogBooks={catalogBooks}
            catalogLoading={catalogLoading}
            catalogError={catalogError}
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
