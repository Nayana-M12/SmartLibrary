import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Compass,
  Layers,
  MapPin,
  Navigation,
  Search,
  Send,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { SHELF_LEVELS } from './floorLayouts';
import { formatRackCode, formatShelfId } from './navigationGraph';
import { getDueStatus } from '../../utils/dueDateUtils';

export function NavigationInstructions({
  book,
  navigation,
  missingLocation,
  isUnavailable,
  alreadyRequested = false,
  onRaiseRequest,
}) {
  // Case 1: No book selected yet
  if (!book) {
    return (
      <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 shadow-[0_8px_32px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl">
        <div className="flex items-center gap-2.5 text-white">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/25 bg-cyan-500/15 text-cyan-300">
            <Compass className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-semibold">Book-Driven Navigation</h4>
            <p className="text-xs text-slate-400">
              Automatic shortest-path routing
            </p>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-300">
          Routes are generated automatically from a selected book&apos;s
          registered Floor, Rack, and Shelf. Search the catalog, select a book,
          and click{' '}
          <span className="font-semibold text-cyan-300">Find This Book</span>.
        </p>

        <div className="mt-4">
          <Link to="/student/search">
            <Button variant="cyan" size="md" icon={Search} className="w-full">
              Go to Book Search
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  // Case 2: Book selected, but missing location metadata
  if (missingLocation || !navigation) {
    const hasLocationMetadata = Boolean(book.floor && book.rack);
    return (
      <div className="rounded-2xl border border-amber-400/25 bg-slate-900/70 p-5 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-500/15 text-amber-300">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-white">
              {hasLocationMetadata
                ? 'This book location cannot be routed on the floor map.'
                : 'Location information is not available for this book.'}
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {hasLocationMetadata ? (
                <>
                  Selected location:{' '}
                  <span className="font-medium text-slate-200">
                    {book.floor} · {formatRackCode(book.rack)}
                    {book.shelf ? ` · ${formatShelfId(book.shelf)}` : ''}
                  </span>
                  . No alternate rack or destination was selected.
                </>
              ) : (
                <>
                  Selected Book:{' '}
                  <span className="font-medium text-slate-200">
                    {book.title || 'Untitled Book'}
                  </span>
                  . Ensure Floor and Rack coordinates are assigned by a librarian.
                </>
              )}
            </p>
          </div>
        </div>
        <div className="mt-4">
          <Link to="/student/search">
            <Button variant="outline" size="sm" icon={Search} className="w-full">
              Return to Book Search
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const shelfObj = SHELF_LEVELS.find((s) => s.id === navigation.shelfId);
  const dueStatus = isUnavailable ? getDueStatus(book.dueDate) : null;

  return (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/60 p-5 shadow-[0_8px_32px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-400/30 bg-cyan-500/15 text-cyan-300">
            <Navigation className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-white">
              Destination Information
            </h4>
            <p className="text-xs text-slate-400">
              A* Shortest Path · {navigation.totalDistance} units
            </p>
          </div>
        </div>
        <Badge variant={isUnavailable ? 'amber' : 'cyan'}>
          {isUnavailable ? 'Unavailable' : 'Available'}
        </Badge>
      </div>

      {/* Unavailable / Due-Soon Warning + Direct Raise Request */}
      {isUnavailable && (
        <div className="space-y-2.5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100">
          <div className="flex items-start gap-2.5">
            {dueStatus?.isDueSoon ? (
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            )}
            <span>
              This copy is currently{' '}
              <strong>{book.availability || book.status}</strong> and cannot be
              collected right now.
              {dueStatus && (
                <>
                  {' '}
                  Expected return:{' '}
                  <strong>
                    {dueStatus.formattedDate} ({dueStatus.label})
                  </strong>
                  .
                </>
              )}
            </span>
          </div>

          {onRaiseRequest && (
            <div className="flex justify-end">
              {alreadyRequested ? (
                <Badge variant="teal">
                  <CheckCircle2 className="h-3 w-3" />
                  Request Raised
                </Badge>
              ) : (
                <Button
                  variant="teal"
                  size="sm"
                  icon={Send}
                  onClick={onRaiseRequest}
                >
                  Raise Request
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Target Book Title */}
      {book.title && (
        <div className="rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Selected Book
          </p>
          <p className="mt-0.5 text-sm font-semibold text-white">
            {book.title}
          </p>
          {book.author && (
            <p className="text-xs text-slate-400">{book.author}</p>
          )}
          {book.selectedCopyAccession && (
            <p className="text-xs text-cyan-200">
              Accession {book.selectedCopyAccession}
            </p>
          )}
        </div>
      )}

      {/* BOOK LOCATION Block */}
      <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/10 p-3.5">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-cyan-300">
          BOOK LOCATION
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg bg-slate-950/60 px-2.5 py-2">
            <span className="block text-[10px] text-slate-400">Floor</span>
            <span className="text-xs font-semibold text-white">
              {navigation.floor.name}
            </span>
          </div>
          <div className="rounded-lg bg-slate-950/60 px-2.5 py-2">
            <span className="block text-[10px] text-slate-400">Section</span>
            <span className="text-xs font-semibold text-white">
              {book.section || book.category || 'Stacks'}
            </span>
          </div>
          <div className="rounded-lg bg-slate-950/60 px-2.5 py-2">
            <span className="block text-[10px] text-slate-400">Rack</span>
            <span className="text-xs font-semibold text-cyan-300">
              {`${formatRackCode(navigation.rack.code)} (${navigation.rack.id})`}
            </span>
          </div>
          <div className="rounded-lg bg-slate-950/60 px-2.5 py-2">
            <span className="block text-[10px] text-slate-400">Shelf</span>
            <span className="text-xs font-semibold text-amber-300">
              {formatShelfId(navigation.shelfId) || '—'}
            </span>
          </div>
        </div>
        {shelfObj && (
          <p className="mt-2 text-[11px] text-cyan-100/80">{shelfObj.label}</p>
        )}
      </div>

      {/* Multi-floor indicator */}
      {navigation.isMultiFloor && (
        <div className="flex items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-500/10 px-3 py-2 text-xs text-violet-200">
          <Layers className="h-3.5 w-3.5 shrink-0 text-violet-300" />
          <span>
            Multi-floor route: Transition via <strong>Stairs &amp; Lift</strong>{' '}
            from Ground Floor Entrance to {navigation.floor.name}.
          </span>
        </div>
      )}

      {/* ROUTE Breadcrumb Block */}
      <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3.5">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
          ROUTE
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-100">
          {navigation.routeBreadcrumbs.map((segment, idx) => (
            <React.Fragment key={`${segment}-${idx}`}>
              <span
                className={
                  idx === navigation.routeBreadcrumbs.length - 1
                    ? 'font-semibold text-cyan-300'
                    : 'text-slate-200'
                }
              >
                {segment}
              </span>
              {idx < navigation.routeBreadcrumbs.length - 1 && (
                <ArrowRight className="h-3 w-3 shrink-0 text-cyan-400" />
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Step-by-step instructions */}
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
          Walking Instructions (From Library Entrance)
        </p>
        <ol className="mt-2.5 space-y-2.5">
          {navigation.steps.map((step, index) => (
            <li key={index} className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-cyan-400/30 bg-cyan-500/15 text-[11px] font-semibold text-cyan-300">
                {index + 1}
              </span>
              <p className="text-xs leading-relaxed text-slate-300">{step}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2 text-[11px] text-slate-400">
        <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
        <span>
          Prototype starting point: Library Main Entrance (no live indoor GPS
          tracking).
        </span>
      </div>
    </div>
  );
}
