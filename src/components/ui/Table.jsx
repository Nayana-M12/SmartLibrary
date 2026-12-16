import React from 'react';
import { EmptyState } from './EmptyState';

export function DataTable({
  columns = [],
  data = [],
  emptyState,
  onRowClick,
  className = '',
}) {
  return (
    <div className={`overflow-x-auto ${className}`}>
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-white/10 bg-slate-950/50">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 ${
                  col.align === 'right' ? 'text-right' : 'text-left'
                } ${col.headerClassName || ''}`}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5 bg-transparent">
          {data.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>
                {emptyState || (
                  <EmptyState
                    compact
                    title="No records found"
                    description="Connect a backend API to load and display live records in this table."
                  />
                )}
              </td>
            </tr>
          ) : (
            data.map((row, rowIndex) => (
              <tr
                key={row.id || rowIndex}
                onClick={() => onRowClick?.(row)}
                className={
                  onRowClick
                    ? 'cursor-pointer transition-colors hover:bg-white/[0.04]'
                    : 'transition-colors hover:bg-white/[0.02]'
                }
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3 text-slate-200 ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    {col.render ? col.render(row) : row[col.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
