import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertCircle, Camera, CheckCircle2, Sparkles } from 'lucide-react';
import { useAppContext } from '../app/AppContext';
import { api } from '../services/api';

export function AiAssistantPage() {
  const { language, setAiDraftProfile, activeSession } = useAppContext();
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
      },
      summary: ext.interpretation_summary,
    });
    navigate('/plan');
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="text-xl font-bold text-navy-900 flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-teal-600" aria-hidden="true" />
          Gemini Assistive Layer (Advisory Only)
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 mt-1">
          Gemini translates natural language preferences, reads station signage for user confirmation,
          and explains verified routes in English, Hindi, and Marathi.{' '}
          <strong>Gemini never modifies verified infrastructure or overrides routing constraints.</strong>
        </p>

        {statusQuery.data && !statusQuery.data.ai_available && (
          <div
            role="status"
            className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs sm:text-sm text-amber-950 flex items-start gap-2"
          >
            <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <strong>AI Service Unavailable:</strong> {statusQuery.data.note}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Natural Language Preference Extraction */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-navy-900">
            1. Natural-Language Mobility Preferences
          </h2>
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
            <div role="alert" className="rounded border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900">
              {(extractMutation.error as Error).message}
            </div>
          )}

          {extractMutation.data && (
            <div className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs space-y-2">
              <div className="font-bold text-navy-900">
                Review Extracted Constraints (User Confirmation Required):
              </div>
              <div>Profile: <strong>{extractMutation.data.mobility_profile}</strong></div>
              <div>Step-Free Required: <strong>{String(extractMutation.data.require_step_free)}</strong></div>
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

        {/* Station Signage Interpretation */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-navy-900 flex items-center gap-1.5">
            <Camera className="h-4 w-4 text-teal-600" aria-hidden="true" />
            2. Station Signage Photo Interpretation
          </h2>
          <p className="text-xs text-slate-600">
            Upload a station sign photo. Results always require human confirmation and cannot create verified facilities or edges.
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
            <div role="alert" className="rounded border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900">
              {(signageMutation.error as Error).message}
            </div>
          )}

          {signageMutation.data && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
              <div><strong>Recognised Text:</strong> {signageMutation.data.recognized_text}</div>
              <div><strong>Possible Meaning:</strong> {signageMutation.data.possible_meaning}</div>
              <div><strong>Direction:</strong> {signageMutation.data.direction_instruction}</div>
              <div><strong>Confidence:</strong> {signageMutation.data.confidence_level}</div>
              <div className="font-semibold text-navy-900">{signageMutation.data.confirmation_prompt}</div>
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
                  User confirmation recorded locally: {signageConfirmed ? 'CONFIRMED' : 'FLAGGED_UNCERTAIN'} (Graph unchanged).
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Multilingual Route Guidance */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <h2 className="text-base font-bold text-navy-900">
          3. Multilingual Assistive Summary ({language.toUpperCase()})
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
          <div role="alert" className="rounded border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900">
            {(assistMutation.error as Error).message}
          </div>
        )}
        {assistOutput && (
          <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800">
            {assistOutput}
          </pre>
        )}
      </section>
    </div>
  );
}
