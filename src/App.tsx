import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Lock,
  ClipboardCheck,
  Map as MapIcon,
  Moon,
  Phone,
  Radio,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import hospitalsData from './data/hospitals.json';
import { CORRIDOR_NAME, CRASH_PRESETS } from './data/scenarios';
import { evaluateCorridorRouting, fetchRouteGeometry, rankHospitalsOffline } from './engine/routingEngine';
import { evaluateStartTriage } from './engine/triageEngine';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { AuditView } from './components/AuditView';
import { PreAlertView } from './components/PreAlertView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RoutingView } from './components/RoutingView';
import { TriageView } from './components/TriageView';
import type {
  Coordinates,
  CrashScenario,
  Hospital,
  RoutingEvaluation,
  SavedIncidentLog,
  TriageInputs,
} from './types';

type ActiveTab = 'triage' | 'route' | 'prealert' | 'audit';

const HOSPITALS = hospitalsData as Hospital[];
const STORAGE_STATE_KEY = 'goldenhour_active_state_v1';
const STORAGE_LOGS_KEY = 'goldenhour_drill_logs_v1';

const EMPTY_INPUTS: TriageInputs = {
  conscious: null,
  breathing: null,
  severeBleeding: null,
  headNeckInjury: null,
  trapped: null,
};

const DEFAULT_LOCATION: Coordinates = {
  lat: CRASH_PRESETS[0].lat,
  lng: CRASH_PRESETS[0].lng,
  label: CRASH_PRESETS[0].name,
  source: 'preset',
};

/** Night = 19:00–05:59 local time. Used as the starting value; the user can still toggle it. */
function isNightNow(date = new Date()): boolean {
  const h = date.getHours();
  return h >= 19 || h < 6;
}

function makeIncidentId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `GH-${num}`;
}

