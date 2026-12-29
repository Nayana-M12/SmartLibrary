import React, { useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import { formatRackCode, formatShelfId } from './navigationGraph';
import { createSelectedCopyBook } from '../../utils/bookCopyNavigation';

export function BookSearch({
  books = [],
  loading = false,
  error = '',
  onSelectBook,
  selectedBook,
}) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const copyEntries = useMemo(
    () =>
      (books || []).flatMap((book) =>
        (book.copyLocations || [])
          .map((copy) => ({
            book,
            copy,
            selectedCopy: createSelectedCopyBook(book, copy),
          }))
          .filter(({ selectedCopy }) => Boolean(selectedCopy)),
      ),
    [books],
  );
  const results = useMemo(() => {
    const searchTerm = query.trim().toLocaleLowerCase();
    if (!searchTerm) return [];

    return copyEntries
      .filter(({ book, copy, selectedCopy }) =>
        [
          book.title,
          book.author,
          book.category,
          book.bookId,
          book.id,
          copy.accession_number,
          copy.id,
          selectedCopy.floor,
          selectedCopy.rack,
          selectedCopy.shelf,
          copy.status,
        ].some((value) =>
          String(value ?? '')
            .toLocaleLowerCase()
            .includes(searchTerm),
        ),
      )
      .slice(0, 6);
  }, [copyEntries, query]);

  const selectCopy = ({ book, copy, selectedCopy }) => {
    onSelectBook(selectedCopy);
    setQuery(`${book.title} · ${copy.accession_number}`);
    setIsOpen(false);
  };

  return (
    <div className="library-search relative z-20">
      <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
        Find a physical copy
      </label>
      <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3 shadow-inner shadow-black/20 focus-within:border-cyan-400/50">
        <Search className="h-4 w-4 shrink-0 text-cyan-300" />
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setIsOpen(false);
            if (event.key === 'Enter' && results[0]) selectCopy(results[0]);
          }}
          placeholder="Search title, author, accession or rack…"
          aria-label="Search physical book copies by title, author, accession or location"
          aria-expanded={isOpen && Boolean(query.trim())}
          className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setIsOpen(false);
            }}
            className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Clear copy search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {isOpen && query.trim() && (
        <div className="absolute left-0 right-0 top-full mt-2 overflow-hidden rounded-xl border border-white/10 bg-slate-950/95 shadow-2xl backdrop-blur-xl">
          {loading ? (
            <p className="px-4 py-4 text-sm text-slate-400">
              Loading live physical-copy inventory…
            </p>
          ) : error ? (
            <p className="px-4 py-4 text-sm text-amber-200">
              Live inventory could not be loaded: {error}
            </p>
          ) : results.length ? (
            results.map((entry) => {
              const { book, copy, selectedCopy } = entry;
              const isSelected =
                String(selectedBook?.selectedCopyId ?? '') ===
                String(copy.id ?? '');
              return (
                <button
                  key={copy.id}
                  type="button"
                  onClick={() => selectCopy(entry)}
                  className={`flex w-full items-center gap-3 border-b border-white/5 px-4 py-3 text-left last:border-0 hover:bg-cyan-400/[0.08] ${
                    isSelected ? 'bg-cyan-400/[0.08]' : ''
                  }`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-300/20 bg-cyan-400/10 text-cyan-200">
                    <BookOpen className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-white">
                      {book.title}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-slate-400">
                      {book.author || 'Author not listed'} · {copy.accession_number} ·{' '}
                      {formatRackCode(selectedCopy.rack)} · {formatShelfId(selectedCopy.shelf)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-[11px] text-cyan-200">
                    {selectedCopy.floor}
                    <br />
                    {copy.status}
                  </span>
                </button>
              );
            })
          ) : (
            <p className="px-4 py-4 text-sm text-slate-400">
              No registered physical copies match “{query}”.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
