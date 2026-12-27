import React from 'react';

const LEGEND_ITEMS = [
  { label: 'Start / Entrance', color: 'bg-emerald-500/30 border-emerald-400' },
  { label: 'Librarian Desk', color: 'bg-blue-500/30 border-blue-400' },
  { label: 'Reading Area', color: 'bg-violet-500/25 border-violet-400' },
  { label: 'Stairs & Lift', color: 'bg-teal-500/25 border-teal-400' },
  { label: 'Walkable Corridor', color: 'bg-slate-800 border-cyan-400/40' },
  { label: 'Book Rack', color: 'bg-slate-800 border-slate-500' },
  { label: 'Target Rack', color: 'bg-cyan-500/35 border-cyan-400' },
  { label: 'Target Shelf', color: 'bg-amber-400 border-amber-500' },
  { label: 'Destination Marker', color: 'bg-red-500 border-red-600' },
  { label: 'Walking Route & Direction', isRoute: true },
];

export function MapLegend() {
  return (
    <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 shadow-[0_8px_32px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-xl">
      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        Map Legend
      </h4>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        {LEGEND_ITEMS.map((item) => (
          <div key={item.label} className="flex items-center gap-2">
            {item.isRoute ? (
              <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-cyan-400" />
            ) : (
              <span
                className={`inline-block h-3.5 w-3.5 shrink-0 rounded border ${item.color}`}
              />
            )}
            <span className="text-xs text-slate-300">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
