import React from 'react';
import { Maximize2, Rotate3D, ZoomIn, ZoomOut } from 'lucide-react';

export function LibraryControls({
  onZoomIn,
  onZoomOut,
  onReset,
  onFit,
}) {
  return (
    <div className="library-controls flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/75 p-1.5 shadow-lg backdrop-blur-xl">
      <button
        type="button"
        onClick={onZoomIn}
        title="Zoom in"
        aria-label="Zoom in"
        className="library-control-button"
      >
        <ZoomIn className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={onZoomOut}
        title="Zoom out"
        aria-label="Zoom out"
        className="library-control-button"
      >
        <ZoomOut className="h-4 w-4" />
      </button>
      <span className="mx-0.5 h-5 w-px bg-white/10" />
      <button
        type="button"
        onClick={onFit}
        title="Fit floor to screen"
        aria-label="Fit floor to screen"
        className="library-control-button"
      >
        <Maximize2 className="h-4 w-4" />
      </button>
      <span className="mx-0.5 h-5 w-px bg-white/10" />
      <button
        type="button"
        onClick={onReset}
        title="Reset view"
        aria-label="Reset view"
        className="library-control-button library-reset-button"
      >
        <Rotate3D className="h-4 w-4" />
        <span>Reset view</span>
      </button>
    </div>
  );
}
