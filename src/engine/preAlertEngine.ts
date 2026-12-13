import type { Coordinates, RankedHospital, TriageResult } from '../types';

export interface PreAlertPayload {
  incidentId: string;
  timestampIso: string;
  smsText: string;
  smsUri108: string;
  smsUri112: string;
  whatsappUri: string;
  qrJsonString: string;
  qrObject: {
    v: number;
    id: string;
    ts: string;
    triage: string;
    flags: string[];
    gps: [number, number];
    hosp: string;
    hospId: string;
    etaMin: number;
    roadKm: number;
    mode: 'OSRM' | 'OFFLINE';
    prep: string[];
  };
}

export function buildPreAlertPayload(params: {
  incidentId: string;
  triage: TriageResult;
  location: Coordinates;
  selectedHospital: RankedHospital;
  triageSeconds: number | null;
}): PreAlertPayload {
  const { incidentId, triage, location, selectedHospital, triageSeconds } = params;
  const now = new Date();
  const timestampIso = now.toISOString();
  const latStr = location.lat.toFixed(5);
  const lngStr = location.lng.toFixed(5);
  const mapsLink = `https://maps.google.com/?q=${latStr},${lngStr}`;
  const modeShort = selectedHospital.routingMode === 'OSRM_ONLINE' ? 'OSRM' : 'OFFLINE';

  const flagsCompact = triage.injuryCodes.join(',');
  const prepCompact = triage.erPrepFlags.slice(0, 3).join(', ');
  const timingStr = triageSeconds !== null ? ` (${triageSeconds}s triage)` : '';

  const smsText = [
    `[108 TRAUMA PRE-ALERT ${incidentId}]`,
    `START: ${triage.level}${timingStr}`,
    `FLAGS: ${flagsCompact}`,
    `GPS: ${latStr},${lngStr} ${mapsLink}`,
    `DEST: ${selectedHospital.hospital.shortName} (L${selectedHospital.hospital.trauma_level}) ETA ${selectedHospital.travelTimeMin}m / ${selectedHospital.estimatedRoadKm}km [${modeShort}]`,
    `ER PREP: ${prepCompact}`,
  ].join('\n');

  const encoded = encodeURIComponent(smsText);

  const qrObject = {
    v: 1,
    id: incidentId,
    ts: timestampIso,
    triage: triage.level,
    flags: triage.injuryCodes,
    gps: [Number(latStr), Number(lngStr)] as [number, number],
    hosp: selectedHospital.hospital.shortName,
    hospId: selectedHospital.hospital.id,
    etaMin: selectedHospital.travelTimeMin,
    roadKm: selectedHospital.estimatedRoadKm,
    mode: modeShort as 'OSRM' | 'OFFLINE',
    prep: triage.erPrepFlags,
  };

  return {
    incidentId,
    timestampIso,
    smsText,
    smsUri108: `sms:108?body=${encoded}`,
    smsUri112: `sms:112?body=${encoded}`,
    whatsappUri: `https://wa.me/?text=${encoded}`,
    qrJsonString: JSON.stringify(qrObject),
    qrObject,
  };
}
