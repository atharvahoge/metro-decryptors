import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Mic, MicOff, Sparkles, Upload } from 'lucide-react';
import { useAppContext } from '../app/AppContext';
import { ErrorState, LoadingState } from '../components/QueryStateCard';
import { api } from '../services/api';
import type { IncidentIssueType } from '../types/api';

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function IncidentReportPage() {
  const { stationId, language, t, isOnline, aiDraftIncident, setAiDraftIncident } = useAppContext();
  const queryClient = useQueryClient();

  const graphQuery = useQuery({
    queryKey: ['station-graph', stationId],
    queryFn: () => api.getStationGraph(stationId),
  });

  const incidentsQuery = useQuery({
    queryKey: ['public-incidents', stationId],
    queryFn: () => api.listPublicIncidents(stationId),
  });

  const aiStatusQuery = useQuery({
    queryKey: ['ai-status'],
    queryFn: api.aiStatus,
    staleTime: 60000,
  });

  const [assetId, setAssetId] = useState('asset-lift-a');
  const [issueType, setIssueType] = useState<IncidentIssueType>('LIFT_NOT_FUNCTIONING');
  const [description, setDescription] = useState('');
  const [observedAtLocal, setObservedAtLocal] = useState(() => toLocalDateTimeInput(new Date()));
  const [reporterId, setReporterId] = useState('commuter-demo');
  const [evidenceFileId, setEvidenceFileId] = useState<string | undefined>(undefined);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [speechActive, setSpeechActive] = useState(false);
  const [speechNote, setSpeechNote] = useState<string | null>(null);

  // Sync asset selection when station changes
  useEffect(() => {
    const assets = graphQuery.data?.assets;
    if (!assets?.length) return;
    setAssetId((prev) => (assets.some((a) => a.id === prev) ? prev : assets[0].id));
  }, [graphQuery.data?.assets]);

  // Apply AI-parsed voice draft if user confirmed it on AI Assistant page
  useEffect(() => {
    if (!aiDraftIncident) return;
    setIssueType(aiDraftIncident.issueType);
    setDescription(aiDraftIncident.description);
    if (aiDraftIncident.assetHint && graphQuery.data?.assets) {
      const hint = aiDraftIncident.assetHint.toLowerCase();
      const matched = graphQuery.data.assets.find(
        (a) => a.name.toLowerCase().includes(hint) || a.id.toLowerCase().includes(hint)
      );
      if (matched) setAssetId(matched.id);
    }
    setAiDraftIncident(null);
  }, [aiDraftIncident, graphQuery.data?.assets, setAiDraftIncident]);

  const SpeechCtor =
    typeof window !== 'undefined'
      ? (window as unknown as {
          SpeechRecognition?: new () => BrowserSpeechRecognition;
          webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
        }).SpeechRecognition ||
        (window as unknown as {
          webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
        }).webkitSpeechRecognition
      : undefined;

  const startVoiceCapture = () => {
    if (!SpeechCtor) {
      setSpeechNote(
        'Browser speech recognition is unavailable in this browser. Please type your observation manually below.'
      );
      return;
    }
    try {
      const rec = new SpeechCtor();
      rec.lang = language === 'hi' ? 'hi-IN' : language === 'mr' ? 'mr-IN' : 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setSpeechActive(true);
      setSpeechNote('Listening… speak clearly about the facility issue.');
      rec.onresult = (evt) => {
        const transcript = evt.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setDescription((prev) => (prev ? `${prev} ${transcript}` : transcript));
          setSpeechNote(`Captured transcript (editable below): "${transcript}"`);
        }
      };
      rec.onerror = (evt) => {
        setSpeechNote(`Voice capture unavailable (${evt.error}). Manual input works normally.`);
        setSpeechActive(false);
      };
      rec.onend = () => setSpeechActive(false);
      rec.start();
    } catch {
      setSpeechActive(false);
      setSpeechNote('Could not start microphone recognition. Use manual text input below.');
    }
  };

  const aiParseMutation = useMutation({
    mutationFn: () => api.aiParseVoiceReport(description, language),
    onSuccess: (parsed) => {
      setIssueType(parsed.suggested_issue_type);
      setDescription(parsed.cleaned_description);
      if (parsed.suggested_asset_hint && graphQuery.data?.assets) {
        const hint = parsed.suggested_asset_hint.toLowerCase();
        const match = graphQuery.data.assets.find(
          (a) => a.name.toLowerCase().includes(hint) || a.id.toLowerCase().includes(hint)
        );
        if (match) setAssetId(match.id);
      }
      setSpeechNote(
        `AI suggestion applied for your review (${parsed.suggested_issue_type}). Please verify all fields before submitting.`
      );
    },
  });

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadStatus('Uploading evidence image…');
    try {
      const uploaded = await api.uploadEvidence(file, stationId);
      setEvidenceFileId(uploaded.id);
      setUploadStatus(`Uploaded safely: ${uploaded.original_filename} (${uploaded.id})`);
    } catch (err) {
      setUploadStatus(null);
      setUploadError(`Upload error: ${(err as Error).message}`);
    }
  };

  const submitMutation = useMutation({
    mutationFn: () =>
      api.submitIncident({
        station_id: stationId,
        asset_id: assetId,
        issue_type: issueType,
        description,
        reporter_id: reporterId.trim() || undefined,
        observed_at: observedAtLocal ? new Date(observedAtLocal).toISOString() : undefined,
        evidence_file_id: evidenceFileId,
        is_simulated: graphQuery.data?.station.is_synthetic_demo ?? false,
      }),
    onSuccess: () => {
      setDescription('');
      setEvidenceFileId(undefined);
      setUploadStatus(null);
      setUploadError(null);
      queryClient.invalidateQueries({ queryKey: ['public-incidents', stationId] });
      queryClient.invalidateQueries({ queryKey: ['station-graph', stationId] });
    },
  });

  const assets = graphQuery.data?.assets || [];
  const lifecycleStates = [
    'SUBMITTED',
    'DUPLICATE_FLAGGED',
    'CORROBORATED',
    'IN_REVIEW',
    'APPROVED',
    'REJECTED',
    'RESOLVED',
    'EXPIRED',
  ];

  return (
    <div className="space-y-6">
      {graphQuery.isError && (
        <ErrorState
          message={`Unable to load station assets: ${(graphQuery.error as Error).message}`}
          onRetry={() => graphQuery.refetch()}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div>
            <h1 className="text-xl font-bold text-navy-900">{t.submitIncident}</h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">{t.incidentSubtitle}</p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitMutation.mutate();
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor="inc-asset" className="block text-xs font-semibold text-slate-700 mb-1">
                Infrastructure Asset
              </label>
              <select
                id="inc-asset"
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.facility_type} — {a.combined_status})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="inc-type" className="block text-xs font-semibold text-slate-700 mb-1">
                  Issue Type
                </label>
                <select
                  id="inc-type"
                  value={issueType}
                  onChange={(e) => setIssueType(e.target.value as IncidentIssueType)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="LIFT_NOT_FUNCTIONING">Lift not functioning</option>
                  <option value="RAMP_BLOCKED">Ramp blocked</option>
                  <option value="PATHWAY_OBSTRUCTION">Pathway obstruction</option>
                  <option value="BROKEN_SURFACE">Broken surface</option>
                  <option value="ACCESS_GATE_OBSTRUCTION">Access gate obstruction</option>
                  <option value="SIGNAGE_ISSUE">Signage issue</option>
                  <option value="LIFT_OPERATIONAL">
                    Lift operational (conflicting restoration report)
                  </option>
                  <option value="OTHER_ACCESSIBILITY_ISSUE">Other accessibility issue</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="inc-observed-at"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {t.incidentObservedAtLabel}
                </label>
                <input
                  id="inc-observed-at"
                  type="datetime-local"
                  value={observedAtLocal}
                  onChange={(e) => setObservedAtLocal(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label htmlFor="inc-desc" className="block text-xs font-semibold text-slate-700">
                  Description (Observed Condition)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={startVoiceCapture}
                    className="inline-flex items-center gap-1 rounded border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-900 hover:bg-teal-100"
                  >
                    {speechActive ? (
                      <MicOff className="h-3.5 w-3.5" />
                    ) : (
                      <Mic className="h-3.5 w-3.5" />
                    )}
                    {speechActive ? t.incidentVoiceListening : t.incidentVoiceBtn}
                  </button>
                  {aiStatusQuery.data?.ai_available && (
                    <button
                      type="button"
                      disabled={description.trim().length < 3 || aiParseMutation.isPending}
                      onClick={() => aiParseMutation.mutate()}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-navy-900 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                      {t.incidentAiParseBtn}
                    </button>
                  )}
                </div>
              </div>
              {speechNote && (
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 mb-2">
                  {speechNote}
                </p>
              )}
              {aiParseMutation.isError && (
                <div className="mb-2">
                  <ErrorState message={(aiParseMutation.error as Error).message} />
                </div>
              )}
              <textarea
                id="inc-desc"
                required
                minLength={5}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the exact barrier or facility outage observed..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="inc-reporter"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Reporter Session ID (for independent corroboration)
                </label>
                <input
                  id="inc-reporter"
                  type="text"
                  value={reporterId}
                  onChange={(e) => setReporterId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                />
              </div>

              <div>
                <label htmlFor="inc-photo" className="block text-xs font-semibold text-slate-700 mb-1">
                  Optional Evidence Photo (JPG/PNG/WebP, max 5MB)
                </label>
                <label
                  htmlFor="inc-photo"
                  className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-xs cursor-pointer hover:bg-slate-100"
                >
                  <Upload className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                  <span>Choose photograph</span>
                  <input
                    id="inc-photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {uploadStatus && (
              <div className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded px-3 py-1.5">
                {uploadStatus}
              </div>
            )}
            {uploadError && <ErrorState message={uploadError} />}

            <button
              type="submit"
              disabled={!isOnline || submitMutation.isPending || assets.length === 0}
              className="w-full rounded-lg bg-navy-900 hover:bg-navy-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {submitMutation.isPending ? 'Submitting Report…' : t.submitIncident}
            </button>

            {submitMutation.isSuccess && (
              <div
                role="status"
                className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950 flex items-start gap-2"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong>Report Recorded ({submitMutation.data.id})</strong> — Status:{' '}
                  <span className="font-mono">{submitMutation.data.status}</span>. Pending admin
                  verification before altering confirmed station routing.
                </div>
              </div>
            )}

            {submitMutation.isError && (
              <ErrorState message={(submitMutation.error as Error).message} />
            )}
          </form>
        </section>

        <section className="lg:col-span-6 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
            <h2 className="text-sm font-bold text-navy-900">{t.incidentLifecycleTitle}</h2>
            <div className="flex flex-wrap gap-1.5">
              {lifecycleStates.map((st) => (
                <span
                  key={st}
                  className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-mono text-slate-700"
                >
                  {st}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-navy-900">{t.incidentLogTitle}</h2>
            {incidentsQuery.isLoading ? (
              <LoadingState message="Loading reports…" />
            ) : incidentsQuery.isError ? (
              <ErrorState
                message={(incidentsQuery.error as Error).message}
                onRetry={() => incidentsQuery.refetch()}
              />
            ) : incidentsQuery.data?.length ? (
              <ul className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {incidentsQuery.data.map((inc) => (
                  <li
                    key={inc.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-navy-900">
                        {inc.issue_type} • {inc.asset_id}
                      </span>
                      <span className="rounded bg-white border border-slate-300 px-2 py-0.5 font-mono font-semibold">
                        {inc.status}
                      </span>
                    </div>
                    <p className="text-slate-700">{inc.description}</p>
                    <div className="text-[11px] font-mono text-slate-500 flex flex-wrap gap-3">
                      <span>ID: {inc.id}</span>
                      <span>Observed: {new Date(inc.observed_at).toLocaleString()}</span>
                      <span>Corroborations: {inc.corroboration_count}</span>
                      {inc.duplicate_of_id && <span>Duplicate of: {inc.duplicate_of_id}</span>}
                      {inc.conflict_with_report_id && (
                        <span className="text-rose-700 font-bold">
                          CONFLICT with {inc.conflict_with_report_id}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">No reports submitted for this station yet.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
