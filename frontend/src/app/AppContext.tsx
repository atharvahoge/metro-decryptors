import React, { createContext, useContext, useEffect, useState } from 'react';
import { TRANSLATIONS, type TranslationStrings } from '../i18n/translations';
import { api, API_BASE_URL, getStoredAuth, setStoredAuth, type StoredAuthSession } from '../services/api';
import {
  loadLastRouteFromCache,
  saveLastRouteToCache,
} from '../services/offlineCache';
import type {
  IncidentIssueType,
  JourneySessionResponse,
  MobilityProfileConfig,
  MobilityProfileType,
  SupportedLanguage,
} from '../types/api';

export interface AiDraftProfile {
  profileType: MobilityProfileType;
  overrides: Partial<MobilityProfileConfig>;
  summary: string;
}

export interface AiDraftIncident {
  issueType: IncidentIssueType;
  assetHint: string | null;
  description: string;
}

interface AppContextValue {
  stationId: string;
  setStationId: (id: string) => void;
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  t: TranslationStrings;
  isOnline: boolean;
  activeSession: JourneySessionResponse | null;
  setActiveSession: (session: JourneySessionResponse | null) => void;
  disruptionNotice: string | null;
  clearDisruptionNotice: () => void;
  revalidateActiveSession: () => Promise<void>;
  auth: StoredAuthSession | null;
  setAuth: (session: StoredAuthSession | null) => void;
  aiDraftProfile: AiDraftProfile | null;
  setAiDraftProfile: (draft: AiDraftProfile | null) => void;
  aiDraftIncident: AiDraftIncident | null;
  setAiDraftIncident: (draft: AiDraftIncident | null) => void;
  lastCaregiverToken: string | null;
  setLastCaregiverToken: (token: string | null) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [stationId, setStationId] = useState<string>('synthetic-demo-station');
  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [activeSession, setActiveSessionState] = useState<JourneySessionResponse | null>(() => {
    const cached = loadLastRouteFromCache();
    return cached ? cached.session : null;
  });
  const [disruptionNotice, setDisruptionNotice] = useState<string | null>(null);
  const [auth, setAuthState] = useState<StoredAuthSession | null>(() => getStoredAuth());
  const [aiDraftProfile, setAiDraftProfile] = useState<AiDraftProfile | null>(null);
  const [aiDraftIncident, setAiDraftIncident] = useState<AiDraftIncident | null>(null);
  const [lastCaregiverToken, setLastCaregiverToken] = useState<string | null>(null);

  const setAuth = (session: StoredAuthSession | null) => {
    setStoredAuth(session);
    setAuthState(session);
  };

  const setActiveSession = (session: JourneySessionResponse | null) => {
    setActiveSessionState(session);
    if (session) {
      saveLastRouteToCache(session);
    }
  };

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const revalidateActiveSession = async () => {
    if (!activeSession) return;
    try {
      const updated = await api.revalidateJourney(activeSession.session_id);
      setActiveSession(updated);
    } catch {
      // handled in caller / UI
    }
  };

  const activeSessionId = activeSession?.session_id;
  const activeSessionStationId = activeSession?.route.station_id;

  // Subscribe to Server-Sent Events for approved station graph mutations
  useEffect(() => {
    if (!stationId || !isOnline || typeof EventSource === 'undefined') return;
    const url = `${API_BASE_URL}/stations/${encodeURIComponent(stationId)}/events`;
    const es = new EventSource(url);

    const handleGraphUpdated = async (evt: Event) => {
      try {
        const msgEvt = evt as MessageEvent;
        const data = JSON.parse(String(msgEvt.data)) as {
          graph_version: number;
          reason?: string;
          is_simulated?: boolean;
        };
        setDisruptionNotice(
          `${data.is_simulated ? '[SIMULATED] ' : ''}Approved infrastructure update (Graph v${data.graph_version}): ${data.reason || 'Revalidating route...'}`
        );
        if (activeSessionId && activeSessionStationId === stationId) {
          const updated = await api.revalidateJourney(activeSessionId);
          setActiveSession(updated);
        }
      } catch {
        // ignore malformed keepalives
      }
    };

    es.addEventListener('graph_updated', handleGraphUpdated);
    return () => {
      es.removeEventListener('graph_updated', handleGraphUpdated);
      es.close();
    };
  }, [stationId, isOnline, activeSessionId, activeSessionStationId]);

  // Polling fallback every 10s when an active session exists
  useEffect(() => {
    if (!activeSessionId || !isOnline) return;
    const timer = window.setInterval(async () => {
      try {
        const status = await api.getJourneyStatus(activeSessionId);
        if (status.needs_revalidation) {
          setDisruptionNotice(
            `Station graph updated to v${status.current_graph_version}. Route automatically revalidated.`
          );
          const updated = await api.revalidateJourney(activeSessionId);
          setActiveSession(updated);
        }
      } catch {
        // silent network fallback
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [activeSessionId, isOnline]);

  return (
    <AppContext.Provider
      value={{
        stationId,
        setStationId,
        language,
        setLanguage,
        t: TRANSLATIONS[language],
        isOnline,
        activeSession,
        setActiveSession,
        disruptionNotice,
        clearDisruptionNotice: () => setDisruptionNotice(null),
        revalidateActiveSession,
        auth,
        setAuth,
        aiDraftProfile,
        setAiDraftProfile,
        aiDraftIncident,
        setAiDraftIncident,
        lastCaregiverToken,
        setLastCaregiverToken,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used inside AppProvider');
  return ctx;
}
