import type { CrashScenario, Hospital, RoutingEvaluation, TriageResult } from '../types';
import { evaluateCorridorRouting, rankHospitalsOffline } from './routingEngine';
import { evaluateStartTriage } from './triageEngine';

/* -------------------------------------------------------------------------- */
/* Offline audit: pure, runs anywhere (browser, tests, `npm run audit`)        */
/* -------------------------------------------------------------------------- */

export interface OfflineAuditRow {
  scenario: CrashScenario;
  triage: TriageResult;
  evaluation: RoutingEvaluation;
  triageMatchesExpected: boolean;
}

export function runOfflineAudit(scenarios: CrashScenario[], hospitals: Hospital[]): OfflineAuditRow[] {
  return scenarios.map((scenario) => {
    const triage = evaluateStartTriage(scenario.inputs);
    const evaluation = rankHospitalsOffline(
      scenario.crashLocation,
      hospitals,
      triage,
      scenario.timeOfDay === 'Night'
    );
    return {
      scenario,
      triage,
      evaluation,
      triageMatchesExpected: triage.level === scenario.expectedTriage,
    };
  });
}

export interface OfflineAuditSummary {
  total: number;
  triageRegressionPass: number;
  severeCases: number;
  /** Severe cases where the geographically nearest facility lacks a required capability */
  nearestWouldFail: number;
  /** ...and GoldenHour picked a different, capable hospital instead */
  transfersAvoided: number;
}

export function summarizeOfflineAudit(rows: OfflineAuditRow[]): OfflineAuditSummary {
  const severe = rows.filter((r) => r.triage.level !== 'GREEN');
  return {
    total: rows.length,
    triageRegressionPass: rows.filter((r) => r.triageMatchesExpected).length,
    severeCases: severe.length,
    nearestWouldFail: severe.filter((r) => r.evaluation.nearestByDistance.capabilityPenaltyMin > 0).length,
    transfersAvoided: severe.filter((r) => r.evaluation.secondaryTransferAvoided).length,
  };
}

/* -------------------------------------------------------------------------- */
/* Live OSRM baseline: measures how well the offline fallback agrees with      */
/* real road-network routing. Needs internet; run it from the Audit tab.       */
/* -------------------------------------------------------------------------- */

export interface LiveBaselineRow {
  scenarioId: string;
  ok: boolean;
  error?: string;
  offlineTopId: string;
  offlineTopName: string;
  osrmTopId?: string;
  osrmTopName?: string;
  topMatch?: boolean;
  /** For the hospital OSRM ranked #1: offline ETA minus OSRM ETA (minutes). Positive = offline overestimates. */
  etaErrorMin?: number;
  offlineEtaMin?: number;
  osrmEtaMin?: number;
  /** Same hospital: offline road-km estimate minus OSRM road-km */
  kmError?: number;
}

