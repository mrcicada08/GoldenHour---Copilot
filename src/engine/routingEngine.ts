import type {
  Coordinates,
  Hospital,
  PenaltyItem,
  RankedHospital,
  RoutingEvaluation,
  TriageResult,
} from '../types';

/** Road-circuity multiplier specified in GoldenHour Copilot offline routing model */
export const ROAD_CIRCUITY_FACTOR = 1.35;
/** Average Indian semi-urban/national highway ambulance speed (km/h) for offline ETA estimation */
export const AMBULANCE_AVG_SPEED_KMH = 48;

export const CAPABILITY_PENALTIES = {
  MISSING_BLOOD_BANK: 50,
  MISSING_CT: 45,
  MISSING_ICU: 35,
  MISSING_ORTHO_NEURO: 30,
  NOT_OPEN_24X7: 60,
  TRAUMA_LEVEL_GAP_RED: 25,
  TRAUMA_LEVEL_GAP_YELLOW: 15,
} as const;

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function estimateOfflineTravel(
  origin: { lat: number; lng: number },
  dest: { lat: number; lng: number }
): { straightLineKm: number; estimatedRoadKm: number; travelTimeMin: number } {
  const straightLineKm = haversineKm(origin, dest);
  const estimatedRoadKm = straightLineKm * ROAD_CIRCUITY_FACTOR;
  // Minimum 2 min to account for turnout/access gate entry
  const travelTimeMin = Math.max(2, Math.round((estimatedRoadKm / AMBULANCE_AVG_SPEED_KMH) * 60 + 1.5));
  return {
    straightLineKm: Number(straightLineKm.toFixed(2)),
    estimatedRoadKm: Number(estimatedRoadKm.toFixed(1)),
    travelTimeMin,
  };
}

export function computeCapabilityPenalty(
  hospital: Hospital,
  triage: TriageResult,
  isNightTime: boolean
): { totalPenalty: number; missingCapabilities: string[]; penaltyBreakdown: PenaltyItem[] } {
  const penaltyBreakdown: PenaltyItem[] = [];
  const missingCapabilities: string[] = [];

  const req = triage.required;

  if (req.bloodBank && !hospital.has_blood_bank) {
    missingCapabilities.push('Blood Bank');
    penaltyBreakdown.push({ capability: 'No Blood Bank', penaltyMin: CAPABILITY_PENALTIES.MISSING_BLOOD_BANK });
  }
  if (req.ct && !hospital.has_ct) {
    missingCapabilities.push('CT Scan');
    penaltyBreakdown.push({ capability: 'No CT Scan', penaltyMin: CAPABILITY_PENALTIES.MISSING_CT });
  }
  if (req.icu && !hospital.has_icu) {
    missingCapabilities.push('ICU');
    penaltyBreakdown.push({ capability: 'No ICU', penaltyMin: CAPABILITY_PENALTIES.MISSING_ICU });
  }
  if (req.orthoNeuro && !hospital.has_ortho_neuro) {
    missingCapabilities.push('Ortho/Neuro');
    penaltyBreakdown.push({ capability: 'No Ortho/Neuro OT', penaltyMin: CAPABILITY_PENALTIES.MISSING_ORTHO_NEURO });
  }
  if (!hospital.open_24x7 && (isNightTime || triage.level !== 'GREEN')) {
    missingCapabilities.push('24x7 ER');
    penaltyBreakdown.push({
      capability: isNightTime ? 'Closed at Night (Not 24x7)' : 'Limited Hours (Not 24x7)',
      penaltyMin: CAPABILITY_PENALTIES.NOT_OPEN_24X7,
    });
  }
  if (triage.level === 'RED' && hospital.trauma_level === 3) {
    penaltyBreakdown.push({
      capability: 'Level 3 Clinic (Non-Trauma)',
      penaltyMin: CAPABILITY_PENALTIES.TRAUMA_LEVEL_GAP_RED,
    });
  } else if (triage.level === 'YELLOW' && hospital.trauma_level === 3) {
    penaltyBreakdown.push({
      capability: 'Level 3 Clinic (No Surgical Trauma)',
      penaltyMin: CAPABILITY_PENALTIES.TRAUMA_LEVEL_GAP_YELLOW,
    });
  }

  const totalPenalty = penaltyBreakdown.reduce((sum, item) => sum + item.penaltyMin, 0);
  return { totalPenalty, missingCapabilities, penaltyBreakdown };
}

