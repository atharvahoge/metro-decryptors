import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Tabs from '@radix-ui/react-tabs';
import {
  Check,
  CheckCircle2,
  Download,
  LogOut,
  RefreshCw,
  Shield,
  X,
} from 'lucide-react';
import { useAppContext } from '../app/AppContext';
import { CombinedStatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

export function AdminConsolePage() {
  const { stationId, setStationId, auth, setAuth } = useAppContext();
  const queryClient = useQueryClient();

  const [email, setEmail] = useState('admin@access360.local');
  const [password, setPassword] = useState('demo-admin-change-me');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [ttlDrafts, setTtlDrafts] = useState<Record<string, number>>({});
  const [exportOutput, setExportOutput] = useState<string | null>(null);

  // Survey checklist + evidence state
  const [surveyorName, setSurveyorName] = useState('Field Accessibility Surveyor');
  const [surveyNotes, setSurveyNotes] = useState('');
  const [surveyEvidenceId, setSurveyEvidenceId] = useState<string | undefined>(undefined);
  const [surveyUploadMsg, setSurveyUploadMsg] = useState<string | null>(null);
  const [checklistState, setChecklistState] = useState<Record<string, boolean>>({});

  // Create station & floor state
  const [newStationId, setNewStationId] = useState('');
  const [newStationCode, setNewStationCode] = useState('');
  const [newStationName, setNewStationName] = useState('');
  const [newFloorName, setNewFloorName] = useState('');
  const [newFloorOrder, setNewFloorOrder] = useState('3');

  // Add node state
  const [newNodeName, setNewNodeName] = useState('');
  const [newNodeType, setNewNodeType] = useState('CORRIDOR');
  const [newNodeFloor, setNewNodeFloor] = useState('floor-l1');
  const [newNodeX, setNewNodeX] = useState('500');
  const [newNodeY, setNewNodeY] = useState('250');

  // Add / edit edge state
  const [selectedEdgeId, setSelectedEdgeId] = useState('');
  const [edgeClearWidth, setEdgeClearWidth] = useState('1.5');
  const [edgeSlope, setEdgeSlope] = useState('2.0');
  const [newEdgeSource, setNewEdgeSource] = useState('');
  const [newEdgeTarget, setNewEdgeTarget] = useState('');
  const [newEdgeDist, setNewEdgeDist] = useState('15');
  const [newEdgeWidth, setNewEdgeWidth] = useState('1.6');
  const [newEdgeSlope, setNewEdgeSlope] = useState('1.0');
  const [newEdgeStepFree, setNewEdgeStepFree] = useState<'true' | 'false' | 'unknown'>('true');

  // Import state
  const [importFormat, setImportFormat] = useState<'json' | 'csv' | 'gtfs_pathways'>('csv');
  const [importPayload, setImportPayload] = useState('');
  const [surveyFeedback, setSurveyFeedback] = useState<string | null>(null);

  const isStaff =
    auth && ['ADMIN', 'VERIFIER', 'SURVEYOR'].includes(auth.user.role);

  const graphQuery = useQuery({
    queryKey: ['station-graph', stationId],
    queryFn: () => api.getStationGraph(stationId),
  });

  const queueQuery = useQuery({
    queryKey: ['admin-incidents', stationId],
    queryFn: () => api.listAdminQueue(stationId),
    enabled: Boolean(isStaff),
  });

  const auditQuery = useQuery({
    queryKey: ['audit-logs', stationId],
    queryFn: () => api.listAuditLogs(stationId),
    enabled: Boolean(isStaff),
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const res = await api.demoLogin(email, password);
      setAuth({ access_token: res.access_token, user: res.user });
    } catch (err) {
      setLoginError((err as Error).message);
    }
  };

  const reviewMutation = useMutation({
    mutationFn: ({
      id,
      decision,
      notes,
    }: {
      id: string;
      decision: 'approve' | 'reject';
      notes: string;
    }) => api.reviewIncident(id, decision, notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-incidents', stationId] });
      queryClient.invalidateQueries({ queryKey: ['station-graph', stationId] });
      queryClient.invalidateQueries({ queryKey: ['public-incidents', stationId] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs', stationId] });
    },
  });

  const resolveMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) =>
      api.resolveIncident(id, notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-incidents', stationId] });
      queryClient.invalidateQueries({ queryKey: ['station-graph', stationId] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs', stationId] });
    },
  });

  const verifyAssetMutation = useMutation({
    mutationFn: ({
      assetId,
      opStatus,
    }: {
      assetId: string;
      opStatus: 'OPERATIONAL' | 'CONFIRMED_UNAVAILABLE';
    }) =>
      api.verifyAsset(assetId, {
        verification_status: 'VERIFIED',
        operational_status: opStatus,
        source_type: graphQuery.data?.station.is_synthetic_demo
          ? 'SYNTHETIC_DEMO'
          : 'AUTHORITY_PROVIDED',
        notes: `Admin console verification update (${opStatus})`,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['station-graph', stationId] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs', stationId] });
    },
  });

  const ttlMutation = useMutation({
    mutationFn: ({ assetId, ttl }: { assetId: string; ttl: number }) =>
      api.updateAssetTtl(assetId, ttl),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['station-graph', stationId] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs', stationId] });
    },
  });

  const validateMutation = useMutation({
    mutationFn: () => api.validateStation(stationId),
  });

  const surveyMutation = useMutation({
    mutationFn: () =>
      api.createSurvey(stationId, {
        id: `srv-${Date.now()}`,
        station_id: stationId,
        surveyor_id: auth?.user.id || 'demo-surveyor',
        surveyor_name: surveyorName,
        provenance: 'PHYSICALLY_SURVEYED',
        checklist: checklistState,
        notes: surveyNotes,
        evidence_file_id: surveyEvidenceId,
      }),
    onSuccess: () => {
      setSurveyNotes('');
      setSurveyEvidenceId(undefined);
      setSurveyFeedback('Survey record saved.');
      queryClient.invalidateQueries({ queryKey: ['station-graph', stationId] });
    },
  });

  const createStationMutation = useMutation({
    mutationFn: () =>
      api.upsertStation({
        id: newStationId.trim(),
        code: newStationCode.trim(),
        name: newStationName.trim(),
        city: 'Surveyed Transit Network',
        provenance: 'MANUAL_UNVERIFIED',
        is_synthetic_demo: false,
      }),
    onSuccess: (st) => {
      setStationId(st.id);
      setNewStationId('');
      setNewStationCode('');
      setNewStationName('');
      setSurveyFeedback(`Created station ${st.name}`);
      queryClient.invalidateQueries({ queryKey: ['stations'] });
      queryClient.invalidateQueries({ queryKey: ['station-graph', st.id] });
    },
  });

  const createFloorMutation = useMutation({
    mutationFn: () =>
      api.upsertFloor(stationId, {
        id: `floor-${Date.now()}`,
        station_id: stationId,
        level_order: Number(newFloorOrder),
        name: newFloorName.trim(),
      }),
    onSuccess: () => {
      setNewFloorName('');
      setSurveyFeedback('Floor added to station.');
      queryClient.invalidateQueries({ queryKey: ['station-graph', stationId] });
    },
  });

  const addNodeMutation = useMutation({
    mutationFn: () =>
      api.upsertNode(stationId, {
        id: `node-${Date.now()}`,
        station_id: stationId,
        floor_id: newNodeFloor,
        node_type: newNodeType,
        display_name: newNodeName.trim(),
        indoor_x: Number(newNodeX),
        indoor_y: Number(newNodeY),
        provenance: 'PHYSICALLY_SURVEYED',
        verified: false,
      }),
    onSuccess: () => {
      setNewNodeName('');
      setSurveyFeedback('Node added to station graph.');
      queryClient.invalidateQueries({ queryKey: ['station-graph', stationId] });
    },
  });

  const addEdgeMutation = useMutation({
    mutationFn: () =>
      api.upsertEdge(stationId, {
        id: `edge-${Date.now()}`,
        station_id: stationId,
        source_node_id: newEdgeSource,
        target_node_id: newEdgeTarget,
        bidirectional: true,
        distance_m: Number(newEdgeDist),
        clear_width_m: Number(newEdgeWidth),
        slope_percent: Number(newEdgeSlope),
        is_step_free: newEdgeStepFree === 'unknown' ? null : newEdgeStepFree === 'true',
        provenance: 'PHYSICALLY_SURVEYED',
        verification_status: 'UNVERIFIED',
      }),
    onSuccess: () => {
      setSurveyFeedback('Pathway edge connected.');
      queryClient.invalidateQueries({ queryKey: ['station-graph', stationId] });
    },
  });

  const importMutation = useMutation({
    mutationFn: () => api.importStation(stationId, importFormat, importPayload),
    onSuccess: (rep) => {
      setImportPayload('');
      setSurveyFeedback(
        `Imported ${importFormat.toUpperCase()} — Graph valid: ${String(rep.is_valid)}`
      );
      queryClient.invalidateQueries({ queryKey: ['station-graph', stationId] });
    },
  });

  const updateEdgeMutation = useMutation({
    mutationFn: () => {
      const edge = graphQuery.data?.edges.find((e) => e.id === selectedEdgeId);
      if (!edge) throw new Error('Select an edge first.');
      return api.upsertEdge(stationId, {
        ...edge,
        clear_width_m: Number(edgeClearWidth),
        slope_percent: Number(edgeSlope),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['station-graph', stationId] });
    },
  });

  if (!isStaff) {
    return (
      <div className="max-w-md mx-auto rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-navy-900">
          <Shield className="h-5 w-5 text-teal-600" aria-hidden="true" />
          <h1 className="text-lg font-bold">Admin &amp; Verifier Authentication</h1>
        </div>
        <p className="text-xs text-slate-600">
          Administrative approvals, station survey editing, and asset verification require authenticated role authorization.
          In development mode (`AUTH_MODE=demo`), sign in with the local demo admin account.
        </p>
        <form onSubmit={handleLogin} className="space-y-3">
          <div>
            <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700 mb-1">
              Email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="admin-pass" className="block text-xs font-semibold text-slate-700 mb-1">
              Password
            </label>
            <input
              id="admin-pass"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          {loginError && (
            <div role="alert" className="rounded border border-rose-300 bg-rose-50 p-2 text-xs text-rose-900">
              {loginError}
            </div>
          )}
          <button
            type="submit"
            className="w-full rounded-lg bg-navy-900 hover:bg-navy-800 px-4 py-2 text-sm font-semibold text-white"
          >
            Sign In (Dev Demo Auth)
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h1 className="text-xl font-bold text-navy-900">ACCESS360 Administration Console</h1>
          <p className="text-xs text-slate-600">
            Signed in as <strong>{auth.user.display_name}</strong> ({auth.user.role}) • Station Graph v
            {graphQuery.data?.station.graph_version ?? '?'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAuth(null)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          Sign Out
        </button>
      </div>

      <Tabs.Root defaultValue="incidents" className="space-y-4">
        <Tabs.List
          aria-label="Admin Console Sections"
          className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2"
        >
          {[
            { id: 'incidents', label: 'Incident Review Queue' },
            { id: 'verification', label: 'Asset Verification & TTL' },
            { id: 'survey', label: 'Station Survey & Graph Tools' },
            { id: 'audit', label: 'Audit History' },
          ].map((tab) => (
            <Tabs.Trigger
              key={tab.id}
              value={tab.id}
              className="rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 data-[state=active]:bg-navy-900 data-[state=active]:text-white hover:bg-slate-100"
            >
              {tab.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {/* TAB 1: Incident Queue */}
        <Tabs.Content value="incidents" className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                api.expireOverdueIncidents(stationId).then(() => {
                  queryClient.invalidateQueries({ queryKey: ['admin-incidents', stationId] });
                  queryClient.invalidateQueries({ queryKey: ['station-graph', stationId] });
                })
              }
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
            >
              Expire Overdue Approved Incidents
            </button>
          </div>
          {queueQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading incident queue…</p>
          ) : queueQuery.data?.length ? (
            <div className="space-y-3">
              {queueQuery.data.map((inc) => (
                <div
                  key={inc.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-bold text-navy-900">
                      {inc.issue_type} — {inc.asset_id}
                      {inc.is_simulated && (
                        <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          SIMULATED
                        </span>
                      )}
                    </div>
                    <span className="rounded bg-slate-100 border border-slate-300 px-2.5 py-0.5 text-xs font-mono font-bold">
                      {inc.status}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700">{inc.description}</p>
                  <div className="text-xs font-mono text-slate-500 flex flex-wrap gap-3">
                    <span>ID: {inc.id}</span>
                    <span>Reporter: {inc.reporter_id}</span>
                    <span>Corroborations: {inc.corroboration_count}</span>
                    {inc.conflict_with_report_id && (
                      <span className="text-rose-700 font-bold">
                        CONFLICT WITH {inc.conflict_with_report_id}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Review / resolution notes..."
                      aria-label={`Review notes for ${inc.id}`}
                      value={reviewNotes[inc.id] || ''}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({ ...prev, [inc.id]: e.target.value }))
                      }
                      className="flex-1 min-w-[200px] rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    {inc.status !== 'APPROVED' && inc.status !== 'RESOLVED' && inc.status !== 'REJECTED' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            reviewMutation.mutate({
                              id: inc.id,
                              decision: 'approve',
                              notes: reviewNotes[inc.id] || 'Approved by admin',
                            })
                          }
                          className="inline-flex items-center gap-1 rounded bg-rose-700 hover:bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Approve Outage / Status
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            reviewMutation.mutate({
                              id: inc.id,
                              decision: 'reject',
                              notes: reviewNotes[inc.id] || 'Rejected by admin',
                            })
                          }
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          Reject
                        </button>
                      </>
                    )}
                    {inc.status === 'APPROVED' && (
                      <button
                        type="button"
                        onClick={() =>
                          resolveMutation.mutate({
                            id: inc.id,
                            notes: reviewNotes[inc.id] || 'Resolved & restored operational',
                          })
                        }
                        className="inline-flex items-center gap-1 rounded bg-emerald-700 hover:bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark Resolved &amp; Restore
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No incident reports in queue.</p>
          )}
        </Tabs.Content>

        {/* TAB 2: Asset Verification & TTL */}
        <Tabs.Content value="verification" className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                api
                  .recalculateFreshness(stationId)
                  .then(() => queryClient.invalidateQueries({ queryKey: ['station-graph', stationId] }))
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Recalculate Freshness Now
            </button>
          </div>
          <div className="space-y-2.5">
            {graphQuery.data?.assets.map((asset) => (
              <div
                key={asset.id}
                className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="font-bold text-sm text-navy-900">{asset.name}</div>
                  <div className="text-xs text-slate-500 font-mono">
                    {asset.id} • Verification: {asset.verification_status} • Freshness:{' '}
                    {asset.freshness_status} • TTL: {asset.ttl_hours}h
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <CombinedStatusBadge status={asset.combined_status} />
                  <button
                    type="button"
                    onClick={() =>
                      verifyAssetMutation.mutate({
                        assetId: asset.id,
                        opStatus: 'OPERATIONAL',
                      })
                    }
                    className="rounded bg-emerald-700 hover:bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    Verify Operational
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      verifyAssetMutation.mutate({
                        assetId: asset.id,
                        opStatus: 'CONFIRMED_UNAVAILABLE',
                      })
                    }
                    className="rounded bg-rose-700 hover:bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    Mark Unavailable
                  </button>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      aria-label={`TTL hours for ${asset.name}`}
                      min={1}
                      max={8760}
                      value={ttlDrafts[asset.id] ?? asset.ttl_hours}
                      onChange={(e) =>
                        setTtlDrafts((p) => ({ ...p, [asset.id]: Number(e.target.value) }))
                      }
                      className="w-16 rounded border border-slate-300 px-2 py-1 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        ttlMutation.mutate({
                          assetId: asset.id,
                          ttl: ttlDrafts[asset.id] ?? asset.ttl_hours,
                        })
                      }
                      className="rounded border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-50"
                    >
                      Save TTL
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Tabs.Content>

        {/* TAB 3: Survey, Edge Measurements, Validation & Export */}
        <Tabs.Content value="survey" className="space-y-5">
          {surveyFeedback && (
            <div role="status" className="rounded-lg border border-teal-300 bg-teal-50 px-3 py-2 text-xs text-teal-950">
              {surveyFeedback}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="text-base font-bold text-navy-900">10-Point Field Survey Checklist</h2>
              <input
                type="text"
                aria-label="Surveyor Name"
                value={surveyorName}
                onChange={(e) => setSurveyorName(e.target.value)}
                className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm"
              />
              <div className="space-y-1.5">
                {graphQuery.data?.checklist_template.map((item) => (
                  <label key={item.key} className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(checklistState[item.key])}
                      onChange={(e) =>
                        setChecklistState((p) => ({ ...p, [item.key]: e.target.checked }))
                      }
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
              <div>
                <label htmlFor="survey-photo" className="block text-xs font-semibold text-slate-700 mb-1">
                  Attach Survey Evidence Photo (Optional)
                </label>
                <input
                  id="survey-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const up = await api.uploadEvidence(f, stationId);
                      setSurveyEvidenceId(up.id);
                      setSurveyUploadMsg(`Attached: ${up.original_filename}`);
                    } catch (err) {
                      setSurveyUploadMsg((err as Error).message);
                    }
                  }}
                  className="text-xs"
                />
                {surveyUploadMsg && <div className="text-[11px] text-teal-800 mt-1">{surveyUploadMsg}</div>}
              </div>
              <textarea
                rows={2}
                value={surveyNotes}
                onChange={(e) => setSurveyNotes(e.target.value)}
                placeholder="Field observations & missing measurement flags..."
                className="w-full rounded border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => surveyMutation.mutate()}
                className="rounded-lg bg-navy-900 hover:bg-navy-800 px-4 py-2 text-xs font-semibold text-white"
              >
                Record Survey Snapshot
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="text-base font-bold text-navy-900">
                Station, Floor, Node &amp; Pathway Authoring
              </h2>
              <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-3">
                <input
                  type="text"
                  aria-label="New Station ID"
                  placeholder="station-id"
                  value={newStationId}
                  onChange={(e) => setNewStationId(e.target.value)}
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                />
                <input
                  type="text"
                  aria-label="New Station Code"
                  placeholder="CODE"
                  value={newStationCode}
                  onChange={(e) => setNewStationCode(e.target.value)}
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                />
                <input
                  type="text"
                  aria-label="New Station Name"
                  placeholder="Station Name"
                  value={newStationName}
                  onChange={(e) => setNewStationName(e.target.value)}
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  disabled={!newStationId || !newStationCode || !newStationName}
                  onClick={() => createStationMutation.mutate()}
                  className="col-span-3 rounded bg-navy-900 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Create Station
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-3">
                <input
                  type="number"
                  aria-label="Floor Level Order"
                  value={newFloorOrder}
                  onChange={(e) => setNewFloorOrder(e.target.value)}
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                />
                <input
                  type="text"
                  aria-label="Floor Name"
                  placeholder="New Floor Name"
                  value={newFloorName}
                  onChange={(e) => setNewFloorName(e.target.value)}
                  className="col-span-2 rounded border border-slate-300 px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  disabled={!newFloorName}
                  onClick={() => createFloorMutation.mutate()}
                  className="col-span-3 rounded border border-slate-300 bg-slate-50 px-3 py-1 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50"
                >
                  Add Floor to Current Station
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 border-b border-slate-200 pb-3">
                <input
                  type="text"
                  aria-label="New Node Name"
                  placeholder="New Node Name"
                  value={newNodeName}
                  onChange={(e) => setNewNodeName(e.target.value)}
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                />
                <select
                  aria-label="New Node Type"
                  value={newNodeType}
                  onChange={(e) => setNewNodeType(e.target.value)}
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                >
                  {['ENTRANCE', 'EXIT', 'TICKETING_COUNTER', 'AUTOMATIC_GATE', 'CORRIDOR', 'LIFT', 'RAMP', 'STAIRS', 'PLATFORM', 'RESTING_POINT', 'ASSISTANCE_DESK'].map((nt) => (
                    <option key={nt} value={nt}>{nt}</option>
                  ))}
                </select>
                <select
                  aria-label="New Node Floor"
                  value={newNodeFloor}
                  onChange={(e) => setNewNodeFloor(e.target.value)}
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                >
                  {graphQuery.data?.floors.map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-1">
                  <input
                    type="number"
                    aria-label="Indoor X"
                    value={newNodeX}
                    onChange={(e) => setNewNodeX(e.target.value)}
                    placeholder="X"
                    className="rounded border border-slate-300 px-2 py-1 text-xs"
                  />
                  <input
                    type="number"
                    aria-label="Indoor Y"
                    value={newNodeY}
                    onChange={(e) => setNewNodeY(e.target.value)}
                    placeholder="Y"
                    className="rounded border border-slate-300 px-2 py-1 text-xs"
                  />
                </div>
                <button
                  type="button"
                  disabled={!newNodeName}
                  onClick={() => addNodeMutation.mutate()}
                  className="col-span-2 rounded bg-teal-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Add Node
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 border-b border-slate-200 pb-3">
                <select
                  aria-label="New Edge Source Node"
                  value={newEdgeSource}
                  onChange={(e) => setNewEdgeSource(e.target.value)}
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                >
                  <option value="">Source node…</option>
                  {graphQuery.data?.nodes.map((n) => (
                    <option key={n.id} value={n.id}>{n.display_name}</option>
                  ))}
                </select>
                <select
                  aria-label="New Edge Target Node"
                  value={newEdgeTarget}
                  onChange={(e) => setNewEdgeTarget(e.target.value)}
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                >
                  <option value="">Target node…</option>
                  {graphQuery.data?.nodes.map((n) => (
                    <option key={n.id} value={n.id}>{n.display_name}</option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.5"
                  aria-label="New Edge Distance m"
                  value={newEdgeDist}
                  onChange={(e) => setNewEdgeDist(e.target.value)}
                  placeholder="Dist (m)"
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                />
                <input
                  type="number"
                  step="0.05"
                  aria-label="New Edge Width m"
                  value={newEdgeWidth}
                  onChange={(e) => setNewEdgeWidth(e.target.value)}
                  placeholder="Width (m)"
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                />
                <input
                  type="number"
                  step="0.5"
                  aria-label="New Edge Slope %"
                  value={newEdgeSlope}
                  onChange={(e) => setNewEdgeSlope(e.target.value)}
                  placeholder="Slope (%)"
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                />
                <select
                  aria-label="New Edge Step-Free"
                  value={newEdgeStepFree}
                  onChange={(e) => setNewEdgeStepFree(e.target.value as 'true' | 'false' | 'unknown')}
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                >
                  <option value="true">Step-Free: Yes</option>
                  <option value="false">Step-Free: No (Stairs)</option>
                  <option value="unknown">Step-Free: Unknown</option>
                </select>
                <button
                  type="button"
                  disabled={!newEdgeSource || !newEdgeTarget || newEdgeSource === newEdgeTarget}
                  onClick={() => addEdgeMutation.mutate()}
                  className="col-span-2 rounded bg-teal-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Connect Nodes with Pathway Edge
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-base font-bold text-navy-900">
              Pathway Measurements, Validation, Import &amp; Export
            </h2>
            <div className="space-y-2 border-b border-slate-200 pb-4">
              <label htmlFor="edge-edit-select" className="block text-xs font-semibold text-slate-700">
                Edit Existing Pathway Edge Measurements
              </label>
              <select
                id="edge-edit-select"
                value={selectedEdgeId}
                onChange={(e) => setSelectedEdgeId(e.target.value)}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
              >
                <option value="">-- Select pathway edge --</option>
                {graphQuery.data?.edges.map((ed) => (
                  <option key={ed.id} value={ed.id}>
                    {ed.id}: {ed.source_node_id} → {ed.target_node_id} (width: {ed.clear_width_m ?? 'Unknown'}m)
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.05"
                  aria-label="Clear width in meters"
                  value={edgeClearWidth}
                  onChange={(e) => setEdgeClearWidth(e.target.value)}
                  placeholder="Clear width (m)"
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.5"
                  aria-label="Slope percent"
                  value={edgeSlope}
                  onChange={(e) => setEdgeSlope(e.target.value)}
                  placeholder="Slope (%)"
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <button
                type="button"
                disabled={!selectedEdgeId}
                onClick={() => updateEdgeMutation.mutate()}
                className="rounded bg-teal-600 hover:bg-teal-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                Save Pathway Measurements
              </button>
            </div>

            <div className="space-y-2 border-b border-slate-200 pb-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Import Station Graph / Edges (JSON, CSV, GTFS-Pathways)
                </span>
                <select
                  aria-label="Import Format"
                  value={importFormat}
                  onChange={(e) =>
                    setImportFormat(e.target.value as 'json' | 'csv' | 'gtfs_pathways')
                  }
                  className="rounded border border-slate-300 px-2 py-1 text-xs"
                >
                  <option value="json">JSON</option>
                  <option value="csv">CSV</option>
                  <option value="gtfs_pathways">GTFS-Pathways</option>
                </select>
              </div>
              <textarea
                rows={3}
                aria-label="Import Payload"
                value={importPayload}
                onChange={(e) => setImportPayload(e.target.value)}
                placeholder="Paste JSON bundle, CSV rows, or GTFS pathways.txt content..."
                className="w-full rounded border border-slate-300 p-2 text-xs font-mono"
              />
              <button
                type="button"
                disabled={!importPayload.trim()}
                onClick={() => importMutation.mutate()}
                className="rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                Import {importFormat.toUpperCase()}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => validateMutation.mutate()}
                className="rounded bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Validate Graph Connectivity
              </button>
              {(['json', 'csv', 'gtfs_pathways'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={async () => {
                    const res = await api.exportStation(stationId, fmt);
                    setExportOutput(res.content || res.pathways_txt || JSON.stringify(res, null, 2));
                  }}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export {fmt.toUpperCase()}
                </button>
              ))}
            </div>

            {validateMutation.data && (
              <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                <div>
                  Valid: <strong>{String(validateMutation.data.is_valid)}</strong> • Step-Free Reachable:{' '}
                  <strong>{String(validateMutation.data.step_free_reachable)}</strong>
                </div>
                {validateMutation.data.warnings.length > 0 && (
                  <div className="text-amber-800">
                    Warnings: {validateMutation.data.warnings.length} (missing attributes on{' '}
                    {validateMutation.data.missing_attribute_edges.join(', ') || 'none'})
                  </div>
                )}
              </div>
            )}

            {exportOutput && (
              <pre className="max-h-48 overflow-auto rounded bg-slate-900 p-3 text-[11px] text-slate-100 font-mono">
                {exportOutput}
              </pre>
            )}
          </div>
        </Tabs.Content>

        {/* TAB 4: Audit History */}
        <Tabs.Content value="audit" className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2 pr-3">Timestamp</th>
                  <th className="py-2 pr-3">Actor</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Entity</th>
                  <th className="py-2">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {auditQuery.data?.logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-3">{new Date(log.created_at).toLocaleString()}</td>
                    <td className="py-2 pr-3">{log.actor_id}</td>
                    <td className="py-2 pr-3 font-semibold text-navy-900">{log.action}</td>
                    <td className="py-2 pr-3">{log.entity_id}</td>
                    <td className="py-2">{JSON.stringify(log.details)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

