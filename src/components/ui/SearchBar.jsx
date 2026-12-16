import React from 'react';
import { Search, X } from 'lucide-react';
import { Button } from './Button';

export function SearchBar({
  value,
  onChange,
  onSearch,
  onClear,
  placeholder = 'Search...',
  showButtons = true,
  className = '',
}) {
  const handleSubmit = (e) => {
    e.preventDefault();
    onSearch?.(value);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`flex flex-wrap items-center gap-2.5 ${className}`}
    >
      <div className="relative flex-1 min-w-[220px]">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cyan-400/80" />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={placeholder}
          className="h-10 w-full rounded-xl border border-white/10 bg-slate-950/75 pl-10 pr-9 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-cyan-400/60 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange?.('');
              onClear?.();
            }}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {showButtons && (
        <div className="flex items-center gap-2">
          <Button type="submit" variant="cyan" size="md" className="h-10">
            Search
          </Button>
          {onClear && (
            <Button
              type="button"
              variant="outline"
              size="md"
              className="h-10"
              onClick={() => {
                onChange?.('');
                onClear();
              }}
            >
              Clear
            </Button>
          )}
        </div>
      )}
    </form>
  );
}