export default function App() {
  const browserOnline = useOnlineStatus();
  const [activeTab, setActiveTab] = useState<ActiveTab>('triage');

  // Hydrate persisted offline state safely
  const [inputs, setInputs] = useState<TriageInputs>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { inputs?: TriageInputs };
        if (parsed.inputs) return parsed.inputs;
      }
    } catch {
      // Ignore corrupt storage
    }
    return EMPTY_INPUTS;
  });

  const [crashLocation, setCrashLocation] = useState<Coordinates>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { crashLocation?: Coordinates };
        if (parsed.crashLocation) return parsed.crashLocation;
      }
    } catch {
      // Ignore
    }
    return DEFAULT_LOCATION;
  });

  const [simulateOffline, setSimulateOffline] = useState(false);
  const [isNightTime, setIsNightTime] = useState<boolean>(() => isNightNow());
  const [incidentId, setIncidentId] = useState<string>(() => makeIncidentId());
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);

  // Triage completion timer (< 30s benchmark tracker)
  const startTimeRef = useRef<number | null>(null);
  const hasLoggedRunRef = useRef<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number | null>(null);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  const [incidentLogs, setIncidentLogs] = useState<SavedIncidentLog[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_LOGS_KEY);
      return raw ? (JSON.parse(raw) as SavedIncidentLog[]) : [];
    } catch {
      return [];
    }
  });

  const triage = useMemo(() => evaluateStartTriage(inputs), [inputs]);
  const effectiveOffline = simulateOffline || !browserOnline;

  // Immediate synchronous offline baseline so UI is 0-latency on first paint
  const [routing, setRouting] = useState<RoutingEvaluation>(() =>
    rankHospitalsOffline(crashLocation, HOSPITALS, evaluateStartTriage(inputs), isNightTime)
  );

  // Persist active state offline
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_STATE_KEY,
        JSON.stringify({ inputs, crashLocation })
      );
    } catch {
      // Storage quota fallback
    }
  }, [inputs, crashLocation]);

  // Persist drill logs
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LOGS_KEY, JSON.stringify(incidentLogs));
    } catch {
      // Ignore
    }
  }, [incidentLogs]);

  // Live 1s timer tick while triage is in progress
  useEffect(() => {
    if (!isTimerRunning || startTimeRef.current === null) return;
    const interval = window.setInterval(() => {
      if (startTimeRef.current !== null) {
        setElapsedSeconds(Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000)));
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [isTimerRunning]);

  // Stop timer and log completed drill when all 5 binary checks are answered
  useEffect(() => {
    if (triage.isComplete && isTimerRunning && startTimeRef.current !== null) {
      const finalSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
      setElapsedSeconds(finalSec);
      setIsTimerRunning(false);

      if (!hasLoggedRunRef.current) {
        hasLoggedRunRef.current = true;
        const offlineEval = rankHospitalsOffline(crashLocation, HOSPITALS, triage, isNightTime);
        const newLog: SavedIncidentLog = {
          id: `${incidentId}-${Date.now()}`,
          timestamp: new Date().toISOString(),
          triageLevel: triage.level,
          completionSec: finalSec,
          locationLabel: crashLocation.label ?? `${crashLocation.lat.toFixed(3)}, ${crashLocation.lng.toFixed(3)}`,
          recommendedHospital: offlineEval.recommended.hospital.shortName,
          routingMode: effectiveOffline ? 'HAVERSINE_OFFLINE' : 'OSRM_ONLINE',
          secondaryTransferAvoided: offlineEval.secondaryTransferAvoided,
        };
        setIncidentLogs((prev) => [newLog, ...prev].slice(0, 25));
      }
    }
  }, [triage, isTimerRunning, crashLocation, isNightTime, incidentId, effectiveOffline]);

  // Re-evaluate corridor routing (live OSRM or automatic Haversine x 1.35 offline fallback)
  useEffect(() => {
    let cancelled = false;
    setIsLoadingRoute(true);

    // Immediately show synchronous offline computation while OSRM responds (zero lag)
    const immediateOffline = rankHospitalsOffline(crashLocation, HOSPITALS, triage, isNightTime);
    if (effectiveOffline) {
      setRouting({
        ...immediateOffline,
        fallbackReason: simulateOffline
          ? 'Simulated rural dead-zone active (Haversine × 1.35 fallback)'
          : 'Device offline — automatic Haversine × 1.35 fallback active',
      });
      setIsLoadingRoute(false);
      return;
    }

    setRouting(immediateOffline);

    void evaluateCorridorRouting(crashLocation, HOSPITALS, triage, {
      forceOffline: false,
      isNightTime,
    }).then((result) => {
      if (!cancelled) {
        setRouting(result);
        setIsLoadingRoute(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [crashLocation, triage, effectiveOffline, simulateOffline, isNightTime]);

  const activeSelectedHospital = useMemo(() => {
    if (selectedHospitalId) {
      const found = routing.ranked.find((r) => r.hospital.id === selectedHospitalId);
      if (found) return found;
    }
    return routing.recommended;
  }, [routing, selectedHospitalId]);

  // Road polyline for the active hospital only. Fetched separately so that picking a
  // different hospital refreshes the line without re-running the OSRM table query.
  const activeHospitalId = activeSelectedHospital.hospital.id;
  const [routeLine, setRouteLine] = useState<{ key: string; coords: [number, number][] } | null>(null);
  const routeKey = `${crashLocation.lat},${crashLocation.lng}->${activeHospitalId}`;

  useEffect(() => {
    if (effectiveOffline || routing.routingMode !== 'OSRM_ONLINE') return;
    let cancelled = false;
    const target = activeSelectedHospital.hospital;
    void fetchRouteGeometry(crashLocation, target).then((coords) => {
      if (!cancelled && coords) setRouteLine({ key: routeKey, coords });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, effectiveOffline, routing.routingMode]);

  const routingForView = useMemo<RoutingEvaluation>(
    () => ({
      ...routing,
      routeGeometry:
        !effectiveOffline && routeLine && routeLine.key === routeKey ? routeLine.coords : null,
    }),
    [routing, routeLine, routeKey, effectiveOffline]
  );

  const handleAnswer = useCallback((key: keyof TriageInputs, value: boolean) => {
    if (startTimeRef.current === null) {
      startTimeRef.current = Date.now();
      setIsTimerRunning(true);
      setElapsedSeconds(1);
    }
    setSelectedHospitalId(null); // Reset manual override so top trauma match takes priority
    setInputs((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleReset = useCallback(() => {
    setInputs(EMPTY_INPUTS);
    setSelectedHospitalId(null);
    setIncidentId(makeIncidentId());
    startTimeRef.current = null;
    hasLoggedRunRef.current = false;
    setElapsedSeconds(null);
    setIsTimerRunning(false);
  }, []);

  const handleApplyQuickCase = useCallback((preset: 'head-helmet' | 'severe-bleed' | 'minor') => {
    // Demo quick-fill: never logged as a timed drill, so it can't inflate the <30s metric.
    startTimeRef.current = null;
    hasLoggedRunRef.current = true;
    setIsTimerRunning(false);
    setElapsedSeconds(null);
    setSelectedHospitalId(null);
    setIncidentId(makeIncidentId());

    if (preset === 'head-helmet') {
      setInputs({
        conscious: false,
        breathing: true,
        severeBleeding: false,
        headNeckInjury: true,
        trapped: false,
      });
      setCrashLocation({
        lat: CRASH_PRESETS[0].lat,
        lng: CRASH_PRESETS[0].lng,
        label: CRASH_PRESETS[0].name,
        source: 'preset',
      });
    } else if (preset === 'severe-bleed') {
      setInputs({
        conscious: true,
        breathing: true,
        severeBleeding: true,
        headNeckInjury: false,
        trapped: false,
      });
      setCrashLocation({
        lat: CRASH_PRESETS[1].lat,
        lng: CRASH_PRESETS[1].lng,
        label: CRASH_PRESETS[1].name,
        source: 'preset',
      });
    } else {
      setInputs({
        conscious: true,
        breathing: true,
        severeBleeding: false,
        headNeckInjury: false,
        trapped: false,
      });
    }
  }, []);

  const handleRequestGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('Geolocation unavailable — tap map or pick highway milepost');
      return;
    }
    setGpsStatus('Acquiring GPS fix...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        const acc = Math.round(pos.coords.accuracy);
        setCrashLocation({
          lat,
          lng,
          label: `Live GPS (±${acc}m)`,
          source: 'gps',
          accuracyMeters: acc,
        });
        setSelectedHospitalId(null);
        setGpsStatus(`GPS locked (±${acc}m)`);
      },
      () => {
        setGpsStatus('GPS denied or timed out — use manual map pin or NH-32 milepost');
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 15000 }
    );
  }, []);

  const handleSelectPreset = useCallback((presetId: string) => {
    const found = CRASH_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setCrashLocation({
      lat: found.lat,
      lng: found.lng,
      label: found.name,
      source: 'preset',
    });
    setSelectedHospitalId(null);
    setGpsStatus(null);
  }, []);

  const handleMapPickLocation = useCallback((lat: number, lng: number) => {
    setCrashLocation({
      lat,
      lng,
      label: `Manual Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      source: 'manual-pin',
    });
    setSelectedHospitalId(null);
    setGpsStatus('Manual pin updated');
  }, []);

  const handleLoadScenario = useCallback((scenario: CrashScenario) => {
    startTimeRef.current = null;
    hasLoggedRunRef.current = true;
    setIsTimerRunning(false);
    setElapsedSeconds(null);
    setIncidentId(scenario.id);
    setInputs({ ...scenario.inputs });
    setCrashLocation({ ...scenario.crashLocation });
    setIsNightTime(scenario.timeOfDay === 'Night');
    setSimulateOffline(scenario.networkCondition === 'Offline Dead Zone');
    setSelectedHospitalId(null);
    setGpsStatus(`Loaded ${scenario.id}`);
    setActiveTab('route');
  }, []);

  const navItems: Array<{ id: ActiveTab; label: string; shortLabel: string; icon: typeof Activity }> = [
    { id: 'triage', label: 'Triage', shortLabel: 'Triage', icon: Activity },
    { id: 'route', label: 'Hospital Route', shortLabel: 'Route', icon: MapIcon },
    { id: 'prealert', label: '108 Pre-Alert', shortLabel: 'Pre-Alert', icon: Radio },
    { id: 'audit', label: 'Audit', shortLabel: 'Audit', icon: ClipboardCheck },
  ];

  return (
    <div className="min-h-screen bg-[#090B0E] text-[#F4F6F8] pb-20 md:pb-12">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090B0E]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('triage')}
            className="font-display text-base font-extrabold tracking-tight text-[#F4F6F8] hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:text-lg"
          >
            GoldenHour Copilot
          </button>

          {/* Zone 2: 4 Clean Single-Line Nav Links (Desktop) */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Primary sections">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-[#F4F6F8] underline decoration-amber-400 decoration-2 underline-offset-8'
                      : 'text-[#9BA4B2] hover:text-[#F4F6F8]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <a
              href="tel:108"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-red-500 transition-colors whitespace-nowrap shrink-0 sm:text-sm"
            >
              <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Call 108
            </a>
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace */}
      <main className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
        {/* Operational Corridor & Offline Simulator Toolbar (placed in workspace, not header) */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-4 text-xs">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[#9BA4B2]">
            <span className="font-semibold text-[#E2E8F0]">{CORRIDOR_NAME}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-mono">
              {effectiveOffline ? (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span className="text-amber-300">
                    Offline Mode (Haversine × 1.35 cached)
                  </span>
                </>
              ) : (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span className="text-[#C5CCD6]">Online · OSRM + Cached Fallback</span>
                </>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Day / Night Shift Toggle */}
            <button
              type="button"
              onClick={() => setIsNightTime((prev) => !prev)}
              aria-pressed={isNightTime}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 bg-[#11151C] px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] hover:border-white/25 hover:bg-[#181E28] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isNightTime ? (
                <>
                  <Moon className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  Night Shift
                </>
              ) : (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  Day Shift
                </>
              )}
            </button>

            {/* Offline Dead-Zone Simulator Toggle */}
            <button
              type="button"
              onClick={() => setSimulateOffline((prev) => !prev)}
              aria-pressed={simulateOffline}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                simulateOffline
                  ? 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                  : 'border-white/12 bg-[#11151C] text-[#E2E8F0] hover:border-white/25 hover:bg-[#181E28]'
              }`}
            >
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              {simulateOffline ? 'Dead-zone sim ON' : 'Dead-zone sim'}
            </button>

            <PWAInstallButton />
          </div>
        </div>

        {/* Safety notice: always visible, never blocks the Call 108 button */}
        <div
          role="note"
          className="mb-5 flex items-start gap-2 rounded-lg border border-amber-400/25 bg-amber-500/[0.06] px-3 py-2 text-[11px] leading-relaxed text-amber-100/90 sm:text-xs"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-amber-200">Prototype for a hackathon demo.</strong> Call 108 / 112 first
            and follow the dispatcher. Guidance is START-based bystander first aid, not a medical diagnosis. Hospital
            records are demo data until marked verified.
          </span>
        </div>

        {/* Active Module Content */}
        {activeTab === 'triage' && (
          <TriageView
            inputs={inputs}
            triage={triage}
            routing={routingForView}
            elapsedSeconds={elapsedSeconds}
            isTimerRunning={isTimerRunning}
            onAnswer={handleAnswer}
            onReset={handleReset}
            onApplyQuickCase={handleApplyQuickCase}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'route' && (
          <RoutingView
            triage={triage}
            crashLocation={crashLocation}
            routing={routingForView}
            selectedHospitalId={activeSelectedHospital.hospital.id}
            isLoadingRoute={isLoadingRoute}
            isOfflineActive={effectiveOffline}
            gpsStatus={gpsStatus}
            onRequestGps={handleRequestGps}
            onSelectPreset={handleSelectPreset}
            onMapPickLocation={handleMapPickLocation}
            onSelectHospital={(id) => setSelectedHospitalId(id)}
            onOpenPreAlert={() => setActiveTab('prealert')}
          />
        )}

        {activeTab === 'prealert' && !triage.isComplete && (
          <section className="mx-auto max-w-xl rounded-2xl border border-white/10 bg-[#11151C] p-6 text-center">
            <Lock className="mx-auto h-8 w-8 text-amber-400" aria-hidden="true" />
            <h1 className="mt-3 text-xl font-bold text-[#F4F6F8]">Finish the 5 checks first</h1>
            <p className="mt-2 text-sm text-[#9BA4B2]">
              {triage.answeredCount} / 5 answered. A pre-alert with missing answers could send the ambulance and ER the
              wrong severity, so it unlocks once triage is complete.
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => setActiveTab('triage')}
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#F4F6F8] px-5 text-sm font-extrabold text-[#090B0E] hover:bg-white cursor-pointer"
              >
                Continue triage
              </button>
              <a
                href="tel:108"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-red-600 px-5 text-sm font-extrabold text-white hover:bg-red-500"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                Call 108 now
              </a>
            </div>
          </section>
        )}

        {activeTab === 'prealert' && triage.isComplete && (
          <PreAlertView
            incidentId={incidentId}
            triage={triage}
            crashLocation={crashLocation}
            selectedHospital={activeSelectedHospital}
            elapsedSeconds={elapsedSeconds}
          />
        )}

        {activeTab === 'audit' && (
          <AuditView
            incidentLogs={incidentLogs}
            onLoadScenario={handleLoadScenario}
            onClearLogs={() => setIncidentLogs([])}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (Thumb-zone navigation, compact height within 15% cap) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/12 bg-[#090B0E]/95 backdrop-blur-md pb-safe md:hidden"
        aria-label="Mobile sections"
      >
        <div className="grid h-14 grid-cols-4 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  isActive ? 'text-amber-400' : 'text-[#9BA4B2]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="whitespace-nowrap">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
