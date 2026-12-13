import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Navigation,
  Radio,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { TRIAGE_QUESTIONS } from '../engine/triageEngine';
import type { RoutingEvaluation, TriageInputs, TriageResult } from '../types';

interface TriageViewProps {
  inputs: TriageInputs;
  triage: TriageResult;
  routing: RoutingEvaluation | null;
  elapsedSeconds: number | null;
  isTimerRunning: boolean;
  onAnswer: (key: keyof TriageInputs, value: boolean) => void;
  onReset: () => void;
  onApplyQuickCase: (preset: 'head-helmet' | 'severe-bleed' | 'minor') => void;
  onNavigateTab: (tab: 'route' | 'prealert') => void;
}

const LEVEL_STYLES = {
  RED: {
    container: 'border-red-500/45 bg-red-950/35',
    heading: 'text-red-400',
    icon: AlertOctagon,
    bar: 'bg-red-500',
  },
  YELLOW: {
    container: 'border-amber-500/45 bg-amber-950/30',
    heading: 'text-amber-400',
    icon: AlertTriangle,
    bar: 'bg-amber-400',
  },
  GREEN: {
    container: 'border-emerald-500/40 bg-emerald-950/25',
    heading: 'text-emerald-400',
    icon: CheckCircle2,
    bar: 'bg-emerald-500',
  },
} as const;

