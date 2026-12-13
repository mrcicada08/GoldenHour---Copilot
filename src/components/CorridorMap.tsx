import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { Coordinates, RankedHospital, RoutingEvaluation } from '../types';

interface CorridorMapProps {
  crashLocation: Coordinates;
  routing: RoutingEvaluation;
  selectedHospitalId: string;
  isOfflineActive: boolean;
  onMapPickLocation: (lat: number, lng: number) => void;
  onSelectHospital: (hospitalId: string) => void;
}

export const CorridorMap: React.FC<CorridorMapProps> = ({
  crashLocation,
  routing,
  selectedHospitalId,
  isOfflineActive,
  onMapPickLocation,
  onSelectHospital,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const pickHandlerRef = useRef(onMapPickLocation);
  const selectHandlerRef = useRef(onSelectHospital);

  pickHandlerRef.current = onMapPickLocation;
  selectHandlerRef.current = onSelectHospital;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [crashLocation.lat, crashLocation.lng],
      zoom: 12,
      zoomControl: true,
      attributionControl: true,
    });

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors',
      className: 'dark-osm-tiles',
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      pickHandlerRef.current(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
    });

    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    layerGroupRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Dim tiles slightly when simulating offline dead zone so vector overlay stays crisp
  useEffect(() => {
    if (!tileLayerRef.current) return;
    tileLayerRef.current.setOpacity(isOfflineActive ? 0.35 : 0.92);
  }, [isOfflineActive]);

  // Redraw crash pin, corridor reference line, hospital markers, and active route
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Subtle NH-32 Highway Corridor reference backbone so offline dead-zone view has geographic context
    const corridorBackbone: [number, number][] = [
      [13.0213, 80.1852],
      [12.9532, 80.1376],
      [12.9249, 80.1145],
      [12.9054, 80.0955],
      [12.8444, 80.0608],
      [12.8231, 80.0476],
      [12.7924, 80.0246],
      [12.7615, 80.0028],
      [12.7254, 79.9922],
      [12.6778, 79.9818],
      [12.5912, 79.9214],
      [12.5096, 79.8856],
      [12.4316, 79.8304],
    ];
    L.polyline(corridorBackbone, {
      color: '#475569',
      weight: 2.5,
      opacity: 0.55,
      dashArray: '4 6',
    }).addTo(group);

    const activeRanked: RankedHospital =
      routing.ranked.find((r) => r.hospital.id === selectedHospitalId) ?? routing.recommended;

    // Draw driving route polyline (live OSRM geometry if available, else offline Haversine dashed corridor)
    const routeCoords: [number, number][] =
      routing.routeGeometry && routing.routeGeometry.length > 1
        ? routing.routeGeometry
        : [
            [crashLocation.lat, crashLocation.lng],
            [activeRanked.hospital.lat, activeRanked.hospital.lng],
          ];

    L.polyline(routeCoords, {
      color: '#F59E0B',
      weight: routing.routeGeometry ? 5 : 3.5,
      opacity: 0.95,
      dashArray: routing.routeGeometry ? undefined : '8 8',
    }).addTo(group);

    // Draw skipped nearer clinic comparison line if secondary transfer was avoided
    if (routing.secondaryTransferAvoided && routing.nearestByDistance.hospital.id !== activeRanked.hospital.id) {
      L.polyline(
        [
          [crashLocation.lat, crashLocation.lng],
          [routing.nearestByDistance.hospital.lat, routing.nearestByDistance.hospital.lng],
        ],
        {
          color: '#EF4444',
          weight: 2,
          opacity: 0.65,
          dashArray: '3 6',
        }
      ).addTo(group);
    }

    // Draw all corridor hospitals
    routing.ranked.forEach((item) => {
      const h = item.hospital;
      const isSelected = h.id === activeRanked.hospital.id;
      const isTopRecommended = h.id === routing.recommended.hospital.id;
      const isSkipped = routing.skippedClinics.some((s) => s.hospital.id === h.id);

      const bgColor = isSelected
        ? '#F59E0B'
        : isTopRecommended
        ? '#10B981'
        : item.isCapableMatch
        ? '#38BDF8'
        : isSkipped
        ? '#EF4444'
        : '#64748B';

      const size = isSelected ? 20 : isTopRecommended ? 17 : 13;
      const borderColor = isSelected ? '#FFFFFF' : '#090B0E';

      const markerIcon = L.divIcon({
        className: 'custom-hospital-marker',
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bgColor};border:2px solid ${borderColor};box-shadow:0 0 0 ${isSelected ? 4 : 1}px rgba(245,158,11,0.35);"></div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([h.lat, h.lng], { icon: markerIcon }).addTo(group);
      const statusText = isTopRecommended
        ? 'TOP TRAUMA MATCH'
        : isSkipped
        ? `SKIPPED (Missing: ${item.missingCapabilities.join(', ')})`
        : item.isCapableMatch
        ? `Capable Backup (#${item.rank})`
        : `Missing: ${item.missingCapabilities.join(', ')}`;

      marker.bindPopup(
        `<div style="min-width:190px;font-size:12px;line-height:1.45;">
          <div style="font-weight:700;color:#F8FAFC;margin-bottom:2px;">${h.shortName}</div>
          <div style="color:${isSkipped ? '#F87171' : '#FBBF24'};font-weight:600;font-size:11px;margin-bottom:4px;">${statusText}</div>
          <div style="color:#CBD5E1;font-family:monospace;">ETA ${item.travelTimeMin}m · ${item.estimatedRoadKm} km · Score ${item.totalScore}</div>
          <div style="color:#94A3B8;font-size:11px;margin-top:3px;">L${h.trauma_level} · CT:${h.has_ct ? 'Y' : 'N'} Blood:${h.has_blood_bank ? 'Y' : 'N'} ICU:${h.has_icu ? 'Y' : 'N'} Neuro:${h.has_ortho_neuro ? 'Y' : 'N'}</div>
        </div>`
      );

      marker.on('click', () => {
        selectHandlerRef.current(h.id);
      });
    });

    // Crash Site Marker (Draggable manual pin)
    const crashIcon = L.divIcon({
      className: 'custom-crash-pin',
      html: `<div style="width:24px;height:24px;border-radius:9999px;background:#DC2626;border:3px solid #FFFFFF;box-shadow:0 0 0 5px rgba(220,38,38,0.35);display:flex;align-items:center;justify-content:center;color:#fff;font-size:12px;font-weight:800;">!</div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });

    const crashMarker = L.marker([crashLocation.lat, crashLocation.lng], {
      icon: crashIcon,
      draggable: true,
      zIndexOffset: 1000,
    }).addTo(group);

    crashMarker.bindTooltip('Crash Pin (Drag or tap map)', {
      direction: 'top',
      offset: [0, -14],
    });

    crashMarker.on('dragend', () => {
      const pos = crashMarker.getLatLng();
      pickHandlerRef.current(Number(pos.lat.toFixed(5)), Number(pos.lng.toFixed(5)));
    });

    // Fit map cleanly to crash site + selected hospital + skipped clinic if applicable
    const boundsPoints: [number, number][] = [
      [crashLocation.lat, crashLocation.lng],
      [activeRanked.hospital.lat, activeRanked.hospital.lng],
    ];
    if (routing.secondaryTransferAvoided) {
      boundsPoints.push([routing.nearestByDistance.hospital.lat, routing.nearestByDistance.hospital.lng]);
    }

    const bounds = L.latLngBounds(boundsPoints);
    map.fitBounds(bounds, { padding: [46, 46], maxZoom: 13 });
  }, [crashLocation, routing, selectedHospitalId]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-[#0D1117]">
      <div
        ref={containerRef}
        className="h-[360px] w-full sm:h-[440px]"
        aria-label="NH-32 Highway Corridor Trauma Hospital Map"
      />
      {/* Compact bottom map legend (non-intrusive overlay) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#11151C] px-4 py-2.5 text-xs text-[#9BA4B2]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white/80" aria-hidden="true" />
            Crash Pin (tap/drag)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" aria-hidden="true" />
            Selected Route
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" aria-hidden="true" />
            Capable Backup
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500/80" aria-hidden="true" />
            Skipped Clinic
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#C5CCD6] tabular-nums">
          {crashLocation.lat.toFixed(4)}, {crashLocation.lng.toFixed(4)}
        </span>
      </div>
    </div>
  );
};
