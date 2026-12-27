import React, { useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import { LIBRARY_MOCK_BOOKS } from './libraryMockData';

export function BookSearch({ onSelectBook, selectedBook }) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const results = useMemo(() => {
    const searchTerm = query.trim().toLowerCase();
    if (!searchTerm) return [];

    return LIBRARY_MOCK_BOOKS.filter((book) =>
      [
        book.title,
        book.author,
        book.category,
        book.bookId,
        book.id,
        book.section,
      ].some((value) => value.toLowerCase().includes(searchTerm)),
    ).slice(0, 6);
  }, [query]);

  const selectBook = (book) => {
    onSelectBook(book);
    setQuery(book.title);
    setIsOpen(false);
  };

  return (
    <div className="library-search relative z-20">
      <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
        Find a book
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
            if (event.key === 'Enter' && results[0]) selectBook(results[0]);
          }}
          placeholder="Search title, author, category or book ID…"
          aria-label="Search books by title, author, category or book ID"
          aria-expanded={isOpen && results.length > 0}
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
            aria-label="Clear book search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {isOpen && query.trim() && (
        <div className="absolute left-0 right-0 top-full mt-2 overflow-hidden rounded-xl border border-white/10 bg-slate-950/95 shadow-2xl backdrop-blur-xl">
          {results.length ? (
            results.map((book) => (
              <button
                key={book.id}
                type="button"
                onClick={() => selectBook(book)}
                className={`flex w-full items-center gap-3 border-b border-white/5 px-4 py-3 text-left last:border-0 hover:bg-cyan-400/[0.08] ${
                  selectedBook?.id === book.id ? 'bg-cyan-400/[0.08]' : ''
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
                    {book.author} · {book.section} · {book.bookId}
                  </span>
                </span>
                <span className="shrink-0 text-[11px] text-cyan-200">
                  {book.floor}
                </span>
              </button>
            ))
          ) : (
            <p className="px-4 py-4 text-sm text-slate-400">
              No demo books match “{query}”.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