export const TriageView: React.FC<TriageViewProps> = ({
  inputs,
  triage,
  routing,
  elapsedSeconds,
  isTimerRunning,
  onAnswer,
  onReset,
  onApplyQuickCase,
  onNavigateTab,
}) => {
  const levelStyle = LEVEL_STYLES[triage.level];
  const LevelIcon = levelStyle.icon;

  const requiredLabels: string[] = [];
  if (triage.required.ct) requiredLabels.push('CT Scan');
  if (triage.required.bloodBank) requiredLabels.push('Blood Bank');
  if (triage.required.icu) requiredLabels.push('ICU');
  if (triage.required.orthoNeuro) requiredLabels.push('Ortho / Neuro OT');
  if (requiredLabels.length === 0) requiredLabels.push('24x7 Basic Casualty');

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* LEFT COLUMN: 5 Binary Triage Checks */}
      <section className="lg:col-span-7 space-y-5" aria-labelledby="triage-heading">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h1 id="triage-heading" className="text-2xl font-bold tracking-tight text-[#F4F6F8] sm:text-3xl">
              30-Second Bystander Triage
            </h1>
            <p className="mt-1.5 text-sm text-[#9BA4B2]">
              Answer 5 rapid checks to get immediate stabilization actions and trauma-matched routing.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-sm font-mono tabular-nums text-[#C5CCD6]">
              <Clock className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>
                {elapsedSeconds === null ? '00s' : `${String(elapsedSeconds).padStart(2, '0')}s`}
                {isTimerRunning ? ' active' : triage.isComplete ? ' done' : ' · target <30s'}
              </span>
            </div>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-[#C5CCD6] hover:bg-white/5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>

        {/* Quick demo triggers for evaluators & rapid drill testing */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#9BA4B2]">
          <span className="mr-1 font-medium text-[#C5CCD6]">Quick test cases:</span>
          <button
            type="button"
            onClick={() => onApplyQuickCase('head-helmet')}
            className="min-h-[36px] rounded-lg border border-white/10 bg-[#11151C] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] hover:border-white/25 hover:bg-[#181E28] transition-colors whitespace-nowrap cursor-pointer"
          >
            Helmet Impact + Unconscious
          </button>
          <button
            type="button"
            onClick={() => onApplyQuickCase('severe-bleed')}
            className="min-h-[36px] rounded-lg border border-white/10 bg-[#11151C] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] hover:border-white/25 hover:bg-[#181E28] transition-colors whitespace-nowrap cursor-pointer"
          >
            Severe Highway Bleeding
          </button>
          <button
            type="button"
            onClick={() => onApplyQuickCase('minor')}
            className="min-h-[36px] rounded-lg border border-white/10 bg-[#11151C] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] hover:border-white/25 hover:bg-[#181E28] transition-colors whitespace-nowrap cursor-pointer"
          >
            Alert Minor Injury
          </button>
        </div>

        {/* Progress Track */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#9BA4B2] tabular-nums">
            <span>Checklist progress</span>
            <span className="font-mono text-[#E2E8F0]">{triage.answeredCount} / 5 checks completed</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
            <div
              className={`h-full transition-transform duration-200 origin-left ${triage.answeredCount > 0 ? levelStyle.bar : 'bg-white/25'}`}
              style={{ transform: `scaleX(${Math.max(0.04, triage.answeredCount / 5)})` }}
            />
          </div>
        </div>

        {/* 5 High-Contrast Binary Check Rows */}
        <div className="space-y-3">
          {TRIAGE_QUESTIONS.map((q) => {
            const currentVal = inputs[q.key];
            const isYesSelected = currentVal === true;
            const isNoSelected = currentVal === false;

            const yesIsDanger = q.dangerAnswer === true;
            const noIsDanger = q.dangerAnswer === false;

            return (
              <div
                key={q.key}
                className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
                  currentVal === null
                    ? 'border-white/10 bg-[#11151C]'
                    : (currentVal === q.dangerAnswer)
                    ? 'border-red-500/35 bg-[#151218]'
                    : 'border-white/15 bg-[#11151C]'
                }`}
              >
                <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-mono text-xs font-semibold text-[#9BA4B2] tabular-nums">
                        0{q.stepNumber}.
                      </span>
                      <h2 className="text-base font-bold text-[#F4F6F8] sm:text-lg">
                        {q.question}
                      </h2>
                    </div>
                    <p className="mt-1 text-sm text-[#9BA4B2] leading-snug">
                      {q.prompt}
                    </p>
                  </div>

                  {/* Large tactile binary buttons (>= 52px high for shaky hands at night) */}
                  <div className="grid grid-cols-2 gap-2.5 sm:w-[270px] shrink-0">
                    <button
                      type="button"
                      onClick={() => onAnswer(q.key, true)}
                      aria-pressed={isYesSelected}
                      className={`min-h-[56px] rounded-xl border px-3 py-2.5 text-base font-bold transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap ${
                        isYesSelected
                          ? yesIsDanger
                            ? 'border-red-400 bg-red-600 text-white'
                            : 'border-emerald-400 bg-emerald-600 text-white'
                          : 'border-white/14 bg-[#181E28] text-[#E2E8F0] hover:border-white/30 hover:bg-[#202836]'
                      }`}
                    >
                      {q.yesLabel}
                    </button>

                    <button
                      type="button"
                      onClick={() => onAnswer(q.key, false)}
                      aria-pressed={isNoSelected}
                      className={`min-h-[56px] rounded-xl border px-3 py-2.5 text-base font-bold transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap ${
                        isNoSelected
                          ? noIsDanger
                            ? 'border-red-400 bg-red-600 text-white'
                            : 'border-emerald-400 bg-emerald-600 text-white'
                          : 'border-white/14 bg-[#181E28] text-[#E2E8F0] hover:border-white/30 hover:bg-[#202836]'
                      }`}
                    >
                      {q.noLabel}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* RIGHT COLUMN: Live START Triage Output, Safe First-Aid & Matched Hospital */}
      <aside className="lg:col-span-5 space-y-5 lg:sticky lg:top-20" aria-label="Triage determination and stabilization guidance">
        {/* START Triage Summary Card */}
        <div className={`rounded-2xl border p-5 sm:p-6 ${levelStyle.container}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <LevelIcon className={`h-6 w-6 shrink-0 ${levelStyle.heading}`} aria-hidden="true" />
              <div>
                <p className="text-xs font-medium text-[#C5CCD6]">
                  START-based Triage {triage.isComplete ? '· Final' : '· Live Preliminary'}
                </p>
                <h2 className={`mt-0.5 text-xl font-extrabold tracking-tight ${levelStyle.heading}`}>
                  {triage.title}
                </h2>
              </div>
            </div>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-[#E2E8F0]">
            {triage.subtitle}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[#C5CCD6]">
            {triage.rationale}
          </p>

          <div className="mt-4 border-t border-white/10 pt-3.5 text-xs">
            <span className="text-[#9BA4B2]">Required hospital readiness: </span>
            <span className="font-semibold text-[#F4F6F8]">
              {requiredLabels.join(' · ')}
            </span>
          </div>
        </div>

        {/* Immediate Safe First-Aid & Stabilization Actions */}
        <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#F4F6F8]">
              Immediate Safe Bystander Actions
            </h3>
            <span className="text-xs font-mono text-[#9BA4B2] tabular-nums">
              {triage.instructions.length} steps
            </span>
          </div>

          <ol className="mt-4 space-y-4">
            {triage.instructions.map((step, index) => (
              <li
                key={step.id}
                className="border-b border-white/8 pb-4 last:border-b-0 last:pb-0"
              >
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs font-bold text-amber-400 tabular-nums">
                    0{index + 1}.
                  </span>
                  <h4 className="text-sm font-bold text-[#F4F6F8]">
                    {step.title}
                  </h4>
                </div>
                <p className="mt-1.5 pl-6 text-sm leading-relaxed text-[#C5CCD6]">
                  {step.action}
                </p>
                {step.caution && (
                  <p className="mt-2 pl-6 text-xs font-medium text-amber-300">
                    Caution: {step.caution}
                  </p>
                )}
              </li>
            ))}
          </ol>

          {/* Explicit Safety Guardrails */}
          <div className="mt-5 border-t border-white/10 pt-4">
            <div className="flex items-center gap-2 text-xs font-bold text-red-400">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Critical Safety Guardrails (Do Not)</span>
            </div>
            <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-[#C5CCD6]">
              {triage.doNotList.map((rule, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-red-400 font-bold" aria-hidden="true">×</span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Live Matched Trauma Hospital Bridge Card */}
        {routing && (
          <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5">
            <div className="flex items-center justify-between gap-2 text-xs text-[#9BA4B2]">
              <span>Recommended Trauma Destination</span>
              <span className="font-mono tabular-nums text-[#E2E8F0]">
                {routing.routingMode === 'OSRM_ONLINE' ? 'OSRM Driving' : 'Offline Haversine × 1.35'}
              </span>
            </div>

            <div className="mt-2.5 flex items-baseline justify-between gap-3">
              <h3 className="text-base font-bold text-[#F4F6F8]">
                {routing.recommended.hospital.name}
              </h3>
              <span className="font-mono text-lg font-bold text-amber-400 tabular-nums shrink-0">
                {routing.recommended.travelTimeMin} min
              </span>
            </div>

            <p className="mt-1 text-xs text-[#9BA4B2] tabular-nums">
              Level {routing.recommended.hospital.trauma_level} · {routing.recommended.estimatedRoadKm} km · Score {routing.recommended.totalScore}
              {routing.secondaryTransferAvoided
                ? ` · Skips ${routing.nearestByDistance.hospital.shortName} (lacks ${routing.nearestByDistance.missingCapabilities.join(', ')})`
                : ''}
            </p>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onNavigateTab('route')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F4F6F8] px-4 py-2.5 text-sm font-bold text-[#090B0E] hover:bg-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                View Trauma Route
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('prealert')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#181E28] px-4 py-2.5 text-sm font-bold text-[#F4F6F8] hover:bg-[#232C3A] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Radio className="h-4 w-4 text-amber-400" aria-hidden="true" />
                108 Pre-Alert &amp; QR
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
