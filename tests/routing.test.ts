import { afterEach, describe, expect, it, vi } from 'vitest';
import hospitalsData from '../src/data/hospitals.json';
import {
  computeCapabilityPenalty,
  estimateOfflineTravel,
  evaluateCorridorRouting,
  haversineKm,
  rankHospitalsOffline,
} from '../src/engine/routingEngine';
import { evaluateStartTriage } from '../src/engine/triageEngine';
import type { Hospital, TriageInputs } from '../src/types';

const HOSPITALS = hospitalsData as Hospital[];
const byId = (id: string) => HOSPITALS.find((h) => h.id === id)!;

const red: TriageInputs = { conscious: false, breathing: true, severeBleeding: false, headNeckInjury: true, trapped: false };
const green: TriageInputs = { conscious: true, breathing: true, severeBleeding: false, headNeckInjury: false, trapped: false };

describe('distance and ETA', () => {
  it('haversine: Chennai -> Chengalpattu is roughly 45-55 km in a straight line', () => {
    const d = haversineKm({ lat: 13.0827, lng: 80.2707 }, { lat: 12.6819, lng: 79.9888 });
    expect(d).toBeGreaterThan(45);
    expect(d).toBeLessThan(55);
  });

  it('offline road distance = straight line × 1.35', () => {
    const r = estimateOfflineTravel({ lat: 12.8, lng: 80.0 }, { lat: 12.7, lng: 79.95 });
    expect(r.estimatedRoadKm).toBeCloseTo(r.straightLineKm * 1.35, 0);
  });

  it('ETA is never below 2 minutes', () => {
    expect(estimateOfflineTravel({ lat: 12.8, lng: 80 }, { lat: 12.8, lng: 80 }).travelTimeMin).toBe(2);
  });
});

describe('capability penalties', () => {
  it('a PHC without CT/ICU is penalised for a RED head injury', () => {
    const p = computeCapabilityPenalty(byId('hosp-guduvanchery-phc'), evaluateStartTriage(red), true);
    expect(p.totalPenalty).toBeGreaterThan(0);
    expect(p.missingCapabilities).toContain('CT Scan');
  });

  it('a GREEN case at a 24x7 clinic carries no penalty', () => {
    const open247 = HOSPITALS.find((h) => h.trauma_level === 3 && h.open_24x7)!;
    expect(computeCapabilityPenalty(open247, evaluateStartTriage(green), false).totalPenalty).toBe(0);
  });
});

describe('ranking', () => {
  const site = { lat: 12.8458, lng: 80.0622, source: 'preset' as const }; // next to Guduvanchery PHC

  it('RED head injury next to a PHC is NOT sent to the PHC', () => {
    const e = rankHospitalsOffline(site, HOSPITALS, evaluateStartTriage(red), true);
    expect(e.nearestByDistance.hospital.id).toBe('hosp-guduvanchery-phc');
    expect(e.recommended.hospital.id).not.toBe('hosp-guduvanchery-phc');
    expect(e.recommended.isCapableMatch).toBe(true);
    expect(e.secondaryTransferAvoided).toBe(true);
  });

  it('GREEN case at the same spot may use the nearby PHC', () => {
    const e = rankHospitalsOffline(site, HOSPITALS, evaluateStartTriage(green), false);
    expect(e.recommended.hospital.id).toBe('hosp-guduvanchery-phc');
    expect(e.secondaryTransferAvoided).toBe(false);
  });

  it('ranks are 1..n with no gaps', () => {
    const e = rankHospitalsOffline(site, HOSPITALS, evaluateStartTriage(red), true);
    expect(e.ranked.map((r) => r.rank)).toEqual(HOSPITALS.map((_, i) => i + 1));
  });
});

describe('online -> offline fallback', () => {
  afterEach(() => vi.unstubAllGlobals());
  const site = { lat: 12.7629, lng: 80.0041, source: 'preset' as const };

  it('falls back to Haversine when OSRM errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    const e = await evaluateCorridorRouting(site, HOSPITALS, evaluateStartTriage(red), { forceOffline: false, isNightTime: true });
    expect(e.routingMode).toBe('HAVERSINE_OFFLINE');
    expect(e.fallbackReason).toMatch(/fallback/i);
  });

  it('uses OSRM durations when the server answers', async () => {
    const n = HOSPITALS.length;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          code: 'Ok',
          durations: [Array.from({ length: n }, (_, i) => 600 + i * 60)],
          distances: [Array.from({ length: n }, (_, i) => 8000 + i * 1000)],
        }),
      })
    );
    const e = await evaluateCorridorRouting(site, HOSPITALS, evaluateStartTriage(red), { forceOffline: false, isNightTime: true });
    expect(e.routingMode).toBe('OSRM_ONLINE');
    expect(e.ranked.find((r) => r.hospital.id === HOSPITALS[0].id)!.travelTimeMin).toBe(10);
  });

  it('forceOffline never touches the network', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    await evaluateCorridorRouting(site, HOSPITALS, evaluateStartTriage(red), { forceOffline: true, isNightTime: true });
    expect(f).not.toHaveBeenCalled();
  });
});
