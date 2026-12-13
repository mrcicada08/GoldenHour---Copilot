import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Play,
  Radar,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import hospitalsData from '../data/hospitals.json';
import { BENCHMARK_SCENARIOS, FAILURE_MODES_AUDIT } from '../data/scenarios';
import {
  liveBaselineToMarkdown,
  runLiveOsrmBaseline,
  runOfflineAudit,
  summarizeLiveBaseline,
  summarizeOfflineAudit,
  type LiveBaselineRun,
} from '../engine/auditEngine';
import type { CrashScenario, Hospital, SavedIncidentLog } from '../types';

const HOSPITALS = hospitalsData as Hospital[];
const BASELINE_KEY = 'goldenhour_osrm_baseline_v1';

function loadBaseline(): LiveBaselineRun | null {
  try {
    const raw = localStorage.getItem(BASELINE_KEY);
    return raw ? (JSON.parse(raw) as LiveBaselineRun) : null;
  } catch {
    return null;
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      return true;
    } catch {
      return false;
    }
  }
}

function drillLogToMarkdown(logs: SavedIncidentLog[]): string {
  const secs = logs.map((l) => l.completionSec).sort((a, b) => a - b);
  const median = secs.length ? secs[Math.floor((secs.length - 1) / 2)] : null;
  const under30 = secs.filter((s) => s <= 30).length;
  return [
    `Drills logged: ${logs.length} · median ${median ?? '–'}s · ${under30}/${logs.length} completed in ≤30s`,
    '',
    '| # | When | Tier | Seconds | Location | Recommended | Routing |',
    '|---|---|---|---|---|---|---|',
    ...logs.map(
      (l, i) =>
        `| ${i + 1} | ${l.timestamp.slice(0, 16).replace('T', ' ')} | ${l.triageLevel} | ${l.completionSec} | ${l.locationLabel} | ${l.recommendedHospital} | ${l.routingMode === 'OSRM_ONLINE' ? 'OSRM' : 'Offline'} |`
    ),
  ].join('\n');
}

interface AuditViewProps {
  incidentLogs: SavedIncidentLog[];
  onLoadScenario: (scenario: CrashScenario) => void;
  onClearLogs: () => void;
}

