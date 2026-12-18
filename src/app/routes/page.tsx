'use client';

import dynamic from 'next/dynamic';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatSupabaseError,
  isSupabaseConfigured,
  supabase,
  type RouteRow,
  type StopRow,
  type VehicleRow,
} from '@/lib/supabase';
import { ROUTE_COLOR_PRESETS, resolveRouteColor } from '@/lib/routeColor';
import { useToast } from '@/components/ToastProvider';

const RouteEditorMapClient = dynamic(
  () => import('@/components/RouteEditorMapClient'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-500">
        กำลังโหลดแผนที่เส้นทาง...
      </div>
    ),
  },
);

type RouteFormState = {
  id: number | null;
  name: string;
  color: string;
  fare: string;
};

const EMPTY_ROUTE_FORM: RouteFormState = {
  id: null,
  name: '',
  color: 'แดง',
  fare: '15',
};

export default function RoutesPage() {
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [routes, setRoutes] = useState<RouteRow[]>([]);
  const [stops, setStops] = useState<StopRow[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);

  const [selectedRouteId, setSelectedRouteId] = useState<number | null>(null);
  const [selectedStopId, setSelectedStopId] = useState<number | null>(null);

  // Route modal / form state
  const [routeFormOpen, setRouteFormOpen] = useState(false);
  const [routeForm, setRouteForm] = useState<RouteFormState>(EMPTY_ROUTE_FORM);
  const [savingRoute, setSavingRoute] = useState(false);
  const [confirmDeleteRouteId, setConfirmDeleteRouteId] = useState<number | null>(
    null,
  );
  const [deletingRouteId, setDeletingRouteId] = useState<number | null>(null);

  // Add stop from map click
  const [pendingPoint, setPendingPoint] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [newStopName, setNewStopName] = useState('');
  const [addingStop, setAddingStop] = useState(false);
  const stopNameInputRef = useRef<HTMLInputElement | null>(null);

  // Inline stop rename / reorder / delete
  const [editingStopId, setEditingStopId] = useState<number | null>(null);
  const [editingStopName, setEditingStopName] = useState('');
  const [busyStopAction, setBusyStopAction] = useState(false);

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

    const [routesRes, stopsRes, vehiclesRes] = await Promise.all([
      supabase.from('routes').select('*').order('id', { ascending: true }),
      supabase.from('stops').select('*').order('stop_order', { ascending: true }),
      supabase.from('vehicles').select('*').order('id', { ascending: true }),
    ]);

    const firstError = routesRes.error || stopsRes.error || vehiclesRes.error;
    if (firstError) {
      showToast({
        type: 'error',
        title: 'โหลดข้อมูลสายรถไม่สำเร็จ',
        description: formatSupabaseError(firstError),
      });
      setLoading(false);
      return;
    }

    const fetchedRoutes = routesRes.data ?? [];
    setRoutes(fetchedRoutes);
    setStops(stopsRes.data ?? []);
    setVehicles(vehiclesRes.data ?? []);
    setSelectedRouteId((prev) => {
      if (prev !== null && fetchedRoutes.some((r) => r.id === prev)) {
        return prev;
      }
      return fetchedRoutes.length > 0 ? fetchedRoutes[0].id : null;
    });
    setLoading(false);
  }, [showToast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const channel = supabase
      .channel('coop-routes-editor-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'routes' },
        () => {
          void supabase
            .from('routes')
            .select('*')
            .order('id', { ascending: true })
            .then(({ data }) => {
              if (!data) return;
              setRoutes(data);
              setSelectedRouteId((prev) => {
                if (prev !== null && data.some((r) => r.id === prev)) return prev;
                return data.length > 0 ? data[0].id : null;
              });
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
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) ?? null,
    [routes, selectedRouteId],
  );

  const routeStops = useMemo(
    () =>
      stops
        .filter((s) => s.route_id === selectedRouteId)
        .sort((a, b) => a.stop_order - b.stop_order),
    [stops, selectedRouteId],
  );

  const routeVehicles = useMemo(
    () => vehicles.filter((v) => v.route_id === selectedRouteId),
    [vehicles, selectedRouteId],
  );

  const stopCountsByRoute = useMemo(() => {
    const counts = new Map<number, number>();
    for (const s of stops) {
      counts.set(s.route_id, (counts.get(s.route_id) ?? 0) + 1);
    }
    return counts;
  }, [stops]);

  const selectedColorStyle = resolveRouteColor(selectedRoute?.color);

  // Route CRUD handlers
  const openCreateRoute = () => {
    setRouteForm(EMPTY_ROUTE_FORM);
    setRouteFormOpen(true);
  };

  const openEditRoute = (route: RouteRow) => {
    setRouteForm({
      id: route.id,
      name: route.name,
      color: route.color,
      fare: String(route.fare),
    });
    setRouteFormOpen(true);
  };

  const handleSaveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = routeForm.name.trim();
    const trimmedColor = routeForm.color.trim();
    const parsedFare = Number(routeForm.fare);

    if (!trimmedName) {
      showToast({ type: 'error', title: 'กรุณาระบุชื่อสายรถ' });
      return;
    }
    if (!trimmedColor) {
      showToast({ type: 'error', title: 'กรุณาระบุสีรถ' });
      return;
    }
    if (Number.isNaN(parsedFare) || parsedFare < 0) {
      showToast({ type: 'error', title: 'กรุณาระบุอัตราค่าโดยสารที่ถูกต้อง' });
      return;
    }

    setSavingRoute(true);
    try {
      if (routeForm.id === null) {
        const { data, error } = await supabase
          .from('routes')
          .insert({
            name: trimmedName,
            color: trimmedColor,
            fare: parsedFare,
          })
          .select('*')
          .single();

        if (error) throw error;
        if (data) {
          setRoutes((prev) => [...prev, data].sort((a, b) => a.id - b.id));
          setSelectedRouteId(data.id);
        }
        showToast({ type: 'success', title: `เพิ่มสายรถ "${trimmedName}" สำเร็จ` });
      } else {
        const { data, error } = await supabase
          .from('routes')
          .update({
            name: trimmedName,
            color: trimmedColor,
            fare: parsedFare,
          })
          .eq('id', routeForm.id)
          .select('*')
          .single();

        if (error) throw error;
        if (data) {
          setRoutes((prev) =>
            prev.map((r) => (r.id === data.id ? data : r)),
          );
        }
        showToast({ type: 'success', title: `แก้ไขสายรถ "${trimmedName}" สำเร็จ` });
      }
      setRouteFormOpen(false);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'บันทึกสายรถไม่สำเร็จ',
        description: formatSupabaseError(err),
      });
    } finally {
      setSavingRoute(false);
    }
  };

  const handleDeleteRoute = async (route: RouteRow) => {
    setDeletingRouteId(route.id);
    try {
      const { error } = await supabase.from('routes').delete().eq('id', route.id);
      if (error) throw error;

      setRoutes((prev) => {
        const next = prev.filter((r) => r.id !== route.id);
        if (selectedRouteId === route.id) {
          setSelectedRouteId(next.length > 0 ? next[0].id : null);
        }
        return next;
      });
      setConfirmDeleteRouteId(null);
      showToast({ type: 'success', title: `ลบสายรถ "${route.name}" แล้ว` });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'ลบสายรถไม่สำเร็จ',
        description: formatSupabaseError(err),
      });
    } finally {
      setDeletingRouteId(null);
    }
  };

  // Stop map click + add stop
  const handleMapClick = useCallback((lat: number, lng: number) => {
    setPendingPoint({ lat, lng });
    window.setTimeout(() => {
      stopNameInputRef.current?.focus();
    }, 50);
  }, []);

  const handleAddStop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRouteId || !pendingPoint) return;

    const trimmedName = newStopName.trim();
    if (!trimmedName) {
      showToast({ type: 'error', title: 'กรุณาระบุชื่อจุดจอด' });
      return;
    }

    const maxOrder = routeStops.reduce(
      (max, stop) => Math.max(max, stop.stop_order),
      0,
    );
    const nextOrder = maxOrder + 1;

    setAddingStop(true);
    try {
      const { data, error } = await supabase
        .from('stops')
        .insert({
          route_id: selectedRouteId,
          stop_order: nextOrder,
          name: trimmedName,
          lat: pendingPoint.lat,
          lng: pendingPoint.lng,
          waiting_count: 0,
        })
        .select('*')
        .single();

      if (error) throw error;
      if (data) {
        setStops((prev) =>
          [...prev, data].sort((a, b) => a.stop_order - b.stop_order),
        );
        setSelectedStopId(data.id);
      }
      setPendingPoint(null);
      setNewStopName('');
      showToast({
        type: 'success',
        title: `เพิ่มจุดจอด "${trimmedName}" (ลำดับที่ ${nextOrder}) สำเร็จ`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'เพิ่มจุดจอดไม่สำเร็จ',
        description: formatSupabaseError(err),
      });
    } finally {
      setAddingStop(false);
    }
  };

  // Inline rename
  const startRenameStop = (stop: StopRow) => {
    setEditingStopId(stop.id);
    setEditingStopName(stop.name);
  };

  const handleSaveRenameStop = async (stopId: number) => {
    const trimmed = editingStopName.trim();
    if (!trimmed) {
      showToast({ type: 'error', title: 'ชื่อจุดจอดต้องไม่ว่าง' });
      return;
    }
    setBusyStopAction(true);
    try {
      const { data, error } = await supabase
        .from('stops')
        .update({ name: trimmed })
        .eq('id', stopId)
        .select('*')
        .single();

      if (error) throw error;
      if (data) {
        setStops((prev) => prev.map((s) => (s.id === data.id ? data : s)));
      }
      setEditingStopId(null);
      showToast({ type: 'success', title: 'เปลี่ยนชื่อจุดจอดแล้ว' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'แก้ไขชื่อจุดจอดไม่สำเร็จ',
        description: formatSupabaseError(err),
      });
    } finally {
      setBusyStopAction(false);
    }
  };

  // Move Up / Move Down via reorder_route_stops RPC
  const handleMoveStop = async (index: number, direction: 'up' | 'down') => {
    if (!selectedRouteId) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= routeStops.length) return;

    const reordered = [...routeStops];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    const orderedIds = reordered.map((s) => s.id);

    setBusyStopAction(true);
    try {
      const { error } = await supabase.rpc('reorder_route_stops', {
        p_route_id: selectedRouteId,
        p_stop_ids: orderedIds,
      });
      if (error) throw error;

      // Optimistic local update matching new order
      const orderMap = new Map<number, number>();
      orderedIds.forEach((id, idx) => orderMap.set(id, idx + 1));
      setStops((prev) =>
        prev.map((s) =>
          s.route_id === selectedRouteId && orderMap.has(s.id)
            ? { ...s, stop_order: orderMap.get(s.id)! }
            : s,
        ),
      );
      showToast({ type: 'success', title: 'อัปเดตลำดับจุดจอดแล้ว' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'จัดลำดับจุดจอดไม่สำเร็จ',
        description: formatSupabaseError(err),
      });
    } finally {
      setBusyStopAction(false);
    }
  };

  // Delete stop + gapless reorder via reorder_route_stops RPC
  const handleDeleteStop = async (stop: StopRow) => {
    if (!selectedRouteId) return;
    const remainingIds = routeStops
      .filter((s) => s.id !== stop.id)
      .map((s) => s.id);

    setBusyStopAction(true);
    try {
      const { error: deleteError } = await supabase
        .from('stops')
        .delete()
        .eq('id', stop.id);
      if (deleteError) throw deleteError;

      if (remainingIds.length > 0) {
        const { error: reorderError } = await supabase.rpc(
          'reorder_route_stops',
          {
            p_route_id: selectedRouteId,
            p_stop_ids: remainingIds,
          },
        );
        if (reorderError) throw reorderError;
      }

      const orderMap = new Map<number, number>();
      remainingIds.forEach((id, idx) => orderMap.set(id, idx + 1));
      setStops((prev) =>
        prev
          .filter((s) => s.id !== stop.id)
          .map((s) =>
            s.route_id === selectedRouteId && orderMap.has(s.id)
              ? { ...s, stop_order: orderMap.get(s.id)! }
              : s,
          ),
      );
      if (selectedStopId === stop.id) setSelectedStopId(null);
      showToast({
        type: 'success',
        title: `ลบจุดจอด "${stop.name}" และจัดลำดับใหม่แล้ว`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'ลบจุดจอดไม่สำเร็จ',
        description: formatSupabaseError(err),
      });
    } finally {
      setBusyStopAction(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            จัดการสายรถและเส้นทาง
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            เพิ่ม/แก้ไขสายรถ กำหนดค่าโดยสาร และคลิกบนแผนที่เพื่อปักจุดจอดพร้อมจัดลำดับ
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateRoute}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
        >
          <span>+ เพิ่มสายรถใหม่</span>
        </button>
      </div>

      {/* Add / Edit Route Modal */}
      {routeFormOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {routeForm.id === null ? 'เพิ่มสายรถใหม่' : 'แก้ไขข้อมูลสายรถ'}
              </h3>
              <button
                type="button"
                onClick={() => setRouteFormOpen(false)}
                className="rounded-lg px-2 py-1 text-sm text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveRoute} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  ชื่อสายรถ
                </label>
                <input
                  type="text"
                  required
                  value={routeForm.name}
                  onChange={(e) =>
                    setRouteForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="เช่น สายแม่โจ้ - กาดหลวง"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  สีรถประจำสาย
                </label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ROUTE_COLOR_PRESETS.map((preset) => {
                    const active =
                      routeForm.color.trim().toLowerCase() ===
                      preset.value.toLowerCase();
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() =>
                          setRouteForm((prev) => ({
                            ...prev,
                            color: preset.value,
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                          active
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-white/60"
                          style={{ backgroundColor: preset.hex }}
                        />
                        {preset.value}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  required
                  value={routeForm.color}
                  onChange={(e) =>
                    setRouteForm((prev) => ({ ...prev, color: e.target.value }))
                  }
                  placeholder="ระบุสี เช่น แดง, เหลือง, เขียว หรือ #dc2626"
                  className="mt-2 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  อัตราค่าโดยสาร (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  required
                  value={routeForm.fare}
                  onChange={(e) =>
                    setRouteForm((prev) => ({ ...prev, fare: e.target.value }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRouteFormOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingRoute}
                  className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {savingRoute ? 'กำลังบันทึก...' : 'บันทึกสายรถ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Main Grid: Left Routes List + Center Map + Right Stops Order */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Panel: Routes List */}
        <section className="xl:col-span-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              รายการสายรถ ({routes.length})
            </h3>
            {loading && (
              <span className="text-xs text-slate-400">กำลังโหลด...</span>
            )}
          </div>

          {routes.length === 0 && !loading ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 p-6 text-center">
              <p className="text-sm font-medium text-slate-600">
                ยังไม่มีสายรถในระบบ
              </p>
              <button
                type="button"
                onClick={openCreateRoute}
                className="mt-3 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
              >
                + เพิ่มสายรถแรก
              </button>
            </div>
          ) : (
            <ul className="space-y-2 overflow-y-auto max-h-[640px] pr-1">
              {routes.map((route) => {
                const isSelected = route.id === selectedRouteId;
                const colorStyle = resolveRouteColor(route.color);
                const count = stopCountsByRoute.get(route.id) ?? 0;
                const confirmingDelete = confirmDeleteRouteId === route.id;

                return (
                  <li
                    key={route.id}
                    className={`rounded-xl border p-3 transition ${
                      isSelected
                        ? 'border-teal-500 bg-teal-50/60 ring-1 ring-teal-500/30'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRouteId(route.id);
                        setSelectedStopId(null);
                        setPendingPoint(null);
                        setEditingStopId(null);
                      }}
                      className="w-full text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/10"
                            style={{ backgroundColor: colorStyle.hex }}
                          />
                          <span className="font-semibold text-sm text-slate-900 truncate">
                            {route.name}
                          </span>
                        </div>
                        <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                          {route.fare} ฿
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${colorStyle.badgeBg} ${colorStyle.badgeText}`}
                        >
                          สี{route.color}
                        </span>
                        <span>• {count} จุดจอด</span>
                      </div>
                    </button>

                    <div className="mt-2.5 flex items-center justify-end gap-1.5 border-t border-slate-100 pt-2">
                      <button
                        type="button"
                        onClick={() => openEditRoute(route)}
                        className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      >
                        แก้ไข
                      </button>
                      {confirmingDelete ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingRouteId === route.id}
                            onClick={() => void handleDeleteRoute(route)}
                            className="rounded-md bg-red-600 px-2 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            {deletingRouteId === route.id ? 'กำลังลบ...' : 'ยืนยันลบ'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRouteId(null)}
                            className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
                          >
                            ยกเลิก
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteRouteId(route.id)}
                          className="rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                        >
                          ลบ
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Main Area: Interactive Map + Add Stop Prompt */}
        <section className="xl:col-span-6 flex flex-col gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            {selectedRoute ? (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-4 w-4 rounded-full"
                    style={{ backgroundColor: selectedColorStyle.hex }}
                  />
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {selectedRoute.name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      สี{selectedRoute.color} • ค่าโดยสาร {selectedRoute.fare} บาท •{' '}
                      {routeStops.length} จุดจอด • รถในสาย {routeVehicles.length} คัน
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mb-3 text-sm text-slate-500">
                กรุณาเลือกหรือเพิ่มสายรถทางด้านซ้าย
              </div>
            )}

            <div className="h-[460px] w-full">
              <RouteEditorMapClient
                routeId={selectedRouteId}
                routeColorHex={selectedColorStyle.hex}
                stops={routeStops}
                vehicles={routeVehicles}
                selectedStopId={selectedStopId}
                pendingPoint={pendingPoint}
                onSelectStop={(stopId) => setSelectedStopId(stopId)}
                onMapClick={handleMapClick}
              />
            </div>
          </div>

          {/* Inline Add Stop Prompt when map is clicked */}
          {selectedRoute && pendingPoint && (
            <form
              onSubmit={handleAddStop}
              className="rounded-2xl border border-sky-200 bg-sky-50/80 p-4 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-sky-950">
                    เพิ่มจุดจอดใหม่ (ลำดับที่ {routeStops.length + 1})
                  </h4>
                  <p className="text-xs text-sky-700">
                    พิกัดที่เลือก: {pendingPoint.lat.toFixed(6)},{' '}
                    {pendingPoint.lng.toFixed(6)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPendingPoint(null);
                    setNewStopName('');
                  }}
                  className="rounded-lg px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-100"
                >
                  ยกเลิกหมุด
                </button>
              </div>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  ref={stopNameInputRef}
                  type="text"
                  required
                  value={newStopName}
                  onChange={(e) => setNewStopName(e.target.value)}
                  placeholder="พิมพ์ชื่อจุดจอด เช่น หน้า ม.แม่โจ้, ตลาดรวมโชค"
                  className="flex-1 rounded-xl border border-sky-300 bg-white px-3.5 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
                <button
                  type="submit"
                  disabled={addingStop}
                  className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50"
                >
                  {addingStop ? 'กำลังเพิ่ม...' : 'เพิ่มจุดจอด'}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Right Panel: Ordered Stops Editor */}
        <section className="xl:col-span-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              ลำดับจุดจอด ({routeStops.length})
            </h3>
            {busyStopAction && (
              <span className="text-xs font-medium text-teal-700">
                กำลังอัปเดต...
              </span>
            )}
          </div>

          {!selectedRoute ? (
            <p className="py-8 text-center text-xs text-slate-400">
              เลือกสายรถเพื่อดูและจัดการจุดจอด
            </p>
          ) : routeStops.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              สายนี้ยังไม่มีจุดจอด
              <p className="mt-1 text-slate-400">
                คลิกตำแหน่งบนแผนที่เพื่อเพิ่มจุดจอดแรก
              </p>
            </div>
          ) : (
            <ul className="space-y-2 overflow-y-auto max-h-[600px] pr-1">
              {routeStops.map((stop, index) => {
                const isSelected = stop.id === selectedStopId;
                const isEditing = editingStopId === stop.id;

                return (
                  <li
                    key={stop.id}
                    onClick={() => setSelectedStopId(stop.id)}
                    className={`cursor-pointer rounded-xl border p-3 transition ${
                      isSelected
                        ? 'border-teal-500 bg-teal-50/50'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: selectedColorStyle.hex }}
                      >
                        {stop.stop_order}
                      </span>

                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div
                            className="flex flex-col gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="text"
                              value={editingStopName}
                              onChange={(e) => setEditingStopName(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs focus:border-teal-600 focus:outline-none"
                              autoFocus
                            />
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                disabled={busyStopAction}
                                onClick={() => void handleSaveRenameStop(stop.id)}
                                className="rounded-md bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                              >
                                บันทึก
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingStopId(null)}
                                className="rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50"
                              >
                                ยกเลิก
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-1.5">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {stop.name}
                              </p>
                              {stop.waiting_count > 0 && (
                                <span className="shrink-0 rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-700">
                                  รอ {stop.waiting_count}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {stop.lat.toFixed(5)}, {stop.lng.toFixed(5)}
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    {!isEditing && (
                      <div
                        className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={index === 0 || busyStopAction}
                            onClick={() => void handleMoveStop(index, 'up')}
                            title="เลื่อนขึ้น"
                            className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          >
                            ↑ ขึ้น
                          </button>
                          <button
                            type="button"
                            disabled={
                              index === routeStops.length - 1 || busyStopAction
                            }
                            onClick={() => void handleMoveStop(index, 'down')}
                            title="เลื่อนลง"
                            className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          >
                            ↓ ลง
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busyStopAction}
                            onClick={() => startRenameStop(stop)}
                            className="rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                          >
                            เปลี่ยนชื่อ
                          </button>
                          <button
                            type="button"
                            disabled={busyStopAction}
                            onClick={() => void handleDeleteStop(stop)}
                            className="rounded-md px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
                          >
                            ลบ
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