export function rankHospitalsOffline(
  origin: Coordinates,
  hospitals: Hospital[],
  triage: TriageResult,
  isNightTime: boolean
): RoutingEvaluation {
  const raw = hospitals.map((hospital) => {
    const { straightLineKm, estimatedRoadKm, travelTimeMin } = estimateOfflineTravel(origin, hospital);
    const { totalPenalty, missingCapabilities, penaltyBreakdown } = computeCapabilityPenalty(
      hospital,
      triage,
      isNightTime
    );
    return {
      hospital,
      straightLineKm,
      estimatedRoadKm,
      travelTimeMin,
      capabilityPenaltyMin: totalPenalty,
      totalScore: travelTimeMin + totalPenalty,
      routingMode: 'HAVERSINE_OFFLINE' as const,
      missingCapabilities,
      penaltyBreakdown,
      isCapableMatch: missingCapabilities.length === 0,
    };
  });

  return finalizeRanking(raw, 'HAVERSINE_OFFLINE', null);
}

function finalizeRanking(
  items: Omit<RankedHospital, 'rank' | 'distanceRank'>[],
  routingMode: 'OSRM_ONLINE' | 'HAVERSINE_OFFLINE',
  routeGeometry: [number, number][] | null,
  fallbackReason?: string
): RoutingEvaluation {
  const byDistance = [...items].sort((a, b) => a.estimatedRoadKm - b.estimatedRoadKm);
  const distanceRankMap = new Map<string, number>();
  byDistance.forEach((item, idx) => distanceRankMap.set(item.hospital.id, idx + 1));

  const sortedByScore = [...items].sort((a, b) => {
    if (a.totalScore !== b.totalScore) return a.totalScore - b.totalScore;
    if (a.hospital.trauma_level !== b.hospital.trauma_level) {
      return a.hospital.trauma_level - b.hospital.trauma_level;
    }
    return a.travelTimeMin - b.travelTimeMin;
  });

  const ranked: RankedHospital[] = sortedByScore.map((item, idx) => ({
    ...item,
    rank: idx + 1,
    distanceRank: distanceRankMap.get(item.hospital.id) ?? idx + 1,
  }));

  const recommended = ranked[0];
  const nearestByDistance = ranked.find((r) => r.distanceRank === 1) ?? ranked[0];

  // Skipped clinics = hospitals strictly closer than recommended hospital that had capability penalties
  const skippedClinics = ranked
    .filter(
      (r) =>
        r.hospital.id !== recommended.hospital.id &&
        r.estimatedRoadKm < recommended.estimatedRoadKm &&
        r.capabilityPenaltyMin > 0
    )
    .sort((a, b) => a.estimatedRoadKm - b.estimatedRoadKm);

  const secondaryTransferAvoided =
    recommended.hospital.id !== nearestByDistance.hospital.id && nearestByDistance.capabilityPenaltyMin > 0;

  return {
    ranked,
    recommended,
    nearestByDistance,
    secondaryTransferAvoided,
    skippedClinics,
    routingMode,
    routeGeometry,
    fallbackReason,
  };
}

interface OsrmTableResponse {
  code: string;
  durations?: (number | null)[][];
  distances?: (number | null)[][];
}

interface OsrmRouteResponse {
  code: string;
  routes?: Array<{
    duration: number;
    distance: number;
    geometry?: {
      coordinates: [number, number][];
    };
  }>;
}

