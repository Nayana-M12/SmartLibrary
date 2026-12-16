import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AlertTriangle, Compass, Layers, Search } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { FloorMap } from '../components/floor-map/FloorMap';
import { MapLegend } from '../components/floor-map/MapLegend';
import { NavigationInstructions } from '../components/floor-map/NavigationInstructions';
import { FLOOR_LIST } from '../components/floor-map/floorLayouts';
import { computeGraphNavigation } from '../components/floor-map/navigationGraph';
import { useSelectedBook } from '../navigation/useSelectedBook';
import { useToast } from '../components/ui/useToast';

export function IndoorNavigation() {
  const location = useLocation();
  const { showToast } = useToast();
  const { selectedBook, refreshRequests, raiseBookRequest, hasPendingRequest } =
    useSelectedBook();
  const [mapFloorSelection, setMapFloorSelection] = useState(null);

  useEffect(() => {
    refreshRequests().catch((error) => {
      showToast({
        title: 'Could not load your requests',
        description: error.message,
        tone: 'warning',
      });
    });
  }, [refreshRequests, showToast]);

  const activeBook = location.state?.book || selectedBook || null;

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
    ? activeBook.id || activeBook.isbn || activeBook.title
    : 'browse';
  const displayedFloorId =
    mapFloorSelection?.bookKey === activeBookKey
      ? mapFloorSelection.floorId
      : resolvedFloorId;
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

  return (
    <div className="space-y-6">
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
                {navigation
                  ? `Destination automatically located on ${navigation.floor.name}`
                  : 'Choose a floor to explore the library layout'}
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
                  onClick={() =>
                    setMapFloorSelection({
                      bookKey: activeBookKey,
                      floorId: floor.id,
                    })
                  }
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    displayedFloorId === floor.id
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                      : 'border-white/10 bg-slate-950/50 text-slate-300 hover:border-cyan-400/30 hover:text-white'
                  }`}
                >
                  {floor.shortName}
                  {navigation?.floor.id === floor.id && (
                    <span className="ml-1.5 text-cyan-400">· Destination</span>
                  )}
                </button>
              ))}
            </div>
          </div>
          <FloorMap
            floorId={displayedFloorId}
            selectedRackId={
              displayedFloorId === resolvedFloorId ? resolvedRackId : ''
            }
            selectedShelfId={
              displayedFloorId === resolvedFloorId ? resolvedShelfId : ''
            }
            highlightedLabel={
              displayedFloorId === resolvedFloorId
                ? activeBook?.title || ''
                : ''
            }
            interactiveRacks={false}
            isUnavailable={isUnavailable}
          />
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
    </div>
  );
}