export const AuditView: React.FC<AuditViewProps> = ({
  incidentLogs,
  onLoadScenario,
  onClearLogs,
}) => {
  const [tierFilter, setTierFilter] = useState<'ALL' | 'RED' | 'YELLOW' | 'GREEN'>('ALL');
  const [baseline, setBaseline] = useState<LiveBaselineRun | null>(() => loadBaseline());
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const benchmarkRows = useMemo(() => runOfflineAudit(BENCHMARK_SCENARIOS, HOSPITALS), []);
  const offline = useMemo(() => summarizeOfflineAudit(benchmarkRows), [benchmarkRows]);
  const live = useMemo(() => (baseline ? summarizeLiveBaseline(baseline) : null), [baseline]);
  const liveById = useMemo(
    () => new Map((baseline?.rows ?? []).map((r) => [r.scenarioId, r])),
    [baseline]
  );

  const drillSecs = incidentLogs.map((l) => l.completionSec).sort((a, b) => a - b);
  const medianSec = drillSecs.length ? drillSecs[Math.floor((drillSecs.length - 1) / 2)] : null;
  const under30 = drillSecs.filter((s) => s <= 30).length;

  const showFlash = (msg: string) => {
    setFlash(msg);
    setTimeout(() => setFlash(null), 2400);
  };

  const handleRunBaseline = async () => {
    if (!navigator.onLine) {
      showFlash('You are offline — the live baseline needs internet.');
      return;
    }
    setProgress({ done: 0, total: BENCHMARK_SCENARIOS.length });
    const run = await runLiveOsrmBaseline(BENCHMARK_SCENARIOS, HOSPITALS, (done, total) =>
      setProgress({ done, total })
    );
    setBaseline(run);
    try {
      localStorage.setItem(BASELINE_KEY, JSON.stringify(run));
    } catch {
      // ignore quota errors
    }
    setProgress(null);
  };

  const filteredRows =
    tierFilter === 'ALL'
      ? benchmarkRows
      : benchmarkRows.filter((row) => row.triage.level === tierFilter);

  const btn =
    'inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#181E28] px-3 py-1.5 text-xs font-semibold text-[#F4F6F8] hover:border-amber-400/60 hover:bg-[#222B38] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-wait';

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F4F6F8] sm:text-3xl">
            Scenario Stress-Test &amp; Honest Failure Audit
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm text-[#9BA4B2]">
            {offline.total} simulated NH-32 crash scenarios (day/night, online/dead-zone, Red/Yellow/Green). Every number
            below is computed live in your browser — nothing is pre-filled.
          </p>
        </div>
        {flash && <span className="text-xs font-semibold text-amber-300">{flash}</span>}
      </div>

      {/* Measured outcomes */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Measured outcomes">
        <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5">
          <p className="text-xs font-medium text-[#9BA4B2]">Secondary transfers avoided (simulated)</p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-amber-400 tabular-nums">
            {offline.transfersAvoided} / {offline.nearestWouldFail}
          </p>
          <p className="mt-1.5 text-xs text-[#9BA4B2]">
            Of {offline.severeCases} Red/Yellow cases, {offline.nearestWouldFail} had a nearest facility missing a
            required capability; GoldenHour redirected {offline.transfersAvoided}. Depends on registry accuracy.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5">
          <p className="text-xs font-medium text-[#9BA4B2]">Offline fallback vs live OSRM</p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-emerald-400 tabular-nums">
            {live && live.measured > 0 ? `${live.topMatches} / ${live.measured} (${live.topMatchPct}%)` : 'Not measured'}
          </p>
          <p className="mt-1.5 text-xs text-[#9BA4B2]">
            {live && live.measured > 0
              ? `Same top hospital. Mean ETA error ${live.meanAbsEtaErrorMin} min (max ${live.maxAbsEtaErrorMin}). Measured ${baseline!.measuredAtIso.slice(0, 10)}.`
              : 'Press “Run live OSRM baseline” below while online to measure this.'}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5">
          <p className="text-xs font-medium text-[#9BA4B2]">Triage rule regression check</p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-[#F4F6F8] tabular-nums">
            {offline.triageRegressionPass} / {offline.total}
          </p>
          <p className="mt-1.5 text-xs text-[#9BA4B2]">
            Scenarios whose tier matches the expected tier. Confirms the rules behave as designed — not clinical accuracy.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5">
          <p className="text-xs font-medium text-[#9BA4B2]">Triage completion time (your drills)</p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-[#F4F6F8] tabular-nums">
            {medianSec !== null ? `${medianSec}s median` : 'No drills yet'}
          </p>
          <p className="mt-1.5 text-xs text-[#9BA4B2]">
            {incidentLogs.length > 0
              ? `${under30} of ${incidentLogs.length} drill${incidentLogs.length === 1 ? '' : 's'} finished within the 30s target.`
              : 'Answer all 5 checks on the Triage tab (by hand, not quick-fill) to log a timed drill.'}
          </p>
        </div>
      </section>

      {/* Live baseline controls */}
      <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-[#11151C] p-4 text-xs">
        <Radar className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
        <span className="min-w-[220px] flex-1 text-[#C5CCD6]">
          Runs all {offline.total} scenarios through the public OSRM router (≈1 per second) and compares its top hospital
          and ETA with the offline Haversine × 1.35 estimate.
        </span>
        <button type="button" className={btn} onClick={handleRunBaseline} disabled={progress !== null}>
          <Play className="h-3 w-3 text-emerald-400" aria-hidden="true" />
          {progress ? `Measuring ${progress.done}/${progress.total}…` : baseline ? 'Re-run live OSRM baseline' : 'Run live OSRM baseline'}
        </button>
        {baseline && (
          <button
            type="button"
            className={btn}
            onClick={async () => showFlash((await copyText(liveBaselineToMarkdown(baseline))) ? 'Baseline table copied' : 'Copy failed')}
          >
            <Copy className="h-3 w-3" aria-hidden="true" />
            Copy results (Markdown)
          </button>
        )}
      </section>

      {/* Scenario table */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#F4F6F8]">{offline.total} structured NH-32 crash scenarios</h2>
            <p className="text-xs text-[#9BA4B2]">
              Click Load to replay a scenario's flags, location and network condition in the live app.
            </p>
          </div>

          <div className="inline-flex items-center rounded-lg border border-white/10 bg-[#11151C] p-1">
            {(['ALL', 'RED', 'YELLOW', 'GREEN'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setTierFilter(tier)}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  tierFilter === tier ? 'bg-[#222B38] text-white' : 'text-[#9BA4B2] hover:text-white'
                }`}
              >
                {tier === 'ALL' ? `All (${offline.total})` : tier}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#11151C]">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="border-b border-white/10 bg-[#141922] text-[#9BA4B2]">
              <tr>
                <th className="px-4 py-3 font-semibold">Case</th>
                <th className="px-4 py-3 font-semibold">Condition</th>
                <th className="px-4 py-3 font-semibold">Tier</th>
                <th className="px-4 py-3 font-semibold">Nearest facility</th>
                <th className="px-4 py-3 font-semibold">GoldenHour pick (offline)</th>
                <th className="px-4 py-3 font-semibold">Live OSRM pick</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {filteredRows.map(({ scenario, triage, evaluation, triageMatchesExpected }) => {
                const tierColor =
                  triage.level === 'RED' ? 'text-red-400' : triage.level === 'YELLOW' ? 'text-amber-400' : 'text-emerald-400';
                const lv = liveById.get(scenario.id);

                return (
                  <tr key={scenario.id} className="hover:bg-white/[0.025] transition-colors">
                    <td className="px-4 py-3.5 align-top">
                      <div className="font-mono text-[11px] text-[#9BA4B2]">{scenario.id} · KM {scenario.highwayKm}</div>
                      <div className="mt-0.5 font-semibold text-[#F4F6F8]">{scenario.name}</div>
                      <div className="mt-0.5 text-[#9BA4B2]">{scenario.description}</div>
                    </td>
                    <td className="px-4 py-3.5 align-top whitespace-nowrap text-[#C5CCD6]">
                      <div>{scenario.timeOfDay}</div>
                      <div className="text-[#9BA4B2]">{scenario.networkCondition}</div>
                    </td>
                    <td className="px-4 py-3.5 align-top whitespace-nowrap">
                      <span className={`font-mono font-bold ${tierColor}`}>{triage.level}</span>
                      {!triageMatchesExpected && (
                        <div className="text-red-400">expected {scenario.expectedTriage}</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <div className="font-medium text-[#E2E8F0]">{evaluation.nearestByDistance.hospital.shortName}</div>
                      <div className="font-mono text-[#9BA4B2] tabular-nums">
                        {evaluation.nearestByDistance.estimatedRoadKm} km ·{' '}
                        {evaluation.nearestByDistance.capabilityPenaltyMin > 0 ? (
                          <span className="text-red-400">
                            Missing {evaluation.nearestByDistance.missingCapabilities.slice(0, 2).join(', ')}
                          </span>
                        ) : (
                          <span className="text-emerald-400">Capable</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex items-center gap-1.5 font-semibold text-[#F4F6F8]">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                        <span>{evaluation.recommended.hospital.shortName}</span>
                      </div>
                      <div className="font-mono text-[#9BA4B2] tabular-nums">
                        ETA {evaluation.recommended.travelTimeMin}m · {evaluation.recommended.estimatedRoadKm} km
                        {evaluation.secondaryTransferAvoided ? ' · transfer avoided' : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      {!lv ? (
                        <span className="text-[#6B7480]">—</span>
                      ) : !lv.ok ? (
                        <span className="text-amber-300">OSRM failed</span>
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5 font-semibold text-[#F4F6F8]">
                            {lv.topMatch ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 text-red-400 shrink-0" aria-hidden="true" />
                            )}
                            <span>{lv.osrmTopName}</span>
                          </div>
                          <div className="font-mono text-[#9BA4B2] tabular-nums">
                            OSRM {lv.osrmEtaMin}m · offline {lv.offlineEtaMin}m ({lv.etaErrorMin! > 0 ? '+' : ''}
                            {lv.etaErrorMin})
                          </div>
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-top text-right">
                      <button type="button" onClick={() => onLoadScenario(scenario)} className={btn}>
                        <Play className="h-3 w-3 text-amber-400" aria-hidden="true" />
                        Load
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Honest Failure Modes & Limitations Audit */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-[#F4F6F8]">
              Documented Failure Modes &amp; Engineering Mitigations
            </h2>
            <p className="text-xs text-[#9BA4B2]">
              Honest audit of where software alone has limits on rural Indian highways and how GoldenHour Copilot mitigates each risk.
            </p>
          </div>

          <div className="space-y-3">
            {FAILURE_MODES_AUDIT.map((fm) => (
              <div
                key={fm.id}
                className="rounded-2xl border border-white/10 bg-[#11151C] p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-[#9BA4B2]">{fm.id}</span>
                  <span
                    className={`font-semibold ${
                      fm.severity === 'High' ? 'text-red-400' : 'text-amber-400'
                    }`}
                  >
                    {fm.severity} Operational Risk
                  </span>
                </div>
                <h3 className="mt-1 text-sm font-bold text-[#F4F6F8]">{fm.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#C5CCD6]">
                  <strong className="text-[#E2E8F0]">Failure mode:</strong> {fm.mechanism}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#9BA4B2]">
                  <strong className="text-emerald-400">Mitigation:</strong> {fm.mitigation}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Local Offline Session Log + Deployment Rollout Summary */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#F4F6F8]">
                <Clock className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <span>Local Offline Drill Log</span>
              </div>
              {incidentLogs.length > 0 && (
                <span className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={async () => showFlash((await copyText(drillLogToMarkdown(incidentLogs))) ? 'Drill log copied' : 'Copy failed')}
                  className="inline-flex items-center gap-1 text-xs text-[#9BA4B2] hover:text-amber-300 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </button>
                <button
                  type="button"
                  onClick={onClearLogs}
                  className="inline-flex items-center gap-1 text-xs text-[#9BA4B2] hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear
                </button>
                </span>
              )}
            </div>

            {incidentLogs.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-[#9BA4B2]">
                No local triage drills logged yet. Complete all 5 checks in the Triage tab to record completion time and routing outcome in offline browser storage.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-white/8 text-xs">
                {incidentLogs.slice(0, 8).map((log) => (
                  <li key={log.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-2 font-mono tabular-nums">
                      <span
                        className={
                          log.triageLevel === 'RED'
                            ? 'font-bold text-red-400'
                            : log.triageLevel === 'YELLOW'
                            ? 'font-bold text-amber-400'
                            : 'font-bold text-emerald-400'
                        }
                      >
                        {log.triageLevel} · {log.completionSec}s
                      </span>
                      <span className="text-[#9BA4B2]">
                        {new Date(log.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[#E2E8F0]">{log.recommendedHospital}</p>
                    <p className="text-[#9BA4B2]">
                      {log.locationLabel} · {log.routingMode === 'OSRM_ONLINE' ? 'OSRM' : 'Offline ×1.35'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#F4F6F8]">
              <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>State Corridor Rollout Path</span>
            </div>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#C5CCD6]">
              <li>
                <strong className="text-[#F4F6F8]">Zero-Hardware Distribution:</strong> Reflective NHAI highway patrol QR signboards &amp; 108 EMS crew tablets launch the cached PWA directly.
              </li>
              <li>
                <strong className="text-[#F4F6F8]">Registry Maintenance:</strong> District health departments audit hospital CT/Blood Bank/ICU flags weekly via version-controlled JSON updates.
              </li>
              <li>
                <strong className="text-[#F4F6F8]">Estimated Pilot Cost:</strong> ₹15,000–₹25,000 / month per state highway corridor (rough estimate: hosting, SMS gateway, registry upkeep).
              </li>
            </ul>
            <div className="mt-4 flex items-start gap-2 border-t border-white/8 pt-3 text-[11px] text-[#9BA4B2]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
              <span>
                Decision-support aid for bystanders and pre-hospital triage. Always follow live instructions from 108 medical dispatchers.
              </span>
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
};
