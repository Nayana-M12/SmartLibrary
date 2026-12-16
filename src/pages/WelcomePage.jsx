import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookMarked,
  Compass,
  GraduationCap,
  QrCode,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ThemeToggle } from '../components/ui/ThemeContext';

const SYSTEM_MODULES = [
  {
    icon: Search,
    title: 'Catalog & Copy Tracking',
    description:
      'Unified search across titles, authors, ISBNs, categories, and physical floor/rack/shelf placements.',
    accent: 'text-cyan-300 border-cyan-400/25 bg-cyan-500/15',
  },
  {
    icon: Compass,
    title: 'A* Graph Indoor Navigation',
    description:
      'Automatic book-linked 2D floor plans with shortest walkable corridor routes, rack highlighting, and multi-floor directions.',
    accent: 'text-teal-300 border-teal-400/25 bg-teal-500/15',
  },
  {
    icon: QrCode,
    title: 'QR & Barcode Workflows',
    description:
      'Dedicated librarian interfaces for physical copy IDs, QR/barcode generation, and camera scan screens.',
    accent: 'text-violet-300 border-violet-400/25 bg-violet-500/15',
  },
];

export function WelcomePage() {
  return (
    <div className="bg-glass-canvas flex min-h-screen flex-col text-slate-100">
      {/* Top Bar */}
      <header className="border-b border-white/10 bg-slate-950/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300 shadow-[0_0_16px_rgba(6,182,212,0.2)]">
              <BookMarked className="h-4 w-4" />
            </div>
            <div>
              <span className="block text-sm font-semibold text-white">
                SmartLib University
              </span>
              <span className="block text-[11px] text-slate-400">
                Academic Library Platform
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="cyan" className="hidden sm:inline-flex">
              Frontend Architecture Ready
            </Badge>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Hero */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-12 sm:px-6 lg:py-16">
        <div className="mx-auto max-w-3xl text-center">
          <Badge variant="violet">College Project · Adaptive Dark / Light UI</Badge>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl">
            Smart Library Management and Book Location Assistance System
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-300 sm:text-lg">
            A modern university library platform uniting catalog search,
            circulation workflows, physical copy tracking, and automatic A*
            graph-based 2D indoor floor navigation—ready for future backend
            integration.
          </p>
        </div>

        {/* Portal Selection Cards */}
        <div className="mx-auto mt-10 grid w-full max-w-4xl gap-6 md:grid-cols-2">
          <Card className="flex flex-col justify-between p-6 transition-all duration-200 hover:border-cyan-400/35 sm:p-7">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/15 text-cyan-300">
                <GraduationCap className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-xl font-semibold text-white">
                Student Portal
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Search the library catalog, inspect book availability and shelf
                coordinates, trigger automatic 2D indoor routing via &quot;Find
                This Book&quot;, and track requests and issued books.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link to="/login/student" className="flex-1">
                <Button
                  variant="cyan"
                  size="lg"
                  icon={ArrowRight}
                  iconPosition="right"
                  className="w-full"
                >
                  Student Login
                </Button>
              </Link>
              <Link to="/signup/student">
                <Button variant="outline" size="lg" icon={GraduationCap}>
                  Student Sign Up
                </Button>
              </Link>
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-6 transition-all duration-200 hover:border-violet-400/35 sm:p-7">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-400/30 bg-violet-500/15 text-violet-300">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-xl font-semibold text-white">
                Librarian Portal
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Manage books and physical copies, assign floor/rack/shelf
                placements, handle QR &amp; barcode workflows, process issue and
                return circulation, and review student requests.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/login/librarian" className="block">
                <Button
                  variant="violet"
                  size="lg"
                  icon={ArrowRight}
                  iconPosition="right"
                  className="w-full"
                >
                  Librarian Login
                </Button>
              </Link>
              <Link to="/signup/librarian" className="block">
                <Button variant="outline" size="lg" icon={ShieldCheck}>
                  Librarian Sign Up
                </Button>
              </Link>
            </div>
          </Card>
        </div>

        {/* System Capabilities */}
        <div className="mx-auto mt-12 grid w-full max-w-5xl gap-5 md:grid-cols-3">
          {SYSTEM_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Card key={mod.title} className="p-5">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border ${mod.accent}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-white">
                  {mod.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {mod.description}
                </p>
              </Card>
            );
          })}
        </div>
      </main>

      <footer className="border-t border-white/10 bg-slate-950/60 py-4 text-center text-xs text-slate-400 backdrop-blur-md">
        Smart Library Management and Book Location Assistance System · Frontend
        UI Implementation
      </footer>
    </div>
  );
}