export interface LiveBaselineRun {
  measuredAtIso: string;
  rows: LiveBaselineRow[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runLiveOsrmBaseline(
  scenarios: CrashScenario[],
  hospitals: Hospital[],
  onProgress?: (done: number, total: number) => void
): Promise<LiveBaselineRun> {
  const rows: LiveBaselineRow[] = [];

  for (let i = 0; i < scenarios.length; i++) {
    const scenario = scenarios[i];
    const triage = evaluateStartTriage(scenario.inputs);
    const night = scenario.timeOfDay === 'Night';
    const offline = rankHospitalsOffline(scenario.crashLocation, hospitals, triage, night);

    const base: LiveBaselineRow = {
      scenarioId: scenario.id,
      ok: false,
      offlineTopId: offline.recommended.hospital.id,
      offlineTopName: offline.recommended.hospital.shortName,
    };

    const online = await evaluateCorridorRouting(scenario.crashLocation, hospitals, triage, {
      forceOffline: false,
      isNightTime: night,
      timeoutMs: 8000,
    });

    if (online.routingMode !== 'OSRM_ONLINE') {
      rows.push({ ...base, error: online.fallbackReason ?? 'OSRM unavailable' });
    } else {
      const osrmTop = online.recommended;
      const offlineSameHospital = offline.ranked.find((r) => r.hospital.id === osrmTop.hospital.id)!;
      rows.push({
        ...base,
        ok: true,
        osrmTopId: osrmTop.hospital.id,
        osrmTopName: osrmTop.hospital.shortName,
        topMatch: osrmTop.hospital.id === offline.recommended.hospital.id,
        offlineEtaMin: offlineSameHospital.travelTimeMin,
        osrmEtaMin: osrmTop.travelTimeMin,
        etaErrorMin: offlineSameHospital.travelTimeMin - osrmTop.travelTimeMin,
        kmError: Number((offlineSameHospital.estimatedRoadKm - osrmTop.estimatedRoadKm).toFixed(1)),
      });
    }

    onProgress?.(i + 1, scenarios.length);
    // The public OSRM demo server asks for <= 1 request/second.
    if (i < scenarios.length - 1) await sleep(1100);
  }

  return { measuredAtIso: new Date().toISOString(), rows };
}

export interface LiveBaselineSummary {
  measured: number;
  failed: number;
  topMatches: number;
  topMatchPct: number | null;
  meanAbsEtaErrorMin: number | null;
  maxAbsEtaErrorMin: number | null;
  meanAbsKmError: number | null;
}

export function summarizeLiveBaseline(run: LiveBaselineRun): LiveBaselineSummary {
  const ok = run.rows.filter((r) => r.ok);
  const abs = ok.map((r) => Math.abs(r.etaErrorMin ?? 0));
  const absKm = ok.map((r) => Math.abs(r.kmError ?? 0));
  const mean = (xs: number[]) => (xs.length ? Number((xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1)) : null);
  const matches = ok.filter((r) => r.topMatch).length;
  return {
    measured: ok.length,
    failed: run.rows.length - ok.length,
    topMatches: matches,
    topMatchPct: ok.length ? Math.round((matches / ok.length) * 100) : null,
    meanAbsEtaErrorMin: mean(abs),
    maxAbsEtaErrorMin: abs.length ? Math.max(...abs) : null,
    meanAbsKmError: mean(absKm),
  };
}

/** Markdown table you can paste straight into the README "Results" section. */
export function liveBaselineToMarkdown(run: LiveBaselineRun): string {
  const s = summarizeLiveBaseline(run);
  const lines = [
    `Measured ${run.measuredAtIso.slice(0, 16).replace('T', ' ')} UTC against router.project-osrm.org`,
    '',
    `- Top-hospital agreement (offline vs OSRM): **${s.topMatches}/${s.measured}${s.topMatchPct !== null ? ` (${s.topMatchPct}%)` : ''}**`,
    `- Mean |ETA error| for the OSRM-chosen hospital: **${s.meanAbsEtaErrorMin ?? '–'} min** (max ${s.maxAbsEtaErrorMin ?? '–'} min)`,
    `- Mean |road-km error|: **${s.meanAbsKmError ?? '–'} km**`,
    s.failed ? `- OSRM calls that failed / timed out: ${s.failed}` : '',
    '',
    '| Case | Offline pick | OSRM pick | Match | Offline ETA | OSRM ETA | Δ min |',
    '|---|---|---|---|---|---|---|',
    ...run.rows.map((r) =>
      r.ok
        ? `| ${r.scenarioId} | ${r.offlineTopName} | ${r.osrmTopName} | ${r.topMatch ? 'yes' : '**no**'} | ${r.offlineEtaMin} | ${r.osrmEtaMin} | ${r.etaErrorMin! > 0 ? '+' : ''}${r.etaErrorMin} |`
        : `| ${r.scenarioId} | ${r.offlineTopName} | – | failed | – | – | ${r.error ?? ''} |`
    ),
  ];
  return lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');
}
