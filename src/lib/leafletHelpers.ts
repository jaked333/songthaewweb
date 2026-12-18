import L from 'leaflet';

export const CHIANG_MAI_CENTER: [number, number] = [18.7883, 98.9853];

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function addOsmTileLayer(map: L.Map): L.TileLayer {
  // หมายเหตุ: OpenStreetMap public tile server เหมาะสำหรับทดสอบและพัฒนาเท่านั้น
  // สำหรับระบบใช้งานจริง (Production) ควรใช้ Tile provider หรือโฮสต์ Tile server เอง
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19,
  }).addTo(map);
}

export function createNumberedStopIcon(options: {
  stopOrder: number;
  colorHex: string;
  waitingCount: number;
  isSelected?: boolean;
  compact?: boolean;
}): L.DivIcon {
  const { stopOrder, colorHex, waitingCount, isSelected = false, compact = false } = options;
  const size = compact ? 24 : isSelected ? 36 : 30;
  const borderWidth = isSelected ? 3 : 2;
  const borderColor = isSelected ? '#0f172a' : '#ffffff';
  const fontSize = compact ? 11 : 12;

  const badgeHtml =
    waitingCount > 0
      ? `<span style="
          position:absolute;
          top:-6px;
          right:-7px;
          min-width:18px;
          height:18px;
          padding:0 4px;
          border-radius:9999px;
          background:#ea580c;
          color:#ffffff;
          border:2px solid #ffffff;
          font-size:10px;
          font-weight:700;
          line-height:14px;
          text-align:center;
          box-shadow:0 1px 3px rgba(0,0,0,0.35);
        ">${waitingCount}</span>`
      : '';

  return L.divIcon({
    className: 'songthaew-div-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2) - 4],
    html: `<div style="position:relative;width:${size}px;height:${size}px;">
      <div style="
        width:${size}px;
        height:${size}px;
        border-radius:9999px;
        background:${colorHex};
        color:#ffffff;
        border:${borderWidth}px solid ${borderColor};
        display:flex;
        align-items:center;
        justify-content:center;
        font-weight:700;
        font-size:${fontSize}px;
        box-shadow:0 2px 6px rgba(15,23,42,0.35);
      ">${stopOrder}</div>
      ${badgeHtml}
    </div>`,
  });
}

export function createVehicleIcon(options: {
  label: string;
  colorHex: string;
}): L.DivIcon {
  const safeLabel = escapeHtml(options.label);
  return L.divIcon({
    className: 'songthaew-div-icon',
    iconSize: [128, 52],
    iconAnchor: [64, 34],
    popupAnchor: [0, -32],
    html: `<div style="display:flex;flex-direction:column;align-items:center;width:128px;pointer-events:auto;">
      <div style="
        max-width:124px;
        overflow:hidden;
        text-overflow:ellipsis;
        white-space:nowrap;
        background:#0f172a;
        color:#ffffff;
        padding:2px 7px;
        border-radius:9999px;
        font-size:11px;
        font-weight:700;
        box-shadow:0 2px 6px rgba(0,0,0,0.3);
      ">${safeLabel}</div>
      <div style="
        margin-top:3px;
        width:28px;
        height:28px;
        border-radius:9999px;
        background:#ffffff;
        border:3px solid ${options.colorHex};
        display:flex;
        align-items:center;
        justify-content:center;
        font-size:14px;
        box-shadow:0 2px 8px rgba(15,23,42,0.4);
      ">🚐</div>
    </div>`,
  });
}

export function createPendingPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'songthaew-div-icon',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div style="
      width:32px;
      height:32px;
      border-radius:9999px;
      background:#0ea5e9;
      border:3px solid #ffffff;
      color:#ffffff;
      font-weight:800;
      font-size:18px;
      display:flex;
      align-items:center;
      justify-content:center;
      box-shadow:0 3px 10px rgba(14,165,233,0.55);
    ">+</div>`,
  });
}
