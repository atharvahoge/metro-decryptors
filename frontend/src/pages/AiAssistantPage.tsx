import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertCircle, Camera, CheckCircle2, Mic, Sparkles } from 'lucide-react';
import { useAppContext } from '../app/AppContext';
import { ErrorState } from '../components/QueryStateCard';
import { api } from '../services/api';

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
}

export function AiAssistantPage() {
  const { language, t, setAiDraftProfile, setAiDraftIncident, activeSession } = useAppContext();
  const navigate = useNavigate();

  const statusQuery = useQuery({
    queryKey: ['ai-status'],
    queryFn: api.aiStatus,
  });

  const [prefText, setPrefText] = useState(
    'I use a wheelchair and want the route with no stairs.'
  );
  const [signageFile, setSignageFile] = useState<File | null>(null);
  const [signageConfirmed, setSignageConfirmed] = useState<boolean | null>(null);
  const [voiceTranscript, setVoiceTranscript] = useState(
    'Lift A near the concourse has its doors stuck and is not responding.'
  );
  const [voiceCaptureNote, setVoiceCaptureNote] = useState<string | null>(null);
  const [assistOutput, setAssistOutput] = useState<string | null>(null);

  const extractMutation = useMutation({
    mutationFn: () => api.aiExtractPreferences(prefText, language),
  });

  const signageMutation = useMutation({
    mutationFn: () => {
      if (!signageFile) throw new Error('Select a station signage image first.');
      return api.aiInterpretSignage(signageFile, language, 'Metro station signage');
    },
    onSuccess: () => setSignageConfirmed(null),
  });

  const voiceMutation = useMutation({
    mutationFn: () => api.aiParseVoiceReport(voiceTranscript, language),
  });

  const assistMutation = useMutation({
    mutationFn: () => {
      const summary = activeSession?.route.primary_route
        ? `Station: ${activeSession.route.station_name}. Steps: ${activeSession.route.primary_route.steps
            .map((s) => `${s.from_node_name} to ${s.to_node_name}`)
            .join('; ')}.`
        : 'ACCESS360 Synthetic Demo Station: Wheelchair step-free route uses Lift A or Accessible Ramp B via Wide Gate G1.';
      return api.aiAssist(summary, language);
    },
    onSuccess: (res) => setAssistOutput(`${res.guidance_text}\n\nSafety note: ${res.safety_note}`),
  });

  const applyExtractedToPlanner = () => {
    const ext = extractMutation.data;
    if (!ext) return;
    setAiDraftProfile({
      profileType: ext.mobility_profile,
      overrides: {
        require_step_free: ext.require_step_free,
        min_clear_width_m: ext.min_clear_width_m ?? undefined,
        max_slope_percent: ext.max_slope_percent ?? undefined,
        prefer_resting_points: ext.prefer_resting_points,
        prefer_tactile_guidance: ext.prefer_tactile_guidance,
        prefer_handrails: ext.prefer_handrails,
        prefer_well_lit: ext.prefer_well_lit,
        prefer_fewer_transfers: ext.prefer_fewer_transfers,
      },
      summary: ext.interpretation_summary,
    });
    navigate('/plan');
  };

  const applyParsedVoiceToReport = () => {
    const parsed = voiceMutation.data;
    if (!parsed) return;
    setAiDraftIncident({
      issueType: parsed.suggested_issue_type,
      assetHint: parsed.suggested_asset_hint,
      description: parsed.cleaned_description,
    });
    navigate('/report');
  };

  const captureBrowserVoice = () => {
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
    if (!SpeechCtor) {
      setVoiceCaptureNote(
        'Browser speech recognition is unavailable here. Edit the transcript text manually below.'
      );
      return;
    }
    const rec = new SpeechCtor();
    rec.lang = language === 'hi' ? 'hi-IN' : language === 'mr' ? 'mr-IN' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setVoiceCaptureNote('Listening…');
    rec.onresult = (evt) => {
      const text = evt.results?.[0]?.[0]?.transcript || '';
      if (text) {
        setVoiceTranscript(text);
        setVoiceCaptureNote('Transcript captured. Review and click Parse Transcript.');
      }
    };
    rec.onerror = (evt) => setVoiceCaptureNote(`Voice error (${evt.error}); edit manually.`);
    rec.start();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="text-xl font-bold text-navy-900 flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-teal-600" aria-hidden="true" />
          {t.aiTitle}
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 mt-1">
          {t.aiSubtitle} <strong>{t.aiAdvisoryNote}</strong>
        </p>

        {statusQuery.data && !statusQuery.data.ai_available && (
          <div
            role="status"
            className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs sm:text-sm text-amber-950 space-y-2"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <strong>{t.aiUnavailableTitle}:</strong> {statusQuery.data.note}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pl-6">
              <Link
                to="/plan"
                className="rounded bg-navy-900 px-2.5 py-1 text-xs font-semibold text-white"
              >
                {t.navPlanner}
              </Link>
              <Link
                to="/report"
                className="rounded border border-amber-400 bg-white px-2.5 py-1 text-xs font-semibold text-amber-950"
              >
                {t.navReport}
              </Link>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Natural Language Preference Extraction */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-navy-900">{t.aiPrefSectionTitle}</h2>
          <textarea
            rows={3}
            aria-label="Describe your accessibility needs"
            value={prefText}
            onChange={(e) => setPrefText(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => extractMutation.mutate()}
            disabled={extractMutation.isPending}
            className="rounded-lg bg-navy-900 hover:bg-navy-800 px-4 py-2 text-xs font-semibold text-white"
          >
            {extractMutation.isPending ? 'Extracting…' : 'Extract Structured Preferences'}
          </button>

          {extractMutation.isError && (
            <ErrorState message={(extractMutation.error as Error).message} />
          )}

          {extractMutation.data && (
            <div className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs space-y-2">
              <div className="font-bold text-navy-900">
                Review Extracted Constraints (User Confirmation Required):
              </div>
              <div className="grid grid-cols-2 gap-1.5 font-mono">
                <div>Profile: <strong>{extractMutation.data.mobility_profile}</strong></div>
                <div>Step-Free: <strong>{String(extractMutation.data.require_step_free)}</strong></div>
                <div>Min Width: <strong>{extractMutation.data.min_clear_width_m ?? 'Preset'}m</strong></div>
                <div>Max Slope: <strong>{extractMutation.data.max_slope_percent ?? 'Preset'}%</strong></div>
                <div>Resting Points: <strong>{String(extractMutation.data.prefer_resting_points)}</strong></div>
                <div>Tactile Guidance: <strong>{String(extractMutation.data.prefer_tactile_guidance)}</strong></div>
                <div>Handrails: <strong>{String(extractMutation.data.prefer_handrails)}</strong></div>
                <div>Well Lit: <strong>{String(extractMutation.data.prefer_well_lit)}</strong></div>
              </div>
              <div>Summary: {extractMutation.data.interpretation_summary}</div>
              {extractMutation.data.clarification_requests.length > 0 && (
                <div className="text-amber-900">
                  Clarifications: {extractMutation.data.clarification_requests.join('; ')}
                </div>
              )}
              <button
                type="button"
                onClick={applyExtractedToPlanner}
                className="inline-flex items-center gap-1.5 rounded bg-teal-600 hover:bg-teal-500 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Confirm &amp; Open in Journey Planner
              </button>
            </div>
          )}
        </section>

        {/* 2. Station Signage Interpretation */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-navy-900 flex items-center gap-1.5">
            <Camera className="h-4 w-4 text-teal-600" aria-hidden="true" />
            {t.aiSignageSectionTitle}
          </h2>
          <p className="text-xs text-slate-600">
            Upload a station sign photo. Results always require human confirmation and cannot create
            verified facilities or edges.
          </p>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Upload station signage photograph"
            onChange={(e) => setSignageFile(e.target.files?.[0] || null)}
            className="block w-full text-xs"
          />
          <button
            type="button"
            disabled={!signageFile || signageMutation.isPending}
            onClick={() => signageMutation.mutate()}
            className="rounded-lg bg-navy-900 hover:bg-navy-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {signageMutation.isPending ? 'Analyzing Signage…' : 'Interpret Signage'}
          </button>

          {signageMutation.isError && (
            <ErrorState message={(signageMutation.error as Error).message} />
          )}

          {signageMutation.data && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
              <div><strong>Recognised Text:</strong> {signageMutation.data.recognized_text}</div>
              <div><strong>Possible Meaning:</strong> {signageMutation.data.possible_meaning}</div>
              <div><strong>Direction:</strong> {signageMutation.data.direction_instruction}</div>
              {signageMutation.data.referenced_facility && (
                <div>
                  <strong>Referenced Facility:</strong> {signageMutation.data.referenced_facility}
                </div>
              )}
              <div><strong>Confidence:</strong> {signageMutation.data.confidence_level}</div>
              {signageMutation.data.ambiguity_warnings.length > 0 && (
                <div className="text-amber-900">
                  <strong>Warnings:</strong> {signageMutation.data.ambiguity_warnings.join('; ')}
                </div>
              )}
              <div className="font-mono text-[11px] text-slate-600">
                Graph Mutation Allowed: {String(signageMutation.data.can_modify_verified_graph)}
              </div>
              <div className="font-semibold text-navy-900">
                {signageMutation.data.confirmation_prompt}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSignageConfirmed(true)}
                  className="rounded bg-emerald-700 px-2.5 py-1 text-white font-semibold"
                >
                  Confirm Correct
                </button>
                <button
                  type="button"
                  onClick={() => setSignageConfirmed(false)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 text-slate-700 font-semibold"
                >
                  Needs Correction
                </button>
              </div>
              {signageConfirmed !== null && (
                <div className="font-mono text-[11px] text-slate-600">
                  User confirmation recorded locally:{' '}
                  {signageConfirmed ? 'CONFIRMED' : 'FLAGGED_UNCERTAIN'} (Graph unchanged).
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 3. Voice Report Transcript Parsing */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-navy-900">{t.aiVoiceSectionTitle}</h2>
            <button
              type="button"
              onClick={captureBrowserVoice}
              className="inline-flex items-center gap-1 rounded border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-900 hover:bg-teal-100"
            >
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              {t.incidentVoiceBtn}
            </button>
          </div>
          {voiceCaptureNote && (
            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5">
              {voiceCaptureNote}
            </div>
          )}
          <textarea
            rows={3}
            aria-label="Voice report transcript"
            value={voiceTranscript}
            onChange={(e) => setVoiceTranscript(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => voiceMutation.mutate()}
            disabled={voiceMutation.isPending}
            className="rounded-lg bg-navy-900 hover:bg-navy-800 px-4 py-2 text-xs font-semibold text-white"
          >
            {voiceMutation.isPending ? 'Parsing…' : 'Parse Voice Report'}
          </button>

          {voiceMutation.isError && (
            <ErrorState message={(voiceMutation.error as Error).message} />
          )}

          {voiceMutation.data && (
            <div className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs space-y-2">
              <div>
                <strong>Suggested Issue Type:</strong>{' '}
                <span className="font-mono">{voiceMutation.data.suggested_issue_type}</span>
              </div>
              {voiceMutation.data.suggested_asset_hint && (
                <div>
                  <strong>Asset Hint:</strong> {voiceMutation.data.suggested_asset_hint}
                </div>
              )}
              <div>
                <strong>Cleaned Description:</strong> {voiceMutation.data.cleaned_description}
              </div>
              <button
                type="button"
                onClick={applyParsedVoiceToReport}
                className="inline-flex items-center gap-1.5 rounded bg-teal-600 hover:bg-teal-500 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Review &amp; Open in Report Form
              </button>
            </div>
          )}
        </section>

        {/* 4. Multilingual Route Guidance */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-navy-900">
            {t.aiAssistSectionTitle} ({language.toUpperCase()})
          </h2>
          <button
            type="button"
            onClick={() => assistMutation.mutate()}
            disabled={assistMutation.isPending}
            className="rounded-lg bg-teal-600 hover:bg-teal-500 px-4 py-2 text-xs font-semibold text-white"
          >
            {assistMutation.isPending ? 'Generating…' : 'Explain Current Route in Selected Language'}
          </button>
          {assistMutation.isError && (
            <ErrorState message={(assistMutation.error as Error).message} />
          )}
          {assistOutput && (
            <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800">
              {assistOutput}
            </pre>
          )}
        </section>
      </div>
    </div>
  );
}
