import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertTriangle, Compass, Layers, Search } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { FloorMap } from '../components/floor-map/FloorMap';
import { MapLegend } from '../components/floor-map/MapLegend';
import { NavigationInstructions } from '../components/floor-map/NavigationInstructions';
import { Library3DMap } from '../components/floor-map/Library3DMap';
import {
  FLOOR_DEFINITIONS,
  FLOOR_LIST,
  SHELF_LEVELS,
} from '../components/floor-map/floorLayouts';
import {
  computeGraphNavigation,
  formatRackCode,
  normalizeShelfId,
  resolveRackOnFloor,
} from '../components/floor-map/navigationGraph';
import { getCopiesAtLocation } from '../utils/bookCopyNavigation';
import { useSelectedBook } from '../navigation/useSelectedBook';
import { useToast } from '../components/ui/useToast';

export function IndoorNavigation() {
  const location = useLocation();
  const { showToast } = useToast();
  const {
    books,
    catalogLoading,
    catalogError,
    selectedBook,
    selectBook,
    refreshRequests,
    raiseBookRequest,
    hasPendingRequest,
  } = useSelectedBook();
  const [mapMode, setMapMode] = useState('2d');
  const [mapFloorSelection, setMapFloorSelection] = useState(null);
  const [browseSelection, setBrowseSelection] = useState(null);

  useEffect(() => {
    refreshRequests().catch((error) => {
      showToast({
        title: 'Could not load your requests',
        description: error.message,
        tone: 'warning',
      });
    });
  }, [refreshRequests, showToast]);

  const activeBook = selectedBook || location.state?.book || null;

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
  const resolvedFloorId = navigation?.floor?.id || 'ground';
  const resolvedRackId = navigation?.rack?.id || '';
  const resolvedShelfId = navigation?.shelfId || '';
  const activeBookKey = activeBook
    ? `${activeBook.id || activeBook.isbn || activeBook.title}:${activeBook.selectedCopyId ?? ''}`
    : 'browse';
  const activeBrowseSelection =
    browseSelection?.bookKey === activeBookKey ? browseSelection : null;
  const browseNavigation = useMemo(
    () =>
      activeBrowseSelection
        ? computeGraphNavigation(
            activeBrowseSelection.floorId,
            activeBrowseSelection.rackNumber,
            activeBrowseSelection.shelfNumber,
          )
        : null,
    [activeBrowseSelection],
  );
  const mapNavigation = browseNavigation || navigation;
  const displayedFloorId = activeBrowseSelection?.floorId || (
    mapFloorSelection?.bookKey === activeBookKey
      ? mapFloorSelection.floorId
      : resolvedFloorId
  );
  const floorInventory = useMemo(() => {
    const floor = FLOOR_DEFINITIONS[displayedFloorId];
    if (!floor) return { total: 0, racks: [] };
    const racks = floor.racks.map((rack) => {
      const copies = getCopiesAtLocation(books, displayedFloorId, rack.code);
      return {
        id: rack.id,
        code: rack.code,
        total: copies.length,
        shelves: SHELF_LEVELS.map((shelf) => ({
          ...shelf,
          count: copies.filter(
            ({ copy }) =>
              normalizeShelfId(copy.location.shelf_number) === shelf.id,
          ).length,
        })),
      };
    });
    return {
      total: racks.reduce((total, rack) => total + rack.total, 0),
      racks,
    };
  }, [books, displayedFloorId]);
  const locatedCopies = useMemo(
    () =>
      activeBrowseSelection
        ? getCopiesAtLocation(
            books,
            activeBrowseSelection.floorId,
            activeBrowseSelection.rackNumber,
            activeBrowseSelection.shelfNumber,
          ).map(({ book, copy }) => ({
            id: copy.id,
            book_title: book.title,
            book_author: book.author,
            accession_number: copy.accession_number,
            status: copy.status,
          }))
        : [],
    [activeBrowseSelection, books],
  );

  const selectLocationForBrowse = (
    floorId,
    rackId,
    shelfNumber = '',
  ) => {
    const rack = resolveRackOnFloor(floorId, rackId);
    if (!rack) return;
    setMapFloorSelection({ bookKey: activeBookKey, floorId });
    setBrowseSelection({
      bookKey: activeBookKey,
      floorId,
      rackId: rack.id,
      rackNumber: rack.code,
      shelfNumber,
    });
  };

  const selectRackForBrowse = (rackId) =>
    selectLocationForBrowse(displayedFloorId, rackId);

  const selectShelfForBrowse = (rackId, shelfNumber) => {
    selectLocationForBrowse(displayedFloorId, rackId, shelfNumber);
  };

  const selectFloor = (floorId) => {
    setBrowseSelection(null);
    setMapFloorSelection({ bookKey: activeBookKey, floorId });
  };
  const alreadyRequested = activeBook
    ? hasPendingRequest(activeBook.id)
    : false;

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

  const handleSelectBook = (book) => {
    selectBook(book);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-end gap-2" role="group" aria-label="Map view">
        <Button
          variant={mapMode === '2d' ? 'cyan' : 'outline'}
          size="sm"
          onClick={() => setMapMode('2d')}
        >
          2D Floor Map
        </Button>
        <Button
          variant={mapMode === '3d' ? 'cyan' : 'outline'}
          size="sm"
          onClick={() => setMapMode('3d')}
        >
          3D Library Map
        </Button>
      </div>
      <p className="rounded-md border border-amber-300/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
        Shelf placements are simulated from the accession data and have not
        been physically verified. Displayed copy counts come from database
        records.
      </p>
      {mapMode === '3d' ? (
        <Library3DMap
          book={activeBook}
          navigation={mapNavigation}
          floorId={displayedFloorId}
          browseSelection={activeBrowseSelection}
          onSelectFloor={selectFloor}
          onSelectLocation={({ floorId, rackId, shelfNumber }) =>
            selectLocationForBrowse(floorId, rackId, shelfNumber)
          }
          missingLocation={missingLocation}
          isUnavailable={isUnavailable}
          alreadyRequested={alreadyRequested}
          onSelectBook={handleSelectBook}
          onRaiseRequest={handleRaiseRequestFromMap}
          catalogBooks={books}
          catalogLoading={catalogLoading}
          catalogError={catalogError}
        />
      ) : (
        <>
      {/* Automatic Navigation Context Banner */}
      <Card>
        <CardHeader
          title="Automatic Indoor Book Navigation"
          subtitle="Graph-based A* shortest walkable route derived directly from the selected book's location"
          icon={Compass}
          action={
            <Link to="/student/search">
              <Button variant="outline" size="sm" icon={Search}>
                Search Another Book
              </Button>
            </Link>
          }
        />

        <CardContent className="space-y-4">
          {!activeBook ? (
            <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-white/10 bg-slate-950/60 p-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-semibold text-white">
                  No book selected for automatic routing
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Search for a book in the catalog and click{' '}
                  <span className="font-semibold text-cyan-300">
                    Find This Book
                  </span>{' '}
                  to automatically select its floor, highlight its rack &amp;
                  shelf, and draw the shortest route from the entrance.
                </p>
              </div>
              <Link to="/student/search" className="shrink-0">
                <Button variant="cyan" size="sm" icon={Search}>
                  Open Book Search
                </Button>
              </Link>
            </div>
          ) : missingLocation ? (
            <div className="flex items-start gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-100">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div>
                <p className="font-semibold text-white">
                  Location information is not available for this book.
                </p>
                <p className="mt-1 text-xs text-amber-200/80">
                  Selected Book: {activeBook.title || 'Untitled Book'}. Floor
                  and Rack coordinates have not been registered.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-400/20 bg-cyan-500/[0.07] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <Layers className="h-4 w-4 text-cyan-300" />
                <span className="text-xs font-medium text-slate-300">
                  Auto-selected Floor:
                </span>
                <Badge variant="cyan">{navigation.floor.name}</Badge>
                <Badge variant="neutral">Rack {navigation.rack.code}</Badge>
                {resolvedShelfId && (
                  <Badge variant="amber">Shelf {resolvedShelfId}</Badge>
                )}
              </div>

              {navigation.isMultiFloor && (
                <span className="text-xs text-violet-200">
                  Multi-floor transition via Stairs &amp; Lift from Ground Floor
                  Entrance
                </span>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2D Map + Automatic Destination Panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/60 p-3 backdrop-blur-xl">
            <div>
              <p className="text-xs font-semibold text-white">Floor map</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {catalogLoading
                  ? `Loading ${FLOOR_DEFINITIONS[displayedFloorId].name} inventory…`
                  : catalogError
                    ? 'Live inventory could not be loaded.'
                    : `${FLOOR_DEFINITIONS[displayedFloorId].name}: ${floorInventory.total.toLocaleString()} physical copies`}
              </p>
            </div>
            <div
              className="flex flex-wrap gap-1.5"
              aria-label="Select map floor"
            >
              {FLOOR_LIST.map((floor) => (
                <button
                  key={floor.id}
                  type="button"
                  aria-pressed={displayedFloorId === floor.id}
                  onClick={() => selectFloor(floor.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    displayedFloorId === floor.id
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                      : 'border-white/10 bg-slate-950/50 text-slate-300 hover:border-cyan-400/30 hover:text-white'
                  }`}
                >
                  {floor.name}
                  {navigation?.floor.id === floor.id && (
                    <span className="ml-1.5 text-cyan-400">· Destination</span>
                  )}
                </button>
              ))}
            </div>
          </div>
          {catalogLoading ? (
            <p className="mb-3 text-xs text-slate-400">Loading {FLOOR_DEFINITIONS[displayedFloorId].name} inventory…</p>
          ) : catalogError ? (
            <p className="mb-3 text-xs text-amber-200">Live floor inventory is unavailable: {catalogError}</p>
          ) : floorInventory.total === 0 ? (
            <p className="mb-3 rounded-lg border border-amber-400/20 bg-amber-500/[0.07] px-3 py-2 text-xs text-amber-100">
              No physical copies are currently assigned to {FLOOR_DEFINITIONS[displayedFloorId].name}. You can still inspect its layout and racks.
            </p>
          ) : null}
          <FloorMap
            floorId={displayedFloorId}
            selectedRackId={
              activeBrowseSelection?.rackId ||
              (displayedFloorId === resolvedFloorId ? resolvedRackId : '')
            }
            selectedShelfId={
              activeBrowseSelection?.shelfNumber ||
              (displayedFloorId === resolvedFloorId ? resolvedShelfId : '')
            }
            highlightedLabel={
              activeBrowseSelection
                ? `Books at ${activeBrowseSelection.rackNumber}${activeBrowseSelection.shelfNumber ? ` · ${activeBrowseSelection.shelfNumber}` : ''}`
                : displayedFloorId === resolvedFloorId
                ? activeBook?.title || ''
                : ''
            }
            interactiveRacks
            onSelectRack={selectRackForBrowse}
            onSelectShelf={selectShelfForBrowse}
            isUnavailable={isUnavailable}
          />
          <Card>
            <CardHeader
              title={`${FLOOR_DEFINITIONS[displayedFloorId].name} inventory`}
              subtitle={
                catalogLoading
                  ? 'Loading live physical-copy locations…'
                  : catalogError
                    ? `Inventory unavailable: ${catalogError}`
                    : floorInventory.total === 0
                      ? 'No physical copies are currently assigned to this floor.'
                      : `${floorInventory.total.toLocaleString()} physical copies across the listed racks and shelves.`
              }
              icon={Layers}
            />
            <CardContent>
              {!catalogLoading && !catalogError && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {floorInventory.racks.map((rack) => (
                    <div
                      key={rack.id}
                      className="rounded-lg border border-white/10 bg-slate-950/50 px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">
                          Rack {formatRackCode(rack.code)}
                        </span>
                        <span className="text-xs text-cyan-200">
                          {rack.total.toLocaleString()} copies
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                        {rack.shelves.map((shelf) => (
                          <span
                            key={shelf.id}
                            className="text-[10px] text-slate-400"
                          >
                            {shelf.code}: {shelf.count.toLocaleString()}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          {activeBrowseSelection && (
            <Card>
              <CardHeader
                title={`Books at ${activeBrowseSelection.rackNumber}${activeBrowseSelection.shelfNumber ? ` · ${activeBrowseSelection.shelfNumber}` : ''}`}
                subtitle={
                  catalogLoading
                    ? 'Loading live copy inventory…'
                    : catalogError
                      ? `Inventory unavailable: ${catalogError}`
                      : `${locatedCopies.length.toLocaleString()} physical copy/copies at ${FLOOR_DEFINITIONS[displayedFloorId].name}`
                }
                icon={Layers}
              />
              <CardContent>
                {catalogError ? (
                  <p className="text-sm text-amber-200">{catalogError}</p>
                ) : catalogLoading ? (
                  <p className="text-sm text-slate-400">
                    Loading copies at this location…
                  </p>
                ) : locatedCopies.length ? (
                  <div className="space-y-2">
                    {locatedCopies.map((copy) => (
                      <div
                        key={copy.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2"
                      >
                        <div>
                          <p className="text-sm font-medium text-white">{copy.book_title}</p>
                          <p className="text-xs text-slate-400">
                            {copy.book_author} · {copy.accession_number}
                          </p>
                        </div>
                        <Badge variant={copy.status === 'Available' ? 'teal' : 'amber'}>
                          {copy.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-400">
                    No physical copies are currently assigned to this location.
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-5 xl:col-span-4">
          <NavigationInstructions
            book={activeBook}
            navigation={navigation}
            missingLocation={missingLocation}
            isUnavailable={isUnavailable}
            alreadyRequested={alreadyRequested}
            onRaiseRequest={handleRaiseRequestFromMap}
          />
          <MapLegend />
        </div>
      </div>
        </>
      )}
    </div>
  );
}