export async function evaluateCorridorRouting(
  origin: Coordinates,
  hospitals: Hospital[],
  triage: TriageResult,
  options: {
    forceOffline: boolean;
    isNightTime: boolean;
    /** Abort the OSRM table call after this many ms (default 3500). */
    timeoutMs?: number;
  }
): Promise<RoutingEvaluation> {
  const browserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (options.forceOffline || browserOffline) {
    const offlineResult = rankHospitalsOffline(origin, hospitals, triage, options.isNightTime);
    return {
      ...offlineResult,
      fallbackReason: options.forceOffline
        ? 'Simulated rural dead-zone active (Haversine × 1.35 fallback)'
        : 'Device offline — automatic Haversine × 1.35 fallback active',
    };
  }

  try {
    // Query OSRM Table API for driving durations + distances from crash origin to all corridor hospitals
    const coordsList = [
      `${origin.lng.toFixed(5)},${origin.lat.toFixed(5)}`,
      ...hospitals.map((h) => `${h.lng.toFixed(5)},${h.lat.toFixed(5)}`),
    ].join(';');

    const destIndices = hospitals.map((_, idx) => idx + 1).join(';');
    const tableUrl = `https://router.project-osrm.org/table/v1/driving/${coordsList}?sources=0&destinations=${destIndices}&annotations=duration,distance`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs ?? 3500);

    const tableRes = await fetch(tableUrl, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!tableRes.ok) {
      throw new Error(`OSRM HTTP ${tableRes.status}`);
    }

    const tableData = (await tableRes.json()) as OsrmTableResponse;
    if (tableData.code !== 'Ok' || !tableData.durations?.[0] || !tableData.distances?.[0]) {
      throw new Error('OSRM returned incomplete table');
    }

    const durations = tableData.durations[0];
    const distances = tableData.distances[0];

    const items = hospitals.map((hospital, idx) => {
      const offlineFallback = estimateOfflineTravel(origin, hospital);
      const sec = durations[idx];
      const meters = distances[idx];
      const travelTimeMin =
        typeof sec === 'number' && Number.isFinite(sec)
          ? Math.max(2, Math.round(sec / 60))
          : offlineFallback.travelTimeMin;
      const estimatedRoadKm =
        typeof meters === 'number' && Number.isFinite(meters)
          ? Number((meters / 1000).toFixed(1))
          : offlineFallback.estimatedRoadKm;

      const { totalPenalty, missingCapabilities, penaltyBreakdown } = computeCapabilityPenalty(
        hospital,
        triage,
        options.isNightTime
      );

      return {
        hospital,
        straightLineKm: offlineFallback.straightLineKm,
        estimatedRoadKm,
        travelTimeMin,
        capabilityPenaltyMin: totalPenalty,
        totalScore: travelTimeMin + totalPenalty,
        routingMode: 'OSRM_ONLINE' as const,
        missingCapabilities,
        penaltyBreakdown,
        isCapableMatch: missingCapabilities.length === 0,
      };
    });

    return finalizeRanking(items, 'OSRM_ONLINE', null);
  } catch {
    const offlineResult = rankHospitalsOffline(origin, hospitals, triage, options.isNightTime);
    return {
      ...offlineResult,
      fallbackReason: 'OSRM unreachable or timed out — automatic Haversine × 1.35 fallback active',
    };
  }
}

/**
 * Fetch the OSRM driving polyline from the crash site to one hospital.
 * Returns [lat, lng] pairs for Leaflet, or null when offline / OSRM fails.
 * Kept separate from ranking so that choosing a different hospital
 * only refreshes the line instead of re-running the whole table query.
 */
export async function fetchRouteGeometry(
  origin: { lat: number; lng: number },
  dest: { lat: number; lng: number },
  timeoutMs = 2800
): Promise<[number, number][] | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng.toFixed(5)},${origin.lat.toFixed(5)};${dest.lng.toFixed(5)},${dest.lat.toFixed(5)}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as OsrmRouteResponse;
    const coords = data.routes?.[0]?.geometry?.coordinates;
    if (!coords || coords.length < 2) return null;
    // OSRM returns [lng, lat]; Leaflet expects [lat, lng]
    return coords.map(([lng, lat]) => [lat, lng]);
  } catch {
    return null;
  }
}
