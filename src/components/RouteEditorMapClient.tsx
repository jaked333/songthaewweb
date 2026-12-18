'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import React, { useEffect, useRef } from 'react';
import type { StopRow, VehicleRow } from '@/lib/supabase';
import {
  CHIANG_MAI_CENTER,
  addOsmTileLayer,
  createNumberedStopIcon,
  createPendingPinIcon,
  createVehicleIcon,
  escapeHtml,
} from '@/lib/leafletHelpers';

type RouteEditorMapClientProps = {
  routeId: number | null;
  routeColorHex: string;
  stops: StopRow[];
  vehicles: VehicleRow[];
  selectedStopId: number | null;
  pendingPoint: { lat: number; lng: number } | null;
  onSelectStop: (stopId: number) => void;
  onMapClick: (lat: number, lng: number) => void;
};

export default function RouteEditorMapClient({
  routeId,
  routeColorHex,
  stops,
  vehicles,
  selectedStopId,
  pendingPoint,
  onSelectStop,
  onMapClick,
}: RouteEditorMapClientProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const fittedRouteIdRef = useRef<number | null>(null);
  const onMapClickRef = useRef(onMapClick);
  const onSelectStopRef = useRef(onSelectStop);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  useEffect(() => {
    onSelectStopRef.current = onSelectStop;
  }, [onSelectStop]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: CHIANG_MAI_CENTER,
      zoom: 13,
      zoomControl: true,
    });

    addOsmTileLayer(map);
    const layerGroup = L.layerGroup().addTo(map);

    map.on('click', (event: L.LeafletMouseEvent) => {
      onMapClickRef.current(event.latlng.lat, event.latlng.lng);
    });

    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    return () => {
      fittedRouteIdRef.current = null;
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    const sortedStops = [...stops].sort((a, b) => a.stop_order - b.stop_order);
    const latLngs: L.LatLngTuple[] = sortedStops.map((s) => [s.lat, s.lng]);

    if (latLngs.length >= 2) {
      L.polyline(latLngs, {
        color: '#ffffff',
        weight: 8,
        opacity: 0.9,
      }).addTo(layerGroup);

      L.polyline(latLngs, {
        color: routeColorHex,
        weight: 5,
        opacity: 0.95,
      }).addTo(layerGroup);
    }

    for (const stop of sortedStops) {
      const marker = L.marker([stop.lat, stop.lng], {
        icon: createNumberedStopIcon({
          stopOrder: stop.stop_order,
          colorHex: routeColorHex,
          waitingCount: stop.waiting_count,
          isSelected: stop.id === selectedStopId,
        }),
      });

      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        onSelectStopRef.current(stop.id);
      });

      marker.bindPopup(
        `<div style="font-size:13px;line-height:1.45;">
          <div style="font-weight:700;">จุดจอดที่ ${stop.stop_order}: ${escapeHtml(stop.name)}</div>
          <div style="color:#ea580c;font-weight:600;margin-top:2px;">รอรถ ${stop.waiting_count} คน</div>
          <div style="color:#64748b;font-size:11px;margin-top:2px;">${stop.lat.toFixed(5)}, ${stop.lng.toFixed(5)}</div>
        </div>`,
      );
      marker.addTo(layerGroup);
    }

    for (const vehicle of vehicles) {
      const updatedTime = vehicle.updated_at
        ? new Date(vehicle.updated_at).toLocaleTimeString('th-TH')
        : '-';
      const marker = L.marker([vehicle.lat, vehicle.lng], {
        icon: createVehicleIcon({
          label: vehicle.label,
          colorHex: routeColorHex,
        }),
        zIndexOffset: 500,
      });

      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
      });

      marker.bindPopup(
        `<div style="font-size:13px;line-height:1.45;">
          <div style="font-weight:700;">${escapeHtml(vehicle.label)}</div>
          <div style="color:#64748b;font-size:11px;">อัปเดตล่าสุด: ${escapeHtml(updatedTime)}</div>
        </div>`,
      );
      marker.addTo(layerGroup);
    }

    if (pendingPoint) {
      L.marker([pendingPoint.lat, pendingPoint.lng], {
        icon: createPendingPinIcon(),
        zIndexOffset: 700,
      })
        .bindPopup(
          `<div style="font-size:12px;">พิกัดใหม่: ${pendingPoint.lat.toFixed(5)}, ${pendingPoint.lng.toFixed(5)}</div>`,
        )
        .addTo(layerGroup);
    }

    // Fit map bounds once whenever the selected route changes
    if (routeId !== null && fittedRouteIdRef.current !== routeId) {
      const fitPoints: L.LatLngTuple[] = [
        ...latLngs,
        ...vehicles.map((v): L.LatLngTuple => [v.lat, v.lng]),
      ];
      if (fitPoints.length >= 2) {
        fittedRouteIdRef.current = routeId;
        map.fitBounds(L.latLngBounds(fitPoints), {
          padding: [48, 48],
          maxZoom: 16,
        });
      } else if (fitPoints.length === 1) {
        fittedRouteIdRef.current = routeId;
        map.setView(fitPoints[0], 15);
      }
    }
  }, [routeId, routeColorHex, stops, vehicles, selectedStopId, pendingPoint]);

  const handleFitRoute = () => {
    const map = mapRef.current;
    if (!map) return;
    const fitPoints: L.LatLngTuple[] = [
      ...stops.map((s): L.LatLngTuple => [s.lat, s.lng]),
      ...vehicles.map((v): L.LatLngTuple => [v.lat, v.lng]),
    ];
    if (fitPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(fitPoints), {
        padding: [48, 48],
        maxZoom: 16,
      });
    } else if (fitPoints.length === 1) {
      map.setView(fitPoints[0], 15);
    } else {
      map.setView(CHIANG_MAI_CENTER, 13);
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div ref={containerRef} className="h-full w-full cursor-crosshair" />
      <div className="pointer-events-none absolute top-3 left-14 z-[400] rounded-lg border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm backdrop-blur">
        คลิกบนแผนที่เพื่อปักหมุดเพิ่มจุดจอดใหม่
      </div>
      <button
        type="button"
        onClick={handleFitRoute}
        className="absolute top-3 right-3 z-[400] rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur hover:bg-white"
      >
        ซูมพอดีเส้นทาง
      </button>
    </div>
  );
}
