import React, { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Compass,
  Menu,
  MessageSquareWarning,
  Navigation,
  Shield,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { useAppContext } from '../app/AppContext';
import { api } from '../services/api';
import type { SupportedLanguage } from '../types/api';

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    stationId,
    setStationId,
    language,
    setLanguage,
    t,
    isOnline,
    disruptionNotice,
    clearDisruptionNotice,
  } = useAppContext();
  const [mobileOpen, setMobileOpen] = useState(false);

  const stationsQuery = useQuery({
    queryKey: ['stations'],
    queryFn: api.listStations,
    staleTime: 60000,
  });

  const stationOptions = stationsQuery.data?.length
    ? stationsQuery.data
    : [{ id: 'synthetic-demo-station', name: 'ACCESS360 Synthetic Demo Station', is_synthetic_demo: true, disclaimer_text: null }];

  const activeStation = stationsQuery.data?.find((s) => s.id === stationId);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const navItems = [
    { to: '/', label: t.navDashboard, icon: Activity },
    { to: '/plan', label: t.navPlanner, icon: Navigation },
    { to: '/explorer', label: t.navExplorer, icon: Compass },
    { to: '/report', label: t.navReport, icon: MessageSquareWarning },
    { to: '/assistant', label: t.navAssistant, icon: Sparkles },
    { to: '/admin', label: t.navAdmin, icon: Shield },
    { to: '/analytics', label: t.navAnalytics, icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded bg-navy-900 focus:px-4 focus:py-2 focus:text-white"
      >
        {t.skipToContent}
      </a>

      <header className="bg-navy-900 text-white border-b border-navy-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Link
                to="/"
                className="flex items-center gap-2.5 font-bold tracking-tight text-white hover:text-teal-100"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 text-white font-mono text-sm shrink-0">
                  A360
                </span>
                <span className="truncate">
                  <span className="block text-base leading-tight">{t.appName}</span>
                  <span className="hidden sm:block text-[11px] font-normal text-slate-300 truncate">
                    {t.tagline}
                  </span>
                </span>
              </Link>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <label htmlFor="station-select" className="sr-only">
                {t.activeStationLabel}
              </label>
              <select
                id="station-select"
                value={stationId}
                onChange={(e) => setStationId(e.target.value)}
                className="hidden md:block rounded-md bg-navy-800 border border-navy-700 px-2.5 py-1.5 text-xs text-white max-w-[220px]"
              >
                {stationOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <div
                role="group"
                aria-label="Language selection"
                className="flex rounded-md bg-navy-800 p-0.5 border border-navy-700"
              >
                {(['en', 'hi', 'mr'] as SupportedLanguage[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    aria-pressed={language === lang}
                    className={`px-2 py-1 text-xs font-medium rounded ${
                      language === lang
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {lang === 'en' ? 'EN' : lang === 'hi' ? 'हिं' : 'मर'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="lg:hidden rounded-md p-2 text-slate-200 hover:bg-navy-800"
                aria-label={t.toggleNavMenu}
                aria-expanded={mobileOpen}
                aria-controls="mobile-nav-drawer"
                onClick={() => setMobileOpen((v) => !v)}
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1 pb-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-200 hover:bg-navy-800 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {mobileOpen && (
          <nav
            id="mobile-nav-drawer"
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-navy-800 bg-navy-900 px-4 py-3 space-y-2"
          >
            <div className="md:hidden pb-2 border-b border-navy-800">
              <label htmlFor="mobile-station-select" className="block text-[11px] text-slate-300 mb-1">
                {t.activeStationLabel}
              </label>
              <select
                id="mobile-station-select"
                value={stationId}
                onChange={(e) => setStationId(e.target.value)}
                className="w-full rounded-md bg-navy-800 border border-navy-700 px-2.5 py-1.5 text-xs text-white"
              >
                {stationOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${
                      isActive ? 'bg-teal-600 text-white' : 'text-slate-200 hover:bg-navy-800'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        )}
      </header>

      {/* Synthetic Demonstration Disclosure */}
      {(activeStation?.is_synthetic_demo ?? stationId === 'synthetic-demo-station') && (
        <div
          role="note"
          className="bg-amber-50 border-b border-amber-300 px-4 py-2 text-xs sm:text-sm text-amber-950"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
              {activeStation?.disclaimer_text ||
                'SYNTHETIC DEMONSTRATION DATA — NOT A PHYSICALLY SURVEYED PUNE METRO STATION.'}
            </span>
            <span className="rounded bg-amber-200 px-2 py-0.5 text-[11px] font-bold tracking-wide text-amber-950">
              {t.simulatedDataLabel}
            </span>
          </div>
        </div>
      )}

      {/* Offline Mode Warning */}
      {!isOnline && (
        <div
          role="alert"
          className="bg-rose-900 text-white px-4 py-2.5 text-sm font-medium"
        >
          <div className="max-w-7xl mx-auto flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.offlineBannerTitle}</span>
          </div>
        </div>
      )}

      {/* Live Disruption / Graph Revalidation Banner */}
      {disruptionNotice && (
        <div
          role="status"
          aria-live="polite"
          className="bg-teal-700 text-white px-4 py-2.5 text-sm"
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <span className="font-medium">{disruptionNotice}</span>
            <button
              type="button"
              onClick={clearDisruptionNotice}
              className="rounded px-2 py-0.5 text-xs bg-teal-900 hover:bg-navy-900"
            >
              {t.dismiss}
            </button>
          </div>
        </div>
      )}

      <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-xs text-slate-600">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap justify-between gap-2">
          <span>{t.footerTagline}</span>
          <span>{t.footerGuarantee}</span>
        </div>
      </footer>
    </div>
  );
}
