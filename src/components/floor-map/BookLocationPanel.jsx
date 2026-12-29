import React from 'react';
import { formatRackCode, formatShelfId } from './navigationGraph';
import { BookMarked, MapPin } from 'lucide-react';

export function BookLocationPanel({ book, navigation }) {
  if (!book || !navigation) {
    return (
      <section className="library-info-panel">
        <div className="flex items-start gap-3">
          <span className="library-info-icon">
            <MapPin className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-white">
              Your next discovery is waiting
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Search the live catalog to reveal a book&apos;s floor, section,
              rack, shelf, and route from the library entrance.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="library-info-panel">
      <div className="flex items-start gap-3">
        <span className="library-info-icon">
          <BookMarked className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-300">
            BOOK LOCATION
          </p>
          <h3 className="mt-1 truncate text-base font-semibold text-white">
            {book.title}
          </h3>
          {book.author && (
            <p className="mt-0.5 text-xs text-slate-400">{book.author}</p>
          )}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['Floor', navigation.floor.name],
          ['Section', book.section || book.category || 'Stacks'],
          ['Rack', formatRackCode(navigation.rack.code)],
          ['Shelf', formatShelfId(navigation.shelfId) || '—'],
        ].map(([label, value]) => (
          <div key={label} className="library-location-cell">
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
        <MapPin className="h-3 w-3 text-emerald-400" />
        {book.selectedCopyAccession
          ? `Accession: ${book.selectedCopyAccession} · `
          : ''}
        {`Book ID: ${book.bookId || book.id}`}
      </p>
    </section>
  );
}
