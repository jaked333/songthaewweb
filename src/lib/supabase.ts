import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type DriverStatus = 'pending' | 'approved' | 'suspended';

export type RouteRow = {
  id: number;
  name: string;
  color: string;
  fare: number;
};

export type RouteInsert = {
  id?: number;
  name: string;
  color: string;
  fare: number;
};

export type RouteUpdate = {
  id?: number;
  name?: string;
  color?: string;
  fare?: number;
};

export type StopRow = {
  id: number;
  route_id: number;
  stop_order: number;
  name: string;
  lat: number;
  lng: number;
  waiting_count: number;
};

export type StopInsert = {
  id?: number;
  route_id: number;
  stop_order: number;
  name: string;
  lat: number;
  lng: number;
  waiting_count?: number;
};

export type StopUpdate = {
  id?: number;
  route_id?: number;
  stop_order?: number;
  name?: string;
  lat?: number;
  lng?: number;
  waiting_count?: number;
};

export type VehicleRow = {
  id: number;
  route_id: number;
  label: string;
  lat: number;
  lng: number;
  updated_at: string;
};

export type VehicleInsert = {
  id?: number;
  route_id: number;
  label: string;
  lat: number;
  lng: number;
  updated_at?: string;
};

export type VehicleUpdate = {
  id?: number;
  route_id?: number;
  label?: string;
  lat?: number;
  lng?: number;
  updated_at?: string;
};

export type DriverRow = {
  id: number;
  full_name: string;
  phone: string | null;
  license_no: string;
  vehicle_id: number | null;
  assigned_route_id: number | null;
  status: DriverStatus;
  created_at: string;
  updated_at: string;
};

export type DriverInsert = {
  id?: number;
  full_name: string;
  phone?: string | null;
  license_no: string;
  vehicle_id?: number | null;
  assigned_route_id?: number | null;
  status?: DriverStatus;
  created_at?: string;
  updated_at?: string;
};

export type DriverUpdate = {
  id?: number;
  full_name?: string;
  phone?: string | null;
  license_no?: string;
  vehicle_id?: number | null;
  assigned_route_id?: number | null;
  status?: DriverStatus;
  created_at?: string;
  updated_at?: string;
};

export type Database = {
  public: {
    Tables: {
      routes: {
        Row: RouteRow;
        Insert: RouteInsert;
        Update: RouteUpdate;
        Relationships: [];
      };
      stops: {
        Row: StopRow;
        Insert: StopInsert;
        Update: StopUpdate;
        Relationships: [
          {
            foreignKeyName: 'stops_route_id_fkey';
            columns: ['route_id'];
            isOneToOne: false;
            referencedRelation: 'routes';
            referencedColumns: ['id'];
          },
        ];
      };
      vehicles: {
        Row: VehicleRow;
        Insert: VehicleInsert;
        Update: VehicleUpdate;
        Relationships: [
          {
            foreignKeyName: 'vehicles_route_id_fkey';
            columns: ['route_id'];
            isOneToOne: false;
            referencedRelation: 'routes';
            referencedColumns: ['id'];
          },
        ];
      };
      drivers: {
        Row: DriverRow;
        Insert: DriverInsert;
        Update: DriverUpdate;
        Relationships: [
          {
            foreignKeyName: 'drivers_vehicle_id_fkey';
            columns: ['vehicle_id'];
            isOneToOne: false;
            referencedRelation: 'vehicles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'drivers_assigned_route_id_fkey';
            columns: ['assigned_route_id'];
            isOneToOne: false;
            referencedRelation: 'routes';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      reorder_route_stops: {
        Args: {
          p_route_id: number;
          p_stop_ids: number[];
        };
        Returns: undefined;
      };
    };
  };
};

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

export const isSupabaseConfigured =
  supabaseUrl.length > 0 && supabasePublishableKey.length > 0;

let cachedClient: SupabaseClient<Database> | null = null;

export function getSupabaseClient(): SupabaseClient<Database> {
  if (!isSupabaseConfigured) {
    throw new Error(
      'ยังไม่ได้ตั้งค่า NEXT_PUBLIC_SUPABASE_URL หรือ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ในไฟล์ .env.local',
    );
  }
  if (!cachedClient) {
    cachedClient = createClient<Database>(supabaseUrl, supabasePublishableKey);
  }
  return cachedClient;
}

export const supabase: SupabaseClient<Database> = createClient<Database>(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabasePublishableKey || 'placeholder-key',
);

export function formatSupabaseError(
  err: unknown,
  fallback = 'เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล',
): string {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  if (typeof err === 'object' && 'message' in err) {
    const msg = String((err as { message: unknown }).message);
    const code =
      'code' in err && (err as { code?: unknown }).code
        ? ` (${String((err as { code?: unknown }).code)})`
        : '';
    return `${msg}${code}`;
  }
  return fallback;
}
