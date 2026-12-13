export type TriageLevel = 'RED' | 'YELLOW' | 'GREEN';

export interface TriageInputs {
  conscious: boolean | null;
  breathing: boolean | null;
  severeBleeding: boolean | null;
  headNeckInjury: boolean | null;
  trapped: boolean | null;
}

export interface RequiredCapabilities {
  ct: boolean;
  bloodBank: boolean;
  icu: boolean;
  orthoNeuro: boolean;
  open24x7: boolean;
  minTraumaLevel: 1 | 2 | 3;
}

export interface StabilizationStep {
  id: string;
  priority: 'CRITICAL' | 'URGENT' | 'STANDARD';
  title: string;
  action: string;
  caution?: string;
}

export interface TriageResult {
  isComplete: boolean;
  answeredCount: number;
  level: TriageLevel;
  title: string;
  subtitle: string;
  rationale: string;
  required: RequiredCapabilities;
  instructions: StabilizationStep[];
  doNotList: string[];
  erPrepFlags: string[];
  injuryCodes: string[];
}

export interface Coordinates {
  lat: number;
  lng: number;
  label?: string;
  source: 'gps' | 'manual-pin' | 'preset' | 'scenario';
  accuracyMeters?: number;
}

export interface Hospital {
  id: string;
  name: string;
  shortName: string;
  corridorSegment: string;
  highwayKm: number;
  lat: number;
  lng: number;
  trauma_level: 1 | 2 | 3;
  facility_type: 'Trauma Center' | 'Multi-Specialty' | 'Govt Medical College' | 'Taluk / PHC Clinic' | 'Roadside Clinic';
  has_ct: boolean;
  has_blood_bank: boolean;
  has_icu: boolean;
  has_ortho_neuro: boolean;
  open_24x7: boolean;
  phone: string;
  address: string;
  er_notes: string;
  /** Flip to true only after you have checked this record against a real source (call, website, govt list). */
  verified: boolean;
  /** ISO date of your last check, or null if never checked. */
  last_verified: string | null;
  /** Where the capability flags / phone number came from (URL or "phone call on <date>"). */
  source: string;
}

export interface PenaltyItem {
  capability: string;
  penaltyMin: number;
}

export interface RankedHospital {
  hospital: Hospital;
  rank: number;
  distanceRank: number;
  straightLineKm: number;
  estimatedRoadKm: number;
  travelTimeMin: number;
  capabilityPenaltyMin: number;
  totalScore: number;
  routingMode: 'OSRM_ONLINE' | 'HAVERSINE_OFFLINE';
  missingCapabilities: string[];
  penaltyBreakdown: PenaltyItem[];
  isCapableMatch: boolean;
}

export interface RoutingEvaluation {
  ranked: RankedHospital[];
  recommended: RankedHospital;
  nearestByDistance: RankedHospital;
  secondaryTransferAvoided: boolean;
  skippedClinics: RankedHospital[];
  routingMode: 'OSRM_ONLINE' | 'HAVERSINE_OFFLINE';
  routeGeometry: [number, number][] | null;
  fallbackReason?: string;
}

export interface CrashPreset {
  id: string;
  name: string;
  highwayKm: number;
  lat: number;
  lng: number;
  context: string;
}

export interface CrashScenario {
  id: string;
  name: string;
  timeOfDay: 'Night' | 'Day';
  networkCondition: 'Offline Dead Zone' | 'Online 4G';
  crashLocation: Coordinates;
  highwayKm: number;
  inputs: {
    conscious: boolean;
    breathing: boolean;
    severeBleeding: boolean;
    headNeckInjury: boolean;
    trapped: boolean;
  };
  expectedTriage: TriageLevel;
  description: string;
}

export interface SavedIncidentLog {
  id: string;
  timestamp: string;
  triageLevel: TriageLevel;
  completionSec: number;
  locationLabel: string;
  recommendedHospital: string;
  routingMode: 'OSRM_ONLINE' | 'HAVERSINE_OFFLINE';
  secondaryTransferAvoided: boolean;
}
