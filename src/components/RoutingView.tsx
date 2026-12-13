import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Crosshair,
  MapPin,
  Phone,
  Radio,
  ShieldCheck,
  X,
} from 'lucide-react';
import { CRASH_PRESETS } from '../data/scenarios';
import { ROAD_CIRCUITY_FACTOR } from '../engine/routingEngine';
import type { Coordinates, RankedHospital, RoutingEvaluation, TriageResult } from '../types';
import { CorridorMap } from './CorridorMap';

interface RoutingViewProps {
  triage: TriageResult;
  crashLocation: Coordinates;
  routing: RoutingEvaluation;
  selectedHospitalId: string;
  isLoadingRoute: boolean;
  isOfflineActive: boolean;
  gpsStatus: string | null;
  onRequestGps: () => void;
  onSelectPreset: (presetId: string) => void;
  onMapPickLocation: (lat: number, lng: number) => void;
  onSelectHospital: (hospitalId: string) => void;
  onOpenPreAlert: () => void;
}

export const RoutingView: React.FC<RoutingViewProps> = ({
  triage,
  crashLocation,
  routing,
  selectedHospitalId,
  isLoadingRoute,
  isOfflineActive,
  gpsStatus,
  onRequestGps,
  onSelectPreset,
  onMapPickLocation,
  onSelectHospital,
  onOpenPreAlert,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'capable'>('all');

  const visibleHospitals =
    filterMode === 'capable'
      ? routing.ranked.filter((r) => r.isCapableMatch)
      : routing.ranked;

  const activeHospital: RankedHospital =
    routing.ranked.find((r) => r.hospital.id === selectedHospitalId) ?? routing.recommended;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F4F6F8] sm:text-3xl">
            Trauma-Capability Hospital Routing
          </h1>
          <p className="mt-1.5 text-sm text-[#9BA4B2]">
            Ranks 18 NH-32 corridor hospitals by Time-to-Definitive-Care rather than raw clinic proximity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRequestGps}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-[#181E28] px-4 py-2 text-xs font-semibold text-[#F4F6F8] hover:bg-[#232C3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Crosshair className="h-4 w-4 text-amber-400" aria-hidden="true" />
            Use Live GPS
          </button>
          <button
            type="button"
            onClick={onOpenPreAlert}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F4F6F8] px-4 py-2 text-xs font-bold text-[#090B0E] hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Radio className="h-4 w-4" aria-hidden="true" />
            Send Pre-Alert for {activeHospital.hospital.shortName}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Manual Pin / Milepost Fallback Selector */}
      <div className="rounded-2xl border border-white/10 bg-[#11151C] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-[#E2E8F0]">
            <MapPin className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>Crash Pin Fallback (NH-32 Highway Mileposts)</span>
          </div>
          <span className="font-mono text-[#9BA4B2] tabular-nums">
            {gpsStatus ?? `Active: ${crashLocation.label ?? 'Manual Map Pin'}`}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {CRASH_PRESETS.map((preset) => {
            const isActive =
              Math.abs(crashLocation.lat - preset.lat) < 0.002 &&
              Math.abs(crashLocation.lng - preset.lng) < 0.002;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                    : 'border-white/10 bg-[#181E28] text-[#C5CCD6] hover:border-white/25 hover:text-white'
                }`}
              >
                {preset.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Split: Map + Scoring Engine on Left, Ranked Hospitals on Right */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Secondary-Transfer Avoidance Callout */}
          {routing.secondaryTransferAvoided ? (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-950/25 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-amber-200">
                    Secondary Transfer Avoided — Skipped Closer Under-Equipped Clinic
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#E2E8F0]">
                    Blind nearest-distance routing would send this <strong>{triage.level}</strong> victim to{' '}
                    <strong>{routing.nearestByDistance.hospital.name}</strong> ({routing.nearestByDistance.estimatedRoadKm} km,{' '}
                    {routing.nearestByDistance.travelTimeMin} min), which lacks{' '}
                    <strong>{routing.nearestByDistance.missingCapabilities.join(', ')}</strong> (+{routing.nearestByDistance.capabilityPenaltyMin} min penalty).
                    GoldenHour Copilot routes directly to <strong>{routing.recommended.hospital.name}</strong> ({routing.recommended.travelTimeMin} min, zero capability mismatch).
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/20 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-emerald-300">
                    Nearest Facility Matches Required Trauma Capability
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#E2E8F0]">
                    <strong>{routing.recommended.hospital.name}</strong> ({routing.recommended.estimatedRoadKm} km,{' '}
                    {routing.recommended.travelTimeMin} min) satisfies all required capabilities for this <strong>{triage.level}</strong> case with zero capability penalty.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Interactive Leaflet Map */}
          <CorridorMap
            crashLocation={crashLocation}
            routing={routing}
            selectedHospitalId={activeHospital.hospital.id}
            isOfflineActive={isOfflineActive || routing.routingMode === 'HAVERSINE_OFFLINE'}
            onMapPickLocation={onMapPickLocation}
            onSelectHospital={onSelectHospital}
          />

          {/* Transparent Composite Scoring Model Explanation */}
          <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#F4F6F8]">
                Composite Routing Score Formula
              </h3>
              <span className="font-mono text-xs text-amber-400 tabular-nums">
                {isLoadingRoute
                  ? 'Querying OSRM...'
                  : routing.routingMode === 'OSRM_ONLINE'
                  ? 'Engine: OSRM Live Driving ETA'
                  : `Engine: Offline Haversine × ${ROAD_CIRCUITY_FACTOR}`}
              </span>
            </div>

            <div className="mt-3 rounded-xl border border-white/8 bg-[#090B0E] px-4 py-3 font-mono text-xs text-[#E2E8F0] tabular-nums">
              Total_Score = Travel_Time_Min + Capability_Mismatch_Penalty
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 text-xs text-[#9BA4B2] sm:grid-cols-3 tabular-nums">
              <div>
                <p className="font-semibold text-[#E2E8F0]">Selected Destination</p>
                <p className="mt-0.5">{activeHospital.hospital.shortName}</p>
                <p className="font-mono text-amber-300">
                  {activeHospital.travelTimeMin}m + {activeHospital.capabilityPenaltyMin}m = {activeHospital.totalScore}
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#E2E8F0]">Penalty Weights</p>
                <p className="mt-0.5">Blood +50 · CT +45 · ICU +35</p>
                <p>Neuro/Ortho +30 · Closed +60</p>
              </div>
              <div>
                <p className="font-semibold text-[#E2E8F0]">Connectivity Fallback</p>
                <p className="mt-0.5">
                  {routing.fallbackReason ?? 'Live OSRM road polyline & driving times active.'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Ranked Hospital Cards */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#F4F6F8] tabular-nums">
              Ranked Corridor Facilities ({visibleHospitals.length})
            </h2>

            {/* Functional segmented filter control */}
            <div className="inline-flex items-center rounded-lg border border-white/10 bg-[#11151C] p-1">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-[#222B38] text-white'
                    : 'text-[#9BA4B2] hover:text-white'
                }`}
              >
                All ({routing.ranked.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('capable')}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  filterMode === 'capable'
                    ? 'bg-[#222B38] text-white'
                    : 'text-[#9BA4B2] hover:text-white'
                }`}
              >
                Capable ({routing.ranked.filter((r) => r.isCapableMatch).length})
              </button>
            </div>
          </div>

          <div className="space-y-3 lg:max-h-[760px] lg:overflow-y-auto lg:pr-1">
            {visibleHospitals.map((item) => {
              const h = item.hospital;
              const isSelected = h.id === activeHospital.hospital.id;
              const isTop = item.rank === 1;
              const isSkipped = routing.skippedClinics.some((s) => s.hospital.id === h.id);

              return (
                <div
                  key={h.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectHospital(h.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectHospital(h.id);
                    }
                  }}
                  className={`rounded-2xl border p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-amber-400/75 bg-[#171C26]'
                      : isTop
                      ? 'border-emerald-500/40 bg-[#11151C] hover:border-emerald-400/60'
                      : 'border-white/10 bg-[#11151C] hover:border-white/25'
                  }`}
                >
                  {/* Top unboxed metadata kicker */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#9BA4B2] tabular-nums">
                      #{item.rank} · Trauma Level {h.trauma_level} · KM {h.highwayKm}
                      {isTop ? ' · Recommended' : isSkipped ? ' · Skipped (Closer)' : ''}
                    </span>
                    <span className="font-mono font-bold text-[#F4F6F8] tabular-nums">
                      Score {item.totalScore}
                    </span>
                  </div>

                  {/* Hospital Title & Primary ETA */}
                  <div className="mt-1.5 flex items-baseline justify-between gap-3">
                    <h3 className="text-sm font-bold text-[#F4F6F8] sm:text-base">
                      {h.name}
                    </h3>
                    <span className="font-mono text-base font-extrabold text-amber-400 tabular-nums shrink-0">
                      {item.travelTimeMin} min
                    </span>
                  </div>

                  {/* Distance & Penalty Breakdown */}
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[#9BA4B2] tabular-nums">
                    <span>{item.estimatedRoadKm} km road</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.straightLineKm} km direct</span>
                    <span aria-hidden="true">·</span>
                    <span className={item.capabilityPenaltyMin > 0 ? 'font-semibold text-red-400' : 'text-emerald-400'}>
                      {item.capabilityPenaltyMin > 0
                        ? `+${item.capabilityPenaltyMin}m capability penalty`
                        : 'Zero mismatch penalty'}
                    </span>
                  </div>

                  {/* Clean tabular capability readout (no pill boxes) */}
                  <div className="mt-3 grid grid-cols-5 gap-1 border-t border-white/8 pt-2.5 text-[11px] font-mono">
                    {[
                      { label: 'CT', ok: h.has_ct },
                      { label: 'Blood', ok: h.has_blood_bank },
                      { label: 'ICU', ok: h.has_icu },
                      { label: 'Neuro', ok: h.has_ortho_neuro },
                      { label: '24x7', ok: h.open_24x7 },
                    ].map((cap) => (
                      <span
                        key={cap.label}
                        className={`inline-flex items-center gap-1 ${cap.ok ? 'text-emerald-400' : 'text-[#64748B]'}`}
                      >
                        {cap.ok ? (
                          <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                        ) : (
                          <X className="h-3 w-3 shrink-0" aria-hidden="true" />
                        )}
                        {cap.label}
                      </span>
                    ))}
                  </div>

                  {/* Missing capabilities explicit reason if penalized */}
                  {item.penaltyBreakdown.length > 0 && (
                    <div className="mt-2 flex items-start gap-1.5 text-xs text-red-300/90">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
                      <span>
                        {item.penaltyBreakdown.map((p) => `${p.capability} (+${p.penaltyMin}m)`).join(' · ')}
                      </span>
                    </div>
                  )}

                  {/* Footer row with phone & verified date */}
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/8 pt-2.5 text-xs text-[#9BA4B2]">
                    <span className="truncate">
                      {h.corridorSegment} ·{' '}
                      {h.verified && h.last_verified ? (
                        `Verified ${h.last_verified}`
                      ) : (
                        <span className="text-amber-300/90">Record not yet verified</span>
                      )}
                    </span>
                    {h.verified ? (
                      <a
                        href={`tel:${h.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex min-h-[32px] items-center gap-1 font-mono text-xs font-semibold text-[#E2E8F0] hover:text-amber-300 whitespace-nowrap shrink-0"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        Call ER
                      </a>
                    ) : (
                      <span className="whitespace-nowrap shrink-0 text-[11px] text-[#9BA4B2]">ER no. unverified</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
