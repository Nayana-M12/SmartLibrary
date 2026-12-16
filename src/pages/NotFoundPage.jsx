import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Button } from '../components/ui/Button';

export function NotFoundPage() {
  return (
    <div className="bg-glass-canvas flex min-h-screen flex-col items-center justify-center px-4 text-center text-slate-100">
      <div className="glass-panel flex h-14 w-14 items-center justify-center rounded-2xl text-cyan-300">
        <Compass className="h-6 w-6" />
      </div>
      <h1 className="mt-4 text-2xl font-bold text-white">Page Not Found</h1>
      <p className="mt-2 max-w-md text-sm text-slate-400">
        The route you requested does not exist in the Smart Library Management
        System.
      </p>
      <Link to="/" className="mt-6">
        <Button variant="cyan" icon={ArrowLeft}>
          Return to Welcome Page
        </Button>
      </Link>
    </div>
  );
}
