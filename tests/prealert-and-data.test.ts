import { describe, expect, it } from 'vitest';
import hospitalsData from '../src/data/hospitals.json';
import { BENCHMARK_SCENARIOS } from '../src/data/scenarios';
import { runOfflineAudit } from '../src/engine/auditEngine';
import { buildPreAlertPayload } from '../src/engine/preAlertEngine';
import { rankHospitalsOffline } from '../src/engine/routingEngine';
import { evaluateStartTriage } from '../src/engine/triageEngine';
import type { Hospital } from '../src/types';

const HOSPITALS = hospitalsData as Hospital[];

describe('pre-alert packet', () => {
  const triage = evaluateStartTriage({ conscious: true, breathing: true, severeBleeding: true, headNeckInjury: false, trapped: false });
  const loc = { lat: 12.76291, lng: 80.00412, source: 'gps' as const };
  const routing = rankHospitalsOffline(loc, HOSPITALS, triage, true);
  const p = buildPreAlertPayload({ incidentId: 'GH-1234', triage, location: loc, selectedHospital: routing.recommended, triageSeconds: 21 });

  it('SMS carries tier, flags, GPS and destination', () => {
    expect(p.smsText).toContain('RED');
    expect(p.smsText).toContain('SEVERE_BLEED');
    expect(p.smsText).toContain('12.76291,80.00412');
    expect(p.smsText).toContain(routing.recommended.hospital.shortName);
  });

  it('SMS stays within 3 GSM segments (≤ 459 chars)', () => {
    expect(p.smsText.length).toBeLessThanOrEqual(459);
  });

  it('QR payload is valid JSON with the same incident id', () => {
    expect(JSON.parse(p.qrJsonString).id).toBe('GH-1234');
  });

  it('sms: links are URL-encoded', () => {
    expect(p.smsUri108.startsWith('sms:108?body=')).toBe(true);
    expect(p.smsUri108).not.toContain('\n');
  });
});

describe('hospital registry shape', () => {
  it('every record has the fields the router needs', () => {
    for (const h of HOSPITALS) {
      expect(typeof h.lat).toBe('number');
      expect(typeof h.lng).toBe('number');
      expect([1, 2, 3]).toContain(h.trauma_level);
      expect(typeof h.verified).toBe('boolean');
    }
  });

  it('ids are unique', () => {
    expect(new Set(HOSPITALS.map((h) => h.id)).size).toBe(HOSPITALS.length);
  });

  it('a record marked verified must say when and from where', () => {
    for (const h of HOSPITALS.filter((x) => x.verified)) {
      expect(h.last_verified, h.id).toBeTruthy();
      expect(h.source, h.id).toBeTruthy();
    }
  });

  it('all coordinates sit inside the Chennai–Melmaruvathur corridor box', () => {
    for (const h of HOSPITALS) {
      expect(h.lat).toBeGreaterThan(12.3);
      expect(h.lat).toBeLessThan(13.15);
      expect(h.lng).toBeGreaterThan(79.7);
      expect(h.lng).toBeLessThan(80.35);
    }
  });
});

describe('benchmark scenarios', () => {
  const rows = runOfflineAudit(BENCHMARK_SCENARIOS, HOSPITALS);

  it.each(rows.map((r) => [r.scenario.id, r] as const))('%s tier matches expected', (_id, r) => {
    expect(r.triage.level).toBe(r.scenario.expectedTriage);
  });

  it('every RED/YELLOW scenario ends at a hospital with all required capabilities', () => {
    for (const r of rows.filter((x) => x.triage.level !== 'GREEN')) {
      expect(r.evaluation.recommended.isCapableMatch, r.scenario.id).toBe(true);
    }
  });
});
