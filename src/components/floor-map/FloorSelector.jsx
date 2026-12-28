import React from 'react';
import { Layers3 } from 'lucide-react';
import { DEMO_FLOOR_LIST } from './floorLayouts';

export function FloorSelector({ floorId, onSelectFloor, destinationFloorId }) {
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Select floor">
      <span className="mr-1 flex items-center gap-2 text-xs font-medium text-slate-400">
        <Layers3 className="h-4 w-4 text-cyan-300" />
        EXPLORE FLOOR
      </span>
      {DEMO_FLOOR_LIST.map((floor, index) => (
        <button
          key={floor.id}
          type="button"
          aria-pressed={floorId === floor.id}
          onClick={() => onSelectFloor(floor.id)}
          className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
            floorId === floor.id
              ? 'border-cyan-300/50 bg-cyan-400/15 text-cyan-100 shadow-[0_0_18px_rgba(34,211,238,0.1)]'
              : 'border-white/10 bg-slate-950/40 text-slate-400 hover:border-white/25 hover:text-white'
          }`}
        >
          <span className="mr-1.5 text-[10px] opacity-60">0{index}</span>
          {floor.name}
          {destinationFloorId === floor.id && (
            <span className="ml-1.5 text-cyan-300" aria-label="Book destination">
              ·
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
