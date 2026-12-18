export type RouteColorPreset = {
  value: string;
  label: string;
  hex: string;
  badgeBg: string;
  badgeText: string;
  border: string;
};

export const ROUTE_COLOR_PRESETS: RouteColorPreset[] = [
  {
    value: 'แดง',
    label: 'แดง',
    hex: '#dc2626',
    badgeBg: 'bg-red-100',
    badgeText: 'text-red-800',
    border: 'border-red-300',
  },
  {
    value: 'เหลือง',
    label: 'เหลือง',
    hex: '#d97706',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-900',
    border: 'border-amber-300',
  },
  {
    value: 'เขียว',
    label: 'เขียว',
    hex: '#16a34a',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
    border: 'border-emerald-300',
  },
  {
    value: 'ขาว',
    label: 'ขาว',
    hex: '#64748b',
    badgeBg: 'bg-slate-100',
    badgeText: 'text-slate-800',
    border: 'border-slate-300',
  },
  {
    value: 'น้ำเงิน',
    label: 'น้ำเงิน / ฟ้า',
    hex: '#2563eb',
    badgeBg: 'bg-blue-100',
    badgeText: 'text-blue-800',
    border: 'border-blue-300',
  },
  {
    value: 'ส้ม',
    label: 'ส้ม',
    hex: '#ea580c',
    badgeBg: 'bg-orange-100',
    badgeText: 'text-orange-800',
    border: 'border-orange-300',
  },
  {
    value: 'ม่วง',
    label: 'ม่วง',
    hex: '#9333ea',
    badgeBg: 'bg-purple-100',
    badgeText: 'text-purple-800',
    border: 'border-purple-300',
  },
];

const DEFAULT_COLOR_STYLE = {
  hex: '#0f766e',
  badgeBg: 'bg-teal-100',
  badgeText: 'text-teal-800',
  border: 'border-teal-300',
};

/**
 * แปลงค่าสีของสายรถ (ภาษาไทย, อังกฤษ หรือ hex) ให้เป็นสีที่อ่านชัดบนแผนที่ OpenStreetMap
 */
export function resolveRouteColor(rawColor: string | null | undefined): {
  hex: string;
  badgeBg: string;
  badgeText: string;
  border: string;
} {
  if (!rawColor) return DEFAULT_COLOR_STYLE;
  const text = rawColor.trim();
  const normalized = text.toLowerCase();

  const hexCandidate = text.startsWith('#') ? text.slice(1) : text;
  if (/^[0-9a-fA-F]{6}$/.test(hexCandidate)) {
    return {
      hex: `#${hexCandidate}`,
      badgeBg: 'bg-slate-100',
      badgeText: 'text-slate-800',
      border: 'border-slate-300',
    };
  }

  switch (normalized) {
    case 'red':
    case 'แดง':
      return ROUTE_COLOR_PRESETS[0];
    case 'yellow':
    case 'เหลือง':
      return ROUTE_COLOR_PRESETS[1];
    case 'green':
    case 'เขียว':
      return ROUTE_COLOR_PRESETS[2];
    case 'white':
    case 'ขาว':
      return ROUTE_COLOR_PRESETS[3];
    case 'blue':
    case 'น้ำเงิน':
    case 'ฟ้า':
      return ROUTE_COLOR_PRESETS[4];
    case 'orange':
    case 'ส้ม':
      return ROUTE_COLOR_PRESETS[5];
    case 'purple':
    case 'ม่วง':
      return ROUTE_COLOR_PRESETS[6];
    default:
      return DEFAULT_COLOR_STYLE;
  }
}
