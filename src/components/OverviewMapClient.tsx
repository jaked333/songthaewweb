'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import React, { useEffect, useRef } from 'react';
import type { RouteRow, StopRow, VehicleRow } from '@/lib/supabase';
import { resolveRouteColor } from '@/lib/routeColor';
import {
  CHIANG_MAI_CENTER,
  addOsmTileLayer,
  createNumberedStopIcon,
  createVehicleIcon,
  escapeHtml,
} from '@/lib/leafletHelpers';

type OverviewMapClientProps = {
  routes: RouteRow[];
  stops: StopRow[];
  vehicles: VehicleRow[];
  showStops?: boolean;
};

export default function OverviewMapClient({
  routes,
  stops,
  vehicles,
  showStops = true,
}: OverviewMapClientProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const hasFittedRef = useRef(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: CHIANG_MAI_CENTER,
      zoom: 13,
      zoomControl: true,
    });

    addOsmTileLayer(map);
    const layerGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    layerGroupRef.current = layerGroup;

    return () => {
      hasFittedRef.current = false;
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

    const routeMap = new Map<number, RouteRow>();
    for (const r of routes) {
      routeMap.set(r.id, r);
    }

    const boundsPoints: L.LatLngTuple[] = [];

    // Group stops by route to draw polylines and stop markers
    const stopsByRoute = new Map<number, StopRow[]>();
    for (const stop of stops) {
      const list = stopsByRoute.get(stop.route_id) ?? [];
      list.push(stop);
      stopsByRoute.set(stop.route_id, list);
    }

    stopsByRoute.forEach((routeStops, routeId) => {
      const sorted = [...routeStops].sort((a, b) => a.stop_order - b.stop_order);
      const route = routeMap.get(routeId);
      const colorHex = resolveRouteColor(route?.color).hex;
      const latLngs: L.LatLngTuple[] = sorted.map((s) => [s.lat, s.lng]);

      if (latLngs.length >= 2) {
        L.polyline(latLngs, {
          color: colorHex,
          weight: 4,
          opacity: 0.55,
        }).addTo(layerGroup);
      }

      if (showStops) {
        for (const stop of sorted) {
          boundsPoints.push([stop.lat, stop.lng]);
          const marker = L.marker([stop.lat, stop.lng], {
            icon: createNumberedStopIcon({
              stopOrder: stop.stop_order,
              colorHex,
              waitingCount: stop.waiting_count,
              compact: true,
            }),
          });
          const routeTitle = route ? escapeHtml(route.name) : `สาย #${routeId}`;
          marker.bindPopup(
            `<div style="font-size:13px;line-height:1.45;">
              <div style="font-weight:700;">${escapeHtml(stop.name)}</div>
              <div style="color:#475569;">${routeTitle} • จุดจอดที่ ${stop.stop_order}</div>
              <div style="color:#ea580c;font-weight:600;margin-top:2px;">รอรถอยู่ ${stop.waiting_count} คน</div>
            </div>`,
          );
          marker.addTo(layerGroup);
        }
      }
    });

    // Render all live vehicles
    for (const vehicle of vehicles) {
      boundsPoints.push([vehicle.lat, vehicle.lng]);
      const route = routeMap.get(vehicle.route_id);
      const colorHex = resolveRouteColor(route?.color).hex;
      const updatedTime = vehicle.updated_at
        ? new Date(vehicle.updated_at).toLocaleTimeString('th-TH')
        : '-';

      const marker = L.marker([vehicle.lat, vehicle.lng], {
        icon: createVehicleIcon({
          label: vehicle.label,
          colorHex,
        }),
        zIndexOffset: 500,
      });

      marker.bindPopup(
        `<div style="font-size:13px;line-height:1.45;">
          <div style="font-weight:700;">${escapeHtml(vehicle.label)}</div>
          <div style="color:#475569;">สาย: ${route ? escapeHtml(route.name) : `#${vehicle.route_id}`}</div>
          <div style="color:#64748b;font-size:11px;margin-top:2px;">อัปเดตล่าสุด: ${escapeHtml(updatedTime)}</div>
        </div>`,
      );
      marker.addTo(layerGroup);
    }

    if (!hasFittedRef.current && boundsPoints.length > 0) {
      hasFittedRef.current = true;
      if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], 14);
      } else {
        map.fitBounds(L.latLngBounds(boundsPoints), {
          padding: [40, 40],
          maxZoom: 15,
        });
      }
    }
  }, [routes, stops, vehicles, showStops]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;

    const points: L.LatLngTuple[] = [
      ...vehicles.map((v): L.LatLngTuple => [v.lat, v.lng]),
      ...stops.map((s): L.LatLngTuple => [s.lat, s.lng]),
    ];
    if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
    } else if (points.length === 1) {
      map.setView(points[0], 14);
    } else {
      map.setView(CHIANG_MAI_CENTER, 13);
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div ref={containerRef} className="h-full w-full" />
      <button
        type="button"
        onClick={handleRecenter}
        className="absolute top-3 right-3 z-[400] rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur hover:bg-white"
      >
        จัดกึ่งกลางแผนที่
      </button>
    </div>
  );
}
