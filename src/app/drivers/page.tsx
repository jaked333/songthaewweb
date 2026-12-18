'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  formatSupabaseError,
  isSupabaseConfigured,
  supabase,
  type DriverRow,
  type DriverStatus,
  type RouteRow,
  type VehicleRow,
} from '@/lib/supabase';
import { resolveRouteColor } from '@/lib/routeColor';
import { useToast } from '@/components/ToastProvider';

const STATUS_META: Record<
  DriverStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: 'รออนุมัติ',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  approved: {
    label: 'อนุมัติแล้ว',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  suspended: {
    label: 'ระงับ',
    badgeClass: 'bg-red-100 text-red-800 border-red-200',
  },
};

const DEFAULT_CM_LAT = '18.7883';
const DEFAULT_CM_LNG = '98.9853';

export default function DriversPage() {
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [drivers, setDrivers] = useState<DriverRow[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [routes, setRoutes] = useState<RouteRow[]>([]);

  const [statusFilter, setStatusFilter] = useState<'all' | DriverStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyDriverIds, setBusyDriverIds] = useState<Record<number, boolean>>(
    {},
  );
  const [busyVehicleIds, setBusyVehicleIds] = useState<Record<number, boolean>>(
    {},
  );

  // Add Driver Form
  const [showAddDriver, setShowAddDriver] = useState(false);
  const [driverFullName, setDriverFullName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [driverLicenseNo, setDriverLicenseNo] = useState('');
  const [driverVehicleId, setDriverVehicleId] = useState('');
  const [driverRouteId, setDriverRouteId] = useState('');
  const [creatingDriver, setCreatingDriver] = useState(false);

  // Add Vehicle Form
  const [vehicleLabel, setVehicleLabel] = useState('');
  const [vehicleRouteId, setVehicleRouteId] = useState('');
  const [vehicleLat, setVehicleLat] = useState(DEFAULT_CM_LAT);
  const [vehicleLng, setVehicleLng] = useState(DEFAULT_CM_LNG);
  const [creatingVehicle, setCreatingVehicle] = useState(false);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured) {
      showToast({
        type: 'error',
        title: 'ยังไม่ได้ตั้งค่า Supabase',
        description: 'กรุณาตรวจสอบไฟล์ .env.local',
      });
      setLoading(false);
      return;
    }

    const [driversRes, vehiclesRes, routesRes] = await Promise.all([
      supabase.from('drivers').select('*').order('id', { ascending: false }),
      supabase.from('vehicles').select('*').order('id', { ascending: true }),
      supabase.from('routes').select('*').order('id', { ascending: true }),
    ]);

    const firstError =
      driversRes.error || vehiclesRes.error || routesRes.error;
    if (firstError) {
      showToast({
        type: 'error',
        title: 'โหลดข้อมูลคนขับและรถไม่สำเร็จ',
        description: formatSupabaseError(firstError),
      });
      setLoading(false);
      return;
    }

    const fetchedRoutes = routesRes.data ?? [];
    setDrivers(driversRes.data ?? []);
    setVehicles(vehiclesRes.data ?? []);
    setRoutes(fetchedRoutes);
    setVehicleRouteId((prev) =>
      prev || (fetchedRoutes.length > 0 ? String(fetchedRoutes[0].id) : ''),
    );
    setLoading(false);
  }, [showToast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const channel = supabase
      .channel('coop-drivers-vehicles-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'drivers' },
        () => {
          void supabase
            .from('drivers')
            .select('*')
            .order('id', { ascending: false })
            .then(({ data }) => {
              if (data) setDrivers(data);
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
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const routeMap = useMemo(() => {
    const map = new Map<number, RouteRow>();
    for (const r of routes) map.set(r.id, r);
    return map;
  }, [routes]);

  const vehicleMap = useMemo(() => {
    const map = new Map<number, VehicleRow>();
    for (const v of vehicles) map.set(v.id, v);
    return map;
  }, [vehicles]);

  const filteredDrivers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return drivers.filter((driver) => {
      if (statusFilter !== 'all' && driver.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        driver.full_name.toLowerCase().includes(q) ||
        driver.license_no.toLowerCase().includes(q) ||
        (driver.phone ?? '').toLowerCase().includes(q)
      );
    });
  }, [drivers, statusFilter, searchQuery]);

  const setDriverBusy = (driverId: number, busy: boolean) => {
    setBusyDriverIds((prev) => ({ ...prev, [driverId]: busy }));
  };

  const handleUpdateDriverStatus = async (
    driver: DriverRow,
    nextStatus: DriverStatus,
  ) => {
    setDriverBusy(driver.id, true);
    try {
      const { data, error } = await supabase
        .from('drivers')
        .update({
          status: nextStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', driver.id)
        .select('*')
        .single();

      if (error) throw error;
      if (data) {
        setDrivers((prev) => prev.map((d) => (d.id === data.id ? data : d)));
      }
      showToast({
        type: 'success',
        title: `อัปเดตสถานะ "${driver.full_name}" เป็น "${STATUS_META[nextStatus].label}" แล้ว`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'อัปเดตสถานะคนขับไม่สำเร็จ',
        description: formatSupabaseError(err),
      });
    } finally {
      setDriverBusy(driver.id, false);
    }
  };

  const handleAssignDriverRoute = async (
    driver: DriverRow,
    rawRouteId: string,
  ) => {
    const nextRouteId = rawRouteId ? Number(rawRouteId) : null;
    setDriverBusy(driver.id, true);

    try {
      const { data: updatedDriver, error: driverError } = await supabase
        .from('drivers')
        .update({
          assigned_route_id: nextRouteId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', driver.id)
        .select('*')
        .single();

      if (driverError) throw driverError;

      // If driver has a linked vehicle AND a route is selected, sync vehicles.route_id
      if (driver.vehicle_id !== null && nextRouteId !== null) {
        const { data: updatedVehicle, error: vehicleError } = await supabase
          .from('vehicles')
          .update({
            route_id: nextRouteId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', driver.vehicle_id)
          .select('*')
          .single();

        if (vehicleError) throw vehicleError;
        if (updatedVehicle) {
          setVehicles((prev) =>
            prev.map((v) => (v.id === updatedVehicle.id ? updatedVehicle : v)),
          );
        }
      }

      if (updatedDriver) {
        setDrivers((prev) =>
          prev.map((d) => (d.id === updatedDriver.id ? updatedDriver : d)),
        );
      }

      const routeName =
        nextRouteId !== null
          ? routeMap.get(nextRouteId)?.name ?? `สาย #${nextRouteId}`
          : 'ไม่ระบุสาย';
      showToast({
        type: 'success',
        title: `กำหนดสายรถ "${routeName}" ให้ ${driver.full_name} แล้ว`,
        description:
          driver.vehicle_id !== null && nextRouteId !== null
            ? 'อัปเดตสายของรถที่ผูกอยู่บนแอปมือถือแบบเรียลไทม์ด้วยแล้ว'
            : undefined,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'กำหนดสายรถไม่สำเร็จ',
        description: formatSupabaseError(err),
      });
    } finally {
      setDriverBusy(driver.id, false);
    }
  };

  const handleLinkDriverVehicle = async (
    driver: DriverRow,
    rawVehicleId: string,
  ) => {
    const nextVehicleId = rawVehicleId ? Number(rawVehicleId) : null;
    setDriverBusy(driver.id, true);

    try {
      const { data: updatedDriver, error } = await supabase
        .from('drivers')
        .update({
          vehicle_id: nextVehicleId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', driver.id)
        .select('*')
        .single();

      if (error) throw error;
      if (updatedDriver) {
        setDrivers((prev) =>
          prev.map((d) => (d.id === updatedDriver.id ? updatedDriver : d)),
        );
      }

      const vehicleLabelText =
        nextVehicleId !== null
          ? vehicleMap.get(nextVehicleId)?.label ?? `รถ #${nextVehicleId}`
          : 'ยกเลิกการผูกกับรถ';
      showToast({
        type: 'success',
        title: `อัปเดตรถของ ${driver.full_name}: ${vehicleLabelText}`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'ผูกกับรถไม่สำเร็จ',
        description: formatSupabaseError(err),
      });
    } finally {
      setDriverBusy(driver.id, false);
    }
  };

  const handleCreateDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullName = driverFullName.trim();
    const licenseNo = driverLicenseNo.trim();
    const phone = driverPhone.trim();

    if (!fullName || !licenseNo) {
      showToast({
        type: 'error',
        title: 'กรุณากรอกชื่อ-นามสกุล และเลขที่ใบขับขี่สาธารณะ',
      });
      return;
    }

    const parsedVehicleId = driverVehicleId ? Number(driverVehicleId) : null;
    const parsedRouteId = driverRouteId ? Number(driverRouteId) : null;

    setCreatingDriver(true);
    try {
      const { data, error } = await supabase
        .from('drivers')
        .insert({
          full_name: fullName,
          phone: phone || null,
          license_no: licenseNo,
          vehicle_id: parsedVehicleId,
          assigned_route_id: parsedRouteId,
          status: 'pending',
        })
        .select('*')
        .single();

      if (error) throw error;

      if (parsedVehicleId !== null && parsedRouteId !== null) {
        const { data: updatedVehicle, error: vehErr } = await supabase
          .from('vehicles')
          .update({
            route_id: parsedRouteId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', parsedVehicleId)
          .select('*')
          .single();

        if (!vehErr && updatedVehicle) {
          setVehicles((prev) =>
            prev.map((v) => (v.id === updatedVehicle.id ? updatedVehicle : v)),
          );
        }
      }

      if (data) {
        setDrivers((prev) => [data, ...prev]);
      }

      setDriverFullName('');
      setDriverPhone('');
      setDriverLicenseNo('');
      setDriverVehicleId('');
      setDriverRouteId('');
      setShowAddDriver(false);

      showToast({
        type: 'success',
        title: `เพิ่มคนขับ "${fullName}" สำเร็จ`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'เพิ่มคนขับไม่สำเร็จ',
        description: formatSupabaseError(err),
      });
    } finally {
      setCreatingDriver(false);
    }
  };

  const handleCreateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = vehicleLabel.trim();
    const routeId = Number(vehicleRouteId);
    const lat = Number(vehicleLat);
    const lng = Number(vehicleLng);

    if (!label) {
      showToast({ type: 'error', title: 'กรุณาระบุชื่อ/ป้ายเรียกรถ' });
      return;
    }
    if (!routeId || Number.isNaN(routeId)) {
      showToast({ type: 'error', title: 'กรุณาเลือกสายรถสำหรับรถคันนี้' });
      return;
    }
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      showToast({ type: 'error', title: 'กรุณาระบุพิกัดเริ่มต้นให้ถูกต้อง' });
      return;
    }

    setCreatingVehicle(true);
    try {
      const { data, error } = await supabase
        .from('vehicles')
        .insert({
          label,
          route_id: routeId,
          lat,
          lng,
          updated_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (error) throw error;
      if (data) {
        setVehicles((prev) => [...prev, data].sort((a, b) => a.id - b.id));
      }
      setVehicleLabel('');
      showToast({
        type: 'success',
        title: `เพิ่มรถ "${label}" สำเร็จ`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'เพิ่มรถไม่สำเร็จ',
        description: formatSupabaseError(err),
      });
    } finally {
      setCreatingVehicle(false);
    }
  };

  const handleReassignVehicleRoute = async (
    vehicle: VehicleRow,
    rawRouteId: string,
  ) => {
    const nextRouteId = Number(rawRouteId);
    if (!nextRouteId || Number.isNaN(nextRouteId)) return;

    setBusyVehicleIds((prev) => ({ ...prev, [vehicle.id]: true }));
    try {
      const { data, error } = await supabase
        .from('vehicles')
        .update({
          route_id: nextRouteId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', vehicle.id)
        .select('*')
        .single();

      if (error) throw error;
      if (data) {
        setVehicles((prev) => prev.map((v) => (v.id === data.id ? data : v)));
      }
      const routeName =
        routeMap.get(nextRouteId)?.name ?? `สาย #${nextRouteId}`;
      showToast({
        type: 'success',
        title: `ย้ายรถ "${vehicle.label}" ไปยัง ${routeName} แล้ว`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'ย้ายสายรถไม่สำเร็จ',
        description: formatSupabaseError(err),
      });
    } finally {
      setBusyVehicleIds((prev) => ({ ...prev, [vehicle.id]: false }));
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">ควบคุมคนขับและรถ</h2>
          <p className="mt-1 text-sm text-slate-500">
            ตรวจสอบอนุมัติบัญชีคนขับ ระงับการใช้งาน ผูกกับรถ และกำหนดสายรถแบบเรียลไทม์
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddDriver((v) => !v)}
          className="inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
        >
          {showAddDriver ? 'ปิดฟอร์มเพิ่มคนขับ' : '+ เพิ่มคนขับใหม่'}
        </button>
      </div>

      {/* Add Driver Form */}
      {showAddDriver && (
        <form
          onSubmit={handleCreateDriver}
          className="rounded-2xl border border-teal-200 bg-white p-5 shadow-xs"
        >
          <h3 className="text-base font-bold text-slate-900">เพิ่มคนขับใหม่</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            บัญชีใหม่จะเริ่มที่สถานะ &ldquo;รออนุมัติ&rdquo; โดยสามารถอนุมัติได้ทันทีจากตารางด้านล่าง
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                ชื่อ-นามสกุล *
              </label>
              <input
                type="text"
                required
                value={driverFullName}
                onChange={(e) => setDriverFullName(e.target.value)}
                placeholder="เช่น นายสมชาย ใจดี"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                เบอร์โทรศัพท์
              </label>
              <input
                type="text"
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
                placeholder="08x-xxx-xxxx"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                เลขที่ใบขับขี่สาธารณะ *
              </label>
              <input
                type="text"
                required
                value={driverLicenseNo}
                onChange={(e) => setDriverLicenseNo(e.target.value)}
                placeholder="เช่น ท.2-50012345"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                ผูกกับรถ (ไม่บังคับ)
              </label>
              <select
                value={driverVehicleId}
                onChange={(e) => setDriverVehicleId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              >
                <option value="">— ยังไม่ผูกกับรถ —</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                กำหนดสายรถ (ไม่บังคับ)
              </label>
              <select
                value={driverRouteId}
                onChange={(e) => setDriverRouteId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              >
                <option value="">— ยังไม่กำหนดสาย —</option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.color})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddDriver(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={creatingDriver}
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {creatingDriver ? 'กำลังบันทึก...' : 'บันทึกคนขับใหม่'}
            </button>
          </div>
        </form>
      )}

      {/* Drivers Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: `ทั้งหมด (${drivers.length})` },
                {
                  key: 'pending',
                  label: `รออนุมัติ (${drivers.filter((d) => d.status === 'pending').length})`,
                },
                {
                  key: 'approved',
                  label: `อนุมัติแล้ว (${drivers.filter((d) => d.status === 'approved').length})`,
                },
                {
                  key: 'suspended',
                  label: `ระงับ (${drivers.filter((d) => d.status === 'suspended').length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === tab.key
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาชื่อ, เลขใบขับขี่, เบอร์โทร..."
            className="w-full sm:w-64 rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-teal-600 focus:outline-none"
          />
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-400">
            กำลังโหลดข้อมูลคนขับ...
          </div>
        ) : filteredDrivers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
            ไม่พบข้อมูลคนขับตามเงื่อนไขที่เลือก
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-3.5 py-3">ชื่อคนขับ</th>
                  <th className="px-3.5 py-3">ใบขับขี่ / โทร</th>
                  <th className="px-3.5 py-3">สถานะ</th>
                  <th className="px-3.5 py-3">ผูกกับรถ</th>
                  <th className="px-3.5 py-3">กำหนดสายรถ</th>
                  <th className="px-3.5 py-3 text-right">การจัดการบัญชี</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDrivers.map((driver) => {
                  const busy = Boolean(busyDriverIds[driver.id]);
                  const meta = STATUS_META[driver.status] ?? STATUS_META.pending;
                  const linkedVehicle =
                    driver.vehicle_id !== null
                      ? vehicleMap.get(driver.vehicle_id)
                      : undefined;
                  const assignedRoute =
                    driver.assigned_route_id !== null
                      ? routeMap.get(driver.assigned_route_id)
                      : undefined;

                  return (
                    <tr key={driver.id} className="hover:bg-slate-50/70">
                      <td className="px-3.5 py-3 align-top">
                        <div className="font-semibold text-slate-900">
                          {driver.full_name}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          ID #{driver.id}
                        </div>
                      </td>

                      <td className="px-3.5 py-3 align-top">
                        <div className="font-mono text-xs font-medium text-slate-800">
                          {driver.license_no}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {driver.phone || '—'}
                        </div>
                      </td>

                      <td className="px-3.5 py-3 align-top">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>

                      <td className="px-3.5 py-3 align-top">
                        <select
                          disabled={busy}
                          value={driver.vehicle_id ?? ''}
                          onChange={(e) =>
                            void handleLinkDriverVehicle(driver, e.target.value)
                          }
                          aria-label={`ผูกกับรถสำหรับ ${driver.full_name}`}
                          className="w-44 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-600 focus:outline-none disabled:opacity-50"
                        >
                          <option value="">— ยังไม่ผูกกับรถ —</option>
                          {vehicles.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                        {linkedVehicle && (
                          <div className="mt-1 text-[11px] text-slate-400">
                            รถปัจจุบัน: {linkedVehicle.label}
                          </div>
                        )}
                      </td>

                      <td className="px-3.5 py-3 align-top">
                        <select
                          disabled={busy}
                          value={driver.assigned_route_id ?? ''}
                          onChange={(e) =>
                            void handleAssignDriverRoute(driver, e.target.value)
                          }
                          aria-label={`กำหนดสายรถสำหรับ ${driver.full_name}`}
                          className="w-52 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-600 focus:outline-none disabled:opacity-50"
                        >
                          <option value="">— ยังไม่กำหนดสาย —</option>
                          {routes.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name} ({r.color})
                            </option>
                          ))}
                        </select>
                        {assignedRoute && (
                          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{
                                backgroundColor: resolveRouteColor(
                                  assignedRoute.color,
                                ).hex,
                              }}
                            />
                            <span>{assignedRoute.name}</span>
                          </div>
                        )}
                      </td>

                      <td className="px-3.5 py-3 align-top text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {driver.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleUpdateDriverStatus(driver, 'approved')
                              }
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              อนุมัติ
                            </button>
                          )}

                          {driver.status === 'suspended' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleUpdateDriverStatus(driver, 'approved')
                              }
                              className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                              เปิดใช้งานอีกครั้ง
                            </button>
                          )}

                          {driver.status !== 'suspended' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleUpdateDriverStatus(driver, 'suspended')
                              }
                              className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                            >
                              ระงับบัญชี
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Vehicles Management Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
        <div>
          <h3 className="text-lg font-bold text-slate-900">
            จัดการรถสองแถวในระบบ ({vehicles.length} คัน)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            เพิ่มรถคันใหม่หรือย้ายสายรถให้รถแต่ละคันโดยตรง (อัปเดตไปยังแอปผู้โดยสารแบบเรียลไทม์)
          </p>
        </div>

        {/* Add Vehicle Form */}
        <form
          onSubmit={handleCreateVehicle}
          className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              ชื่อ / รหัสรถ *
            </label>
            <input
              type="text"
              required
              value={vehicleLabel}
              onChange={(e) => setVehicleLabel(e.target.value)}
              placeholder="เช่น รถเหลือง-02"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              สายรถประจำ *
            </label>
            <select
              required
              value={vehicleRouteId}
              onChange={(e) => setVehicleRouteId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            >
              <option value="">— เลือกสายรถ —</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.color})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              ละติจูดเริ่มต้น (Chiang Mai)
            </label>
            <input
              type="number"
              step="any"
              required
              value={vehicleLat}
              onChange={(e) => setVehicleLat(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              ลองจิจูดเริ่มต้น (Chiang Mai)
            </label>
            <input
              type="number"
              step="any"
              required
              value={vehicleLng}
              onChange={(e) => setVehicleLng(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <button
              type="submit"
              disabled={creatingVehicle || routes.length === 0}
              className="w-full rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {creatingVehicle ? 'กำลังเพิ่มรถ...' : '+ เพิ่มรถใหม่'}
            </button>
          </div>
        </form>

        {/* Vehicles Table */}
        {vehicles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
            ยังไม่มีรถในระบบ
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-3.5 py-2.5">ชื่อ / รหัสรถ</th>
                  <th className="px-3.5 py-2.5">สายรถที่สังกัด (ปรับเปลี่ยนได้ทันที)</th>
                  <th className="px-3.5 py-2.5">พิกัดล่าสุด</th>
                  <th className="px-3.5 py-2.5">อัปเดตล่าสุด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vehicles.map((vehicle) => {
                  const busy = Boolean(busyVehicleIds[vehicle.id]);
                  const route = routeMap.get(vehicle.route_id);
                  const colorStyle = resolveRouteColor(route?.color);
                  return (
                    <tr key={vehicle.id} className="hover:bg-slate-50/70">
                      <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: colorStyle.hex }}
                          />
                          <span>{vehicle.label}</span>
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <select
                          disabled={busy}
                          value={vehicle.route_id}
                          onChange={(e) =>
                            void handleReassignVehicleRoute(
                              vehicle,
                              e.target.value,
                            )
                          }
                          aria-label={`เปลี่ยนสายรถสำหรับ ${vehicle.label}`}
                          className="w-60 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-600 focus:outline-none disabled:opacity-50"
                        >
                          {routes.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name} ({r.color})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-xs text-slate-500">
                        {vehicle.lat.toFixed(5)}, {vehicle.lng.toFixed(5)}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-slate-500">
                        {vehicle.updated_at
                          ? new Date(vehicle.updated_at).toLocaleString('th-TH')
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
