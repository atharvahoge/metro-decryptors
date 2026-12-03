import type { JourneySessionResponse, StationGraphResponse } from '../types/api';

const LAST_ROUTE_KEY = 'access360_last_route_cache_v1';
const LAST_GRAPH_KEY = 'access360_last_graph_cache_v1';

export interface CachedRouteEntry {
  cachedAt: string;
  session: JourneySessionResponse;
}

export interface CachedGraphEntry {
  cachedAt: string;
  graph: StationGraphResponse;
}

export function saveLastRouteToCache(session: JourneySessionResponse): void {
  try {
    const entry: CachedRouteEntry = {
      cachedAt: new Date().toISOString(),
      session,
    };
    localStorage.setItem(LAST_ROUTE_KEY, JSON.stringify(entry));
  } catch {
    // ignore storage quota failures
  }
}

export function loadLastRouteFromCache(): CachedRouteEntry | null {
  try {
    const raw = localStorage.getItem(LAST_ROUTE_KEY);
    return raw ? (JSON.parse(raw) as CachedRouteEntry) : null;
  } catch {
    return null;
  }
}

export function saveStationGraphToCache(graph: StationGraphResponse): void {
  try {
    const entry: CachedGraphEntry = {
      cachedAt: new Date().toISOString(),
      graph,
    };
    localStorage.setItem(LAST_GRAPH_KEY, JSON.stringify(entry));
  } catch {
    // ignore storage quota failures
  }
}

export function loadStationGraphFromCache(): CachedGraphEntry | null {
  try {
    const raw = localStorage.getItem(LAST_GRAPH_KEY);
    return raw ? (JSON.parse(raw) as CachedGraphEntry) : null;
  } catch {
    return null;
  }
}

