'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  formatSupabaseError,
  isSupabaseConfigured,
  supabase,
  type DriverRow,
  type RouteRow,
  type StopRow,
  type VehicleRow,
} from '@/lib/supabase';
import { resolveRouteColor } from '@/lib/routeColor';
import { useToast } from '@/components/ToastProvider';

const OverviewMapClient = dynamic(
  () => import('@/components/OverviewMapClient'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-500">
        กำลังโหลดแผนที่ OpenStreetMap...
      </div>
    ),
  },
);

export default function OverviewPage() {
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [routes, setRoutes] = useState<RouteRow[]>([]);
  const [stops, setStops] = useState<StopRow[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [drivers, setDrivers] = useState<DriverRow[]>([]);
  const [showStopsOnMap, setShowStopsOnMap] = useState(true);

  const loadAll = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setErrorMsg(
        'ยังไม่ได้ตั้งค่า NEXT_PUBLIC_SUPABASE_URL หรือ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      );
      setLoading(false);
      return;
    }

    setErrorMsg(null);
    const [routesRes, stopsRes, vehiclesRes, driversRes] = await Promise.all([
      supabase.from('routes').select('*').order('id', { ascending: true }),
      supabase.from('stops').select('*').order('stop_order', { ascending: true }),
      supabase.from('vehicles').select('*').order('id', { ascending: true }),
      supabase.from('drivers').select('*').order('id', { ascending: true }),
    ]);

    const firstError =
      routesRes.error || stopsRes.error || vehiclesRes.error || driversRes.error;
    if (firstError) {
      const msg = formatSupabaseError(firstError, 'ไม่สามารถโหลดข้อมูลภาพรวมได้');
      setErrorMsg(msg);
      showToast({
        type: 'error',
        title: 'โหลดข้อมูลไม่สำเร็จ',
        description: msg,
      });
    } else {
      setRoutes(routesRes.data ?? []);
      setStops(stopsRes.data ?? []);
      setVehicles(vehiclesRes.data ?? []);
      setDrivers(driversRes.data ?? []);
    }
    setLoading(false);
  }, [showToast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const channel = supabase
      .channel('coop-overview-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'routes' },
        () => {
          void supabase
            .from('routes')
            .select('*')
            .order('id', { ascending: true })
            .then(({ data }) => {
              if (data) setRoutes(data);
            });
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'stops' },
        () => {
          void supabase
            .from('stops')
            .select('*')
            .order('stop_order', { ascending: true })
            .then(({ data }) => {
              if (data) setStops(data);
            });
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'vehicles' },
        () => {
          void supabase
            .from('vehicles')
            .select('*')
            .order('id', { ascending: true })
            .then(({ data }) => {
              if (data) setVehicles(data);
            });
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'drivers' },
        () => {
          void supabase
            .from('drivers')
            .select('*')
            .order('id', { ascending: true })
            .then(({ data }) => {
              if (data) setDrivers(data);
            });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const totalWaiting = useMemo(
    () => stops.reduce((sum, s) => sum + (s.waiting_count ?? 0), 0),
    [stops],
  );

  const driverStats = useMemo(() => {
    let approved = 0;
    let pending = 0;
    let suspended = 0;
    for (const d of drivers) {
      if (d.status === 'approved') approved += 1;
      else if (d.status === 'pending') pending += 1;
      else if (d.status === 'suspended') suspended += 1;
    }
    return { approved, pending, suspended, total: drivers.length };
  }, [drivers]);

  const routeMap = useMemo(() => {
    const map = new Map<number, RouteRow>();
    for (const r of routes) map.set(r.id, r);
    return map;
  }, [routes]);

  const waitingStops = useMemo(
    () =>
      stops
        .filter((s) => s.waiting_count > 0)
        .sort((a, b) => b.waiting_count - a.waiting_count),
    [stops],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">ภาพรวมการเดินรถ</h2>
          <p className="mt-1 text-sm text-slate-500">
            สรุปข้อมูลสายรถ จุดจอด ผู้โดยสารรอรถ และตำแหน่งรถสองแถวแบบเรียลไทม์
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? 'กำลังโหลด...' : 'รีเฟรชข้อมูล'}
          </button>
          <Link
            href="/routes"
            className="rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
          >
            จัดการสายรถและจุดจอด
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <p className="font-semibold">เกิดข้อผิดพลาดในการดึงข้อมูล</p>
          <p className="mt-1 text-xs">{errorMsg}</p>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">สายรถทั้งหมด</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-slate-900">
              {loading ? '—' : routes.length}
            </span>
            <span className="text-xs font-medium text-teal-700">สาย</span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            รถในระบบทั้งหมด {vehicles.length} คัน
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">จุดจอดทั้งหมด</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-slate-900">
              {loading ? '—' : stops.length}
            </span>
            <span className="text-xs font-medium text-sky-700">จุดจอด</span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            ครอบคลุมทุกสายรถในเชียงใหม่
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">
            ผู้โดยสารรอรถขณะนี้ (Realtime)
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-orange-600">
              {loading ? '—' : totalWaiting}
            </span>
            <span className="text-xs font-medium text-orange-600">คน</span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            มีผู้โดยสารรออยู่ {waitingStops.length} จุดจอด
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">
            สถานะคนขับ ({driverStats.total} คน)
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800">
              อนุมัติ {driverStats.approved}
            </span>
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-800">
              รออนุมัติ {driverStats.pending}
            </span>
            <span className="rounded-full bg-red-100 px-2.5 py-1 text-red-800">
              ระงับ {driverStats.suspended}
            </span>
          </div>
          <Link
            href="/drivers"
            className="mt-3 inline-block text-xs font-semibold text-teal-700 hover:underline"
          >
            ตรวจสอบและจัดการบัญชีคนขับ →
          </Link>
        </div>
      </div>

      {/* Live Map + Live Side Lists */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                แผนที่ติดตามรถสองแถวทั้งหมดแบบเรียลไทม์
              </h3>
              <p className="text-xs text-slate-500">
                แสดงพิกัดรถล่าสุดและจุดรอรับผู้โดยสารอัตโนมัติผ่าน Supabase Realtime
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={showStopsOnMap}
                onChange={(e) => setShowStopsOnMap(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
              />
              แสดงจุดจอดและเส้นทาง
            </label>
          </div>
          <div className="h-[460px] w-full">
            <OverviewMapClient
              routes={routes}
              stops={stops}
              vehicles={vehicles}
              showStops={showStopsOnMap}
            />
          </div>
        </div>

        <div className="space-y-6">
          {/* Active Vehicles */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                รถที่กำลังวิ่งในระบบ ({vehicles.length})
              </h3>
              <Link
                href="/drivers"
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                จัดการรถ
              </Link>
            </div>
            {vehicles.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                ยังไม่มีข้อมูลรถในตาราง vehicles
              </p>
            ) : (
              <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto">
                {vehicles.map((v) => {
                  const route = routeMap.get(v.route_id);
                  const colorStyle = resolveRouteColor(route?.color);
                  return (
                    <li
                      key={v.id}
                      className="flex items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: colorStyle.hex }}
                          />
                          <span className="font-semibold text-slate-900 truncate">
                            {v.label}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                          {route ? route.name : `สาย #${v.route_id}`}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {v.updated_at
                          ? new Date(v.updated_at).toLocaleTimeString('th-TH')
                          : '-'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Waiting Passengers */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                จุดจอดที่มีผู้โดยสารรอ
              </h3>
              <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-700">
                รวม {totalWaiting} คน
              </span>
            </div>
            {waitingStops.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                ยังไม่มีผู้โดยสารกดรอรถในขณะนี้
              </p>
            ) : (
              <ul className="max-h-52 divide-y divide-slate-100 overflow-y-auto">
                {waitingStops.map((stop) => {
                  const route = routeMap.get(stop.route_id);
                  return (
                    <li
                      key={stop.id}
                      className="flex items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {stop.name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {route ? route.name : `สาย #${stop.route_id}`} • จุดที่{' '}
                          {stop.stop_order}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-orange-500 px-2.5 py-0.5 text-xs font-bold text-white">
                        รอ {stop.waiting_count}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
