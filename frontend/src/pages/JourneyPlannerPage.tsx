import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import * as Switch from '@radix-ui/react-switch';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  QrCode,
  RefreshCw,
  Route as RouteIcon,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAppContext } from '../app/AppContext';
import {
  ErrorState,
  LoadingState,
  OfflineLimitationsCard,
} from '../components/QueryStateCard';
import { CombinedStatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';
import { loadLastRouteFromCache } from '../services/offlineCache';
import type {
  JourneyCard,
  MobilityProfileConfig,
  MobilityProfileType,
  RouteAlternative,
} from '../types/api';

export function JourneyPlannerPage() {
  const {
    stationId,
    setStationId,
    t,
    isOnline,
    activeSession,
    setActiveSession,
    aiDraftProfile,
    setAiDraftProfile,
    setLastCaregiverToken,
  } = useAppContext();

  const [searchParams] = useSearchParams();

  const stationsQuery = useQuery({
    queryKey: ['stations'],
    queryFn: api.listStations,
    staleTime: 60000,
  });

  const graphQuery = useQuery({
    queryKey: ['station-graph', stationId],
    queryFn: () => api.getStationGraph(stationId),
  });

  const profilesQuery = useQuery({
    queryKey: ['mobility-profiles'],
    queryFn: api.listProfiles,
    staleTime: 300000,
  });

  const [originId, setOriginId] = useState('node-ent-east');
  const [destId, setDestId] = useState('node-platform-1');
  const [profileType, setProfileType] = useState<MobilityProfileType>('WHEELCHAIR');
  const [requireStepFree, setRequireStepFree] = useState(true);
  const [minWidth, setMinWidth] = useState(0.9);
  const [maxSlope, setMaxSlope] = useState(8.5);
  const [minDoorWidth, setMinDoorWidth] = useState<number>(0.85);
  const [excludePoorSurface, setExcludePoorSurface] = useState(true);
  const [allowUnknown, setAllowUnknown] = useState(false);
  const [allowStale, setAllowStale] = useState(true);
  const [preferResting, setPreferResting] = useState(false);
  const [preferTactile, setPreferTactile] = useState(false);
  const [preferHandrails, setPreferHandrails] = useState(false);
  const [preferWellLit, setPreferWellLit] = useState(false);
  const [preferFewerTransfers, setPreferFewerTransfers] = useState(true);
  const [selectedAltIdx, setSelectedAltIdx] = useState<number>(-1);
  const [createdCard, setCreatedCard] = useState<JourneyCard | null>(null);
  const [cardLabel, setCardLabel] = useState('Station Journey Card');

  const applyPresetConfig = (cfg: MobilityProfileConfig) => {
    setRequireStepFree(cfg.require_step_free);
    setMinWidth(cfg.min_clear_width_m);
    setMaxSlope(cfg.max_slope_percent);
    setMinDoorWidth(cfg.min_door_width_m ?? 0.8);
    setExcludePoorSurface(cfg.exclude_poor_surface);
    setAllowUnknown(cfg.allow_unknown_critical);
    setAllowStale(cfg.allow_stale_assets);
    setPreferResting(cfg.prefer_resting_points);
    setPreferTactile(cfg.prefer_tactile_guidance);
    setPreferHandrails(cfg.prefer_handrails);
    setPreferWellLit(cfg.prefer_well_lit);
    setPreferFewerTransfers(cfg.prefer_fewer_transfers);
  };

  const applyProfilePreset = (next: MobilityProfileType) => {
    setProfileType(next);
    const backendPreset = profilesQuery.data?.presets?.[next];
    if (backendPreset) {
      applyPresetConfig(backendPreset);
      return;
    }
    if (next === 'WHEELCHAIR') {
      setRequireStepFree(true);
      setMinWidth(0.9);
      setMaxSlope(8.5);
      setMinDoorWidth(0.85);
      setExcludePoorSurface(true);
      setPreferResting(false);
      setPreferTactile(false);
      setPreferHandrails(false);
      setPreferWellLit(false);
      setPreferFewerTransfers(true);
    } else if (next === 'STROLLER') {
      setRequireStepFree(true);
      setMinWidth(0.85);
      setMaxSlope(10.0);
      setMinDoorWidth(0.8);
      setExcludePoorSurface(false);
      setPreferResting(false);
      setPreferTactile(false);
      setPreferHandrails(false);
      setPreferWellLit(false);
      setPreferFewerTransfers(true);
    } else if (next === 'ELDERLY') {
      setRequireStepFree(false);
      setMinWidth(0.75);
      setMaxSlope(12.0);
      setExcludePoorSurface(true);
      setPreferResting(true);
      setPreferTactile(false);
      setPreferHandrails(true);
      setPreferWellLit(true);
      setPreferFewerTransfers(true);
    } else if (next === 'LOW_VISION') {
      setRequireStepFree(false);
      setMinWidth(0.8);
      setMaxSlope(12.0);
      setExcludePoorSurface(true);
      setPreferResting(false);
      setPreferTactile(true);
      setPreferHandrails(true);
      setPreferWellLit(true);
      setPreferFewerTransfers(true);
    } else if (next === 'GENERAL') {
      setRequireStepFree(false);
      setMinWidth(0.6);
      setMaxSlope(40.0);
      setExcludePoorSurface(false);
      setPreferResting(false);
      setPreferTactile(false);
      setPreferHandrails(false);
      setPreferWellLit(false);
      setPreferFewerTransfers(false);
    }
  };

  // Apply ?profile=... query param from Dashboard quick-launch
  useEffect(() => {
    const qp = searchParams.get('profile');
    if (
      qp === 'WHEELCHAIR' ||
      qp === 'ELDERLY' ||
      qp === 'LOW_VISION' ||
      qp === 'STROLLER' ||
      qp === 'GENERAL' ||
      qp === 'CUSTOM'
    ) {
      applyProfilePreset(qp);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, profilesQuery.data]);

  // Sync defaults when switching stations
  useEffect(() => {
    const nodes = graphQuery.data?.nodes;
    if (!nodes?.length) return;
    setOriginId((prev) => {
      if (nodes.some((n) => n.id === prev)) return prev;
      return (nodes.find((n) => n.node_type === 'ENTRANCE') || nodes[0]).id;
    });
    setDestId((prev) => {
      if (nodes.some((n) => n.id === prev)) return prev;
      return (nodes.find((n) => n.node_type === 'PLATFORM') || nodes[nodes.length - 1]).id;
    });
  }, [graphQuery.data?.nodes]);

  // Apply AI extracted preferences if user confirmed them
  useEffect(() => {
    if (!aiDraftProfile) return;
    setProfileType(aiDraftProfile.profileType);
    if (aiDraftProfile.overrides.require_step_free !== undefined) {
      setRequireStepFree(aiDraftProfile.overrides.require_step_free);
    }
    if (aiDraftProfile.overrides.min_clear_width_m !== undefined) {
      setMinWidth(aiDraftProfile.overrides.min_clear_width_m);
    }
    if (aiDraftProfile.overrides.max_slope_percent !== undefined) {
      setMaxSlope(aiDraftProfile.overrides.max_slope_percent);
    }
    if (aiDraftProfile.overrides.prefer_resting_points !== undefined) {
      setPreferResting(aiDraftProfile.overrides.prefer_resting_points);
    }
    if (aiDraftProfile.overrides.prefer_tactile_guidance !== undefined) {
      setPreferTactile(aiDraftProfile.overrides.prefer_tactile_guidance);
    }
    if (aiDraftProfile.overrides.prefer_handrails !== undefined) {
      setPreferHandrails(aiDraftProfile.overrides.prefer_handrails);
    }
    if (aiDraftProfile.overrides.prefer_well_lit !== undefined) {
      setPreferWellLit(aiDraftProfile.overrides.prefer_well_lit);
    }
    if (aiDraftProfile.overrides.prefer_fewer_transfers !== undefined) {
      setPreferFewerTransfers(aiDraftProfile.overrides.prefer_fewer_transfers);
    }
  }, [aiDraftProfile]);

  const planMutation = useMutation({
    mutationFn: () =>
      api.planJourney({
        station_id: stationId,
        origin_node_id: originId,
        destination_node_id: destId,
        profile_type: profileType,
        custom_overrides: {
          require_step_free: requireStepFree,
          min_clear_width_m: minWidth,
          max_slope_percent: maxSlope,
          min_door_width_m: requireStepFree ? minDoorWidth : null,
          exclude_poor_surface: excludePoorSurface,
          allow_unknown_critical: allowUnknown,
          allow_stale_assets: allowStale,
          prefer_resting_points: preferResting,
          prefer_tactile_guidance: preferTactile,
          prefer_handrails: preferHandrails,
          prefer_well_lit: preferWellLit,
          prefer_fewer_transfers: preferFewerTransfers,
        },
      }),
    onSuccess: (data) => {
      setActiveSession(data);
      setSelectedAltIdx(-1);
      setCreatedCard(null);
      setAiDraftProfile(null);
    },
  });

  const revalidateMutation = useMutation({
    mutationFn: (sessionId: string) => api.revalidateJourney(sessionId),
    onSuccess: (data) => {
      setActiveSession(data);
      setSelectedAltIdx(-1);
    },
  });

  const cardMutation = useMutation({
    mutationFn: () =>
      api.createCaregiverCard(activeSession!.session_id, cardLabel),
    onSuccess: (card) => {
      setCreatedCard(card);
      setLastCaregiverToken(card.token);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    planMutation.mutate();
  };

  const cachedEntry = !isOnline ? loadLastRouteFromCache() : null;
  const cachedFallback = cachedEntry?.session ?? null;
  const displayedSession = activeSession || cachedFallback;
  const route = displayedSession?.route;
  const displayedPath: RouteAlternative | null =
    route && selectedAltIdx >= 0 && route.alternatives[selectedAltIdx]
      ? route.alternatives[selectedAltIdx]
      : route?.primary_route || null;

  const nodes = graphQuery.data?.nodes || [];
  const nodeNameMap = new Map(nodes.map((n) => [n.id, n.display_name]));
  const shareUrl = createdCard
    ? `${window.location.origin}/caregiver/${createdCard.token}`
    : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-navy-900">{t.navPlanner}</h1>
          <p className="text-xs sm:text-sm text-slate-600">{t.plannerSubtitle}</p>
        </div>
        {displayedSession && (
          <button
            type="button"
            disabled={!isOnline || revalidateMutation.isPending}
            onClick={() => revalidateMutation.mutate(displayedSession.session_id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Revalidate (v{displayedSession.graph_version})
          </button>
        )}
      </div>

      {aiDraftProfile && (
        <div
          role="status"
          className="rounded-xl border border-teal-300 bg-teal-50 p-3 text-sm text-teal-950"
        >
          <strong>AI-Extracted Preferences Loaded for Review:</strong> {aiDraftProfile.summary} —
          Verify constraints below and click <strong>{t.planAccessibleRoute}</strong>.
        </div>
      )}

      {graphQuery.isError && (
        <ErrorState
          message={`Unable to load station nodes: ${(graphQuery.error as Error).message}`}
          onRetry={() => graphQuery.refetch()}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Panel */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
        >
          <div>
            <label htmlFor="planner-station-select" className="block text-xs font-semibold text-slate-700 mb-1">
              {t.activeStationLabel}
            </label>
            <select
              id="planner-station-select"
              value={stationId}
              onChange={(e) => setStationId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {(stationsQuery.data?.length
                ? stationsQuery.data
                : [{ id: 'synthetic-demo-station', name: 'WayScout Synthetic Demo Station' }]
              ).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="origin-select" className="block text-xs font-semibold text-slate-700 mb-1">
              {t.originLabel}
            </label>
            <select
              id="origin-select"
              value={originId}
              onChange={(e) => setOriginId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.display_name} ({n.node_type})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="dest-select" className="block text-xs font-semibold text-slate-700 mb-1">
              {t.destinationLabel}
            </label>
            <select
              id="dest-select"
              value={destId}
              onChange={(e) => setDestId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.display_name} ({n.node_type})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="profile-select" className="block text-xs font-semibold text-slate-700 mb-1">
              {t.mobilityProfileLabel}
            </label>
            <select
              id="profile-select"
              value={profileType}
              onChange={(e) => applyProfilePreset(e.target.value as MobilityProfileType)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
            >
              <option value="WHEELCHAIR">{t.profileWheelchair}</option>
              <option value="ELDERLY">{t.profileElderly}</option>
              <option value="LOW_VISION">{t.profileLowVision}</option>
              <option value="STROLLER">{t.profileStroller}</option>
              <option value="GENERAL">{t.profileGeneral}</option>
              <option value="CUSTOM">{t.profileCustom}</option>
            </select>
          </div>

          <fieldset className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-3">
            <legend className="px-1 text-xs font-bold text-navy-900">
              {t.hardConstraintsTitle}
            </legend>

            <div className="flex items-center justify-between gap-2">
              <label htmlFor="step-free-switch" className="text-xs text-slate-700 font-medium">
                {t.requireStepFree}
              </label>
              <Switch.Root
                id="step-free-switch"
                checked={requireStepFree}
                onCheckedChange={setRequireStepFree}
                className="w-10 h-5 bg-slate-300 rounded-full relative data-[state=checked]:bg-teal-600 transition-colors shrink-0"
              >
                <Switch.Thumb className="block w-4 h-4 bg-white rounded-full transition-transform translate-x-0.5 data-[state=checked]:translate-x-5" />
              </Switch.Root>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="min-width-input" className="block text-[11px] font-medium text-slate-600">
                  Min Width (m)
                </label>
                <input
                  id="min-width-input"
                  type="number"
                  step="0.05"
                  min="0.4"
                  max="5.0"
                  value={minWidth}
                  onChange={(e) => setMinWidth(Number(e.target.value))}
                  className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                />
              </div>
              <div>
                <label htmlFor="max-slope-input" className="block text-[11px] font-medium text-slate-600">
                  Max Slope (%)
                </label>
                <input
                  id="max-slope-input"
                  type="number"
                  step="0.5"
                  min="0"
                  max="50"
                  value={maxSlope}
                  onChange={(e) => setMaxSlope(Number(e.target.value))}
                  className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                />
              </div>
              <div>
                <label htmlFor="min-door-input" className="block text-[11px] font-medium text-slate-600">
                  Door (m)
                </label>
                <input
                  id="min-door-input"
                  type="number"
                  step="0.05"
                  min="0.4"
                  max="5.0"
                  value={minDoorWidth}
                  onChange={(e) => setMinDoorWidth(Number(e.target.value))}
                  className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={excludePoorSurface}
                onChange={(e) => setExcludePoorSurface(e.target.checked)}
              />
              <span>Exclude poor or hazardous surfaces</span>
            </label>
          </fieldset>

          <fieldset className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
            <legend className="px-1 text-xs font-bold text-navy-900">
              {t.routingModeLabel}
            </legend>
            <label className="flex items-start gap-2 text-xs text-slate-700">
              <input
                type="radio"
                name="uncertainty-mode"
                checked={!allowUnknown}
                onChange={() => setAllowUnknown(false)}
                className="mt-0.5"
              />
              <span>{t.routingModeStrict}</span>
            </label>
            <label className="flex items-start gap-2 text-xs text-slate-700">
              <input
                type="radio"
                name="uncertainty-mode"
                checked={allowUnknown}
                onChange={() => setAllowUnknown(true)}
                className="mt-0.5"
              />
              <span>{t.routingModeUncertain}</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 pt-1 border-t border-slate-200">
              <input
                type="checkbox"
                checked={allowStale}
                onChange={(e) => setAllowStale(e.target.checked)}
              />
              <span>Allow stale-TTL assets with warning</span>
            </label>
          </fieldset>

          <fieldset className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5">
            <legend className="px-1 text-xs font-bold text-navy-900">
              {t.softPreferencesTitle}
            </legend>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={preferResting}
                onChange={(e) => setPreferResting(e.target.checked)}
              />
              <span>Prefer pathways with resting points</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={preferTactile}
                onChange={(e) => setPreferTactile(e.target.checked)}
              />
              <span>Prefer tactile &amp; audible guidance</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={preferHandrails}
                onChange={(e) => setPreferHandrails(e.target.checked)}
              />
              <span>Prefer handrails</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={preferWellLit}
                onChange={(e) => setPreferWellLit(e.target.checked)}
              />
              <span>Prefer well-lit corridors</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={preferFewerTransfers}
                onChange={(e) => setPreferFewerTransfers(e.target.checked)}
              />
              <span>Prefer fewer floor/lift transfers</span>
            </label>
          </fieldset>

          <button
            type="submit"
            disabled={!isOnline || planMutation.isPending || nodes.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 hover:bg-teal-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            <RouteIcon className="h-4 w-4" aria-hidden="true" />
            {planMutation.isPending ? 'Computing Route…' : t.planAccessibleRoute}
          </button>

          {planMutation.isError && (
            <ErrorState message={(planMutation.error as Error).message} />
          )}
          {revalidateMutation.isError && (
            <ErrorState message={(revalidateMutation.error as Error).message} />
          )}
        </form>

        {/* Results Panel */}
        <div className="lg:col-span-8 space-y-4">
          {!isOnline && cachedEntry && (
            <OfflineLimitationsCard
              cachedAt={cachedEntry.cachedAt}
              calculatedAt={cachedEntry.session.route.calculated_at}
              graphVersion={cachedEntry.session.graph_version}
            />
          )}

          {graphQuery.isLoading && !route && (
            <LoadingState message="Loading station nodes and mobility profiles…" />
          )}

          {!route && !graphQuery.isLoading && (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              Select an origin, destination, and mobility profile, then click{' '}
              <strong>{t.planAccessibleRoute}</strong> to compute a verified station journey.
            </div>
          )}

          {route && (
            <>
              {/* Outcome Banner */}
              <div
                role="status"
                aria-live="polite"
                className={`rounded-xl border p-5 ${
                  route.outcome === 'NO_VERIFIED_ACCESSIBLE_ROUTE'
                    ? 'border-rose-300 bg-rose-50 text-rose-950'
                    : route.outcome === 'ACCESSIBLE_WITH_UNCERTAINTY'
                    ? 'border-amber-300 bg-amber-50 text-amber-950'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-950'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {route.outcome === 'NO_VERIFIED_ACCESSIBLE_ROUTE' ? (
                      <XCircle className="h-6 w-6 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : route.outcome === 'ACCESSIBLE_WITH_UNCERTAINTY' ? (
                      <AlertTriangle className="h-6 w-6 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-6 w-6 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <div>
                      <h2 className="text-lg font-bold">
                        {route.outcome === 'NO_VERIFIED_ACCESSIBLE_ROUTE'
                          ? t.noRouteTitle
                          : route.outcome === 'ACCESSIBLE_WITH_UNCERTAINTY'
                          ? t.uncertainRouteTitle
                          : t.verifiedRouteTitle}
                      </h2>
                      <div className="text-xs font-medium mt-0.5">
                        Profile: <strong>{route.profile_applied.profile_type}</strong> •{' '}
                        Origin: <strong>{nodeNameMap.get(route.origin_node_id) || route.origin_node_id}</strong> •{' '}
                        Destination:{' '}
                        <strong>{nodeNameMap.get(route.destination_node_id) || route.destination_node_id}</strong>
                      </div>
                      <p className="text-xs sm:text-sm mt-1">{route.why_selected}</p>
                    </div>
                  </div>
                  <div className="text-xs font-mono bg-white/80 rounded px-2.5 py-1 border border-slate-300">
                    Graph v{route.graph_version} • {route.latency_ms} ms
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <span className="rounded bg-white/90 px-2.5 py-1 border border-slate-300">
                    Verified items: <strong>{route.verified_infrastructure_count}</strong>
                  </span>
                  <span className="rounded bg-white/90 px-2.5 py-1 border border-slate-300">
                    Stale items: <strong>{route.stale_infrastructure_count}</strong>
                  </span>
                  <span className="rounded bg-white/90 px-2.5 py-1 border border-slate-300">
                    Unknown/Unverified: <strong>{route.unknown_infrastructure_count}</strong>
                  </span>
                  <span className="rounded bg-white/90 px-2.5 py-1 border border-slate-300">
                    Reported disruptions: <strong>{route.reported_disruptions.length}</strong>
                  </span>
                  <span className="rounded bg-white/90 px-2.5 py-1 border border-slate-300">
                    Calculated:{' '}
                    <strong className="font-mono">
                      {new Date(route.calculated_at).toLocaleTimeString()}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Explicit No-Route Diagnostic */}
              {route.blocking_diagnostic && (
                <div className="rounded-xl border border-rose-200 bg-white p-5 space-y-3 shadow-sm">
                  <h3 className="text-base font-bold text-rose-900 flex items-center gap-2">
                    <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                    {t.noRouteBlockingTitle}
                  </h3>
                  {route.blocking_diagnostic.blocking_assets.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold text-slate-700 mb-1">
                        Confirmed Unavailable Facilities:
                      </div>
                      <ul className="list-disc pl-5 text-sm text-rose-900 space-y-0.5">
                        {route.blocking_diagnostic.blocking_assets.map((b) => (
                          <li key={b.asset_id}>
                            <strong>{b.name}</strong> ({b.facility_type}) — {b.operational_status}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {route.blocking_diagnostic.failed_constraints.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold text-slate-700 mb-1">
                        Failed Accessibility Constraints on Remaining Pathways:
                      </div>
                      <ul className="list-disc pl-5 text-xs text-slate-700 space-y-0.5 font-mono">
                        {route.blocking_diagnostic.failed_constraints.map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {route.blocking_diagnostic.unknown_information.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold text-amber-900 mb-1">
                        {t.noRouteUnknownInfo}:
                      </div>
                      <ul className="list-disc pl-5 text-xs text-amber-900 space-y-0.5 font-mono">
                        {route.blocking_diagnostic.unknown_information.map((u, idx) => (
                          <li key={idx}>{u}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {route.blocking_diagnostic.assistance_guidance && (
                    <div className="rounded-lg bg-slate-100 border border-slate-300 p-3 text-xs text-slate-800">
                      <strong>{t.noRouteAssistanceTitle}:</strong>{' '}
                      {route.blocking_diagnostic.assistance_guidance}
                    </div>
                  )}
                </div>
              )}

              {/* Route Alternatives Selector & Steps */}
              {displayedPath && (
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedAltIdx(-1)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                          selectedAltIdx === -1
                            ? 'bg-navy-900 text-white border-navy-900'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        Primary Route ({route.primary_route?.total_distance_m ?? '?'}m)
                      </button>
                      {route.alternatives.map((alt, idx) => (
                        <button
                          key={alt.rank}
                          type="button"
                          onClick={() => setSelectedAltIdx(idx)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                            selectedAltIdx === idx
                              ? 'bg-navy-900 text-white border-navy-900'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          Alternative #{idx + 1} ({alt.total_distance_m ?? '?'}m)
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs text-slate-600 font-mono">
                        Distance: {displayedPath.total_distance_m ?? 'Unknown'}m
                        {displayedPath.estimated_effort_minutes !== null &&
                          ` • Est. ${displayedPath.estimated_effort_minutes} min`}
                      </span>
                      <Link
                        to="/explorer"
                        className="inline-flex items-center gap-1 rounded border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-900 hover:bg-teal-100"
                      >
                        <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.inspectOnMap}
                      </Link>
                    </div>
                  </div>

                  {selectedAltIdx >= 0 && (
                    <div className="rounded-lg bg-sky-50 border border-sky-200 px-3 py-2 text-xs text-sky-950">
                      <strong>Alternative Tradeoff:</strong> {displayedPath.tradeoff_summary}
                    </div>
                  )}

                  {displayedPath.warnings.length > 0 && (
                    <div className="rounded-lg bg-orange-50 border border-orange-300 p-3 text-xs text-orange-950 space-y-1">
                      <strong>Route Warnings:</strong>
                      <ul className="list-disc pl-4">
                        {displayedPath.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Step-by-step Pathway */}
                  <ol className="space-y-2.5">
                    {displayedPath.steps.map((step, idx) => (
                      <li
                        key={`${step.edge_id}-${idx}`}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold text-navy-900">
                            {idx + 1}. {step.from_node_name} → {step.to_node_name}
                          </div>
                          {step.asset_combined_status && (
                            <CombinedStatusBadge status={step.asset_combined_status} />
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-600 font-mono">
                          <span>Dist: {step.distance_m ?? 'Unknown'}m</span>
                          <span>Width: {step.clear_width_m ?? 'Unknown'}m</span>
                          <span>Slope: {step.slope_percent ?? 'Unknown'}%</span>
                          <span>
                            Step-free:{' '}
                            {step.is_step_free === null
                              ? 'Unknown'
                              : step.is_step_free
                              ? 'Yes'
                              : 'No'}
                          </span>
                          {step.facility_name && <span>Facility: {step.facility_name}</span>}
                          {step.has_tactile_guidance && <span>Tactile: Yes</span>}
                        </div>
                        {step.landmark_instructions && (
                          <div className="mt-1 text-xs text-teal-800">
                            Guidance: {step.landmark_instructions}
                          </div>
                        )}
                        {step.step_warnings.length > 0 && (
                          <div className="mt-1 text-xs text-orange-800 font-medium">
                            {step.step_warnings.join(' ')}
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>

                  {/* Explainable Cost Breakdown */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <h3 className="text-xs font-bold text-navy-900 mb-2">
                      {t.costBreakdownTitle}
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                      <div>Distance: {displayedPath.cost_breakdown.distance_cost}</div>
                      <div>Slope: {displayedPath.cost_breakdown.slope_penalty}</div>
                      <div>Surface: {displayedPath.cost_breakdown.surface_penalty}</div>
                      <div>Transfers: {displayedPath.cost_breakdown.transfer_penalty}</div>
                      <div>Stairs: {displayedPath.cost_breakdown.stair_penalty}</div>
                      <div>Uncertainty: {displayedPath.cost_breakdown.uncertainty_penalty}</div>
                      <div>Guidance: {displayedPath.cost_breakdown.guidance_penalty}</div>
                      <div>Rest Bonus: -{displayedPath.cost_breakdown.resting_bonus_applied}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Dedicated "Why This Route?" Transparency Section */}
              <section
                aria-labelledby="why-route-heading"
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
              >
                <h3 id="why-route-heading" className="text-sm font-bold text-navy-900">
                  {t.whyThisRouteTitle}
                </h3>
                <p className="text-xs sm:text-sm text-slate-700">{route.why_selected}</p>

                {route.facilities_used.length > 0 && (
                  <div className="text-xs">
                    <span className="font-semibold text-slate-700">{t.facilitiesUsedLabel}: </span>
                    <span className="font-mono text-navy-900">
                      {route.facilities_used.join(' • ')}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="font-semibold text-navy-900 mb-1">
                      Constraints Enforced ({route.constraints_applied.length})
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-700 font-mono">
                      {route.constraints_applied.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="font-semibold text-navy-900 mb-1">
                      Important Warnings &amp; Limitations
                    </div>
                    {route.limitations.length === 0 && route.reported_disruptions.length === 0 ? (
                      <p className="text-slate-600">No active limitations or reported disruptions on selected route.</p>
                    ) : (
                      <ul className="list-disc pl-4 space-y-0.5 text-amber-900">
                        {route.reported_disruptions.map((d, i) => (
                          <li key={`rep-${i}`}>Reported disruption: {d}</li>
                        ))}
                        {route.limitations.map((lim, i) => (
                          <li key={`lim-${i}`}>{lim}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {route.excluded_edges.length > 0 && (
                  <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <summary className="cursor-pointer font-semibold text-navy-900">
                      {t.excludedPathwaysTitle} ({route.excluded_edges.length})
                    </summary>
                    <ul className="mt-2 space-y-1.5 font-mono text-slate-700">
                      {route.excluded_edges.map((ex) => (
                        <li key={ex.edge_id}>
                          <strong>{ex.edge_id}</strong> ({ex.source_node_id} → {ex.target_node_id}):{' '}
                          {ex.reasons.join('; ')}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </section>

              {/* Caregiver Card Generator */}
              {displayedSession && isOnline && (
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-navy-900 flex items-center gap-1.5">
                        <QrCode className="h-4 w-4 text-teal-600" aria-hidden="true" />
                        {t.caregiverCardTitle}
                      </h3>
                      <p className="text-xs text-slate-600">
                        Generates a live token link that automatically revalidates against the latest station graph when opened by a caregiver.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        aria-label="Caregiver card label"
                        value={cardLabel}
                        onChange={(e) => setCardLabel(e.target.value)}
                        className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => cardMutation.mutate()}
                        disabled={cardMutation.isPending}
                        className="rounded-lg bg-navy-900 hover:bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        {t.generateShareCard}
                      </button>
                    </div>
                  </div>

                  {cardMutation.isError && (
                    <ErrorState message={(cardMutation.error as Error).message} />
                  )}

                  {createdCard && (
                    <div className="rounded-lg border border-teal-200 bg-teal-50 p-4 flex flex-wrap items-center gap-5">
                      <div className="bg-white p-2 rounded border border-slate-200">
                        <QRCodeSVG value={shareUrl} size={112} />
                      </div>
                      <div className="space-y-1.5 text-xs">
                        <div className="font-bold text-navy-900">{createdCard.label}</div>
                        <div>
                          Shareable Link:{' '}
                          <a
                            href={`/caregiver/${createdCard.token}`}
                            className="font-mono text-teal-800 underline break-all"
                          >
                            {shareUrl}
                          </a>
                        </div>
                        <div className="text-slate-600">
                          Token expires:{' '}
                          {createdCard.expires_at
                            ? new Date(createdCard.expires_at).toLocaleString()
                            : '24h'}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
