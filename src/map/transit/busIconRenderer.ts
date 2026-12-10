import type { Map as MapLibreMap } from 'maplibre-gl';

export const BUS_DIRECTION_ICON_ID = 'maastricht-bus-direction-arrow';
export const ROUTE_ARROW_ICON_ID = 'maastricht-route-chevron';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Generates an original, charming 2x HiDPI illustrated miniature city bus artwork
 * facing North (0 deg) so MapLibre rotates it cleanly along Maastricht's roads:
 * - True city bus proportions with rounded friendly silhouette
 * - Soft offset ground shadow
 * - 4 miniature tires (with subtle tread shift across wheel frames while moving)
 * - Panoramic sky-tinted front windshield with specular shine + warm headlights
 * - Side window strips, rooftop AC unit, Arriva-inspired cream/teal livery stripe,
 *   and route color accent roof
 */
export function getBusVehicleSpriteId(
  color: string,
  emphasized: boolean,
  wheelFrame: 0 | 1
): string {
  const safeColor = color.replace(/[^A-Za-z0-9]/g, '');
  return `maastricht-cartoon-bus-${safeColor}-${emphasized ? 'hi' : 'lo'}-w${wheelFrame}`;
}

export function ensureBusVehicleSprite(
  map: MapLibreMap,
  color: string,
  emphasized: boolean,
  wheelFrame: 0 | 1 = 0
): string {
  const id = getBusVehicleSpriteId(color, emphasized, wheelFrame);
  if (map.hasImage(id)) {
    return id;
  }

  const w = 72;
  const h = 104;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return id;

  const cx = w / 2;
  const bx = 18;
  const by = 14;
  const bw = 36;
  const bh = 74;

  // 1. Soft sunlit drop shadow slightly offset to bottom-right
  ctx.save();
  ctx.fillStyle = 'rgba(64, 47, 34, 0.24)';
  drawRoundedRect(ctx, bx + 4, by + 5, bw, bh, 12);
  ctx.fill();
  ctx.restore();

  // 2. Four cute miniature tires peeking out of front and rear wheel arches
  const treadShift = wheelFrame === 1 ? 1.4 : -0.6;
  const wheels: ReadonlyArray<readonly [number, number]> = [
    [bx - 3.5, by + 13],
    [bx + bw - 1.5, by + 13],
    [bx - 3.5, by + bh - 26],
    [bx + bw - 1.5, by + bh - 26],
  ];
  for (const [wx, wy] of wheels) {
    ctx.save();
    ctx.fillStyle = '#3A312A';
    drawRoundedRect(ctx, wx, wy, 5, 13, 2.2);
    ctx.fill();
    // Subtle wheel rim/tread tick that shifts while rolling
    ctx.fillStyle = '#75685C';
    ctx.fillRect(wx + 1, wy + 4.5 + treadShift, 3, 2.2);
    ctx.restore();
  }

  // 3. Crisp warm-ivory outer bumper frame
  ctx.save();
  ctx.fillStyle = '#FFFDF8';
  drawRoundedRect(ctx, bx - 2.2, by - 2.2, bw + 4.4, bh + 4.4, 12.5);
  ctx.fill();
  ctx.strokeStyle = emphasized ? '#473628' : 'rgba(92, 72, 54, 0.45)';
  ctx.lineWidth = emphasized ? 2.1 : 1.4;
  ctx.stroke();

  // 4. Main bus body in Arriva-inspired cream-and-route-color illustrated livery
  ctx.fillStyle = color;
  drawRoundedRect(ctx, bx, by, bw, bh, 10.5);
  ctx.fill();

  // Warm cream/ivory illustrated roof deck panel
  ctx.fillStyle = '#FBF6EC';
  drawRoundedRect(ctx, bx + 4, by + 18, bw - 8, bh - 30, 6);
  ctx.fill();

  // Subtle Arriva-inspired teal-cyan diagonal wave ribbon across the mid-roof
  ctx.fillStyle = 'rgba(46, 138, 153, 0.28)';
  ctx.beginPath();
  ctx.moveTo(bx + 4, by + 35);
  ctx.lineTo(bx + bw - 4, by + 29);
  ctx.lineTo(bx + bw - 4, by + 39);
  ctx.lineTo(bx + 4, by + 45);
  ctx.closePath();
  ctx.fill();

  // Side passenger window strips along left & right edges
  ctx.fillStyle = '#4B6470';
  drawRoundedRect(ctx, bx + 1.4, by + 20, 2.4, bh - 34, 1.2);
  ctx.fill();
  drawRoundedRect(ctx, bx + bw - 3.8, by + 20, 2.4, bh - 34, 1.2);
  ctx.fill();

  // 5. Panoramic curved front windshield (North = top of sprite)
  ctx.fillStyle = '#B8DFE8';
  drawRoundedRect(ctx, bx + 4, by + 4.5, bw - 8, 12.5, 5);
  ctx.fill();
  ctx.strokeStyle = '#3C5460';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Specular sunlit glass shine across windshield
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.beginPath();
  ctx.moveTo(bx + 7, by + 15);
  ctx.lineTo(bx + 15, by + 5.8);
  ctx.lineTo(bx + 20, by + 5.8);
  ctx.lineTo(bx + 12, by + 15);
  ctx.closePath();
  ctx.fill();

  // Tiny wing mirrors
  ctx.fillStyle = '#3E3229';
  drawRoundedRect(ctx, bx - 4, by + 7, 4, 2.6, 1.2);
  ctx.fill();
  drawRoundedRect(ctx, bx + bw, by + 7, 4, 2.6, 1.2);
  ctx.fill();

  // Two warm glowing headlights at front nose
  ctx.fillStyle = '#FFF5C4';
  ctx.beginPath();
  ctx.ellipse(bx + 8.5, by + 2.2, 3.2, 1.8, 0, 0, Math.PI * 2);
  ctx.ellipse(bx + bw - 8.5, by + 2.2, 3.2, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Compact rooftop climate pod near rear of roof
  ctx.fillStyle = '#E8E0D1';
  drawRoundedRect(ctx, cx - 8, by + bh - 23, 16, 10, 3.2);
  ctx.fill();
  ctx.strokeStyle = '#C9BFA9';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Rear window + tiny ruby tail lamps
  ctx.fillStyle = '#536A75';
  drawRoundedRect(ctx, bx + 7, by + bh - 8.5, bw - 14, 4.5, 2);
  ctx.fill();
  ctx.fillStyle = '#E05A47';
  ctx.beginPath();
  ctx.arc(bx + 6, by + bh - 2.2, 1.9, 0, Math.PI * 2);
  ctx.arc(bx + bw - 6, by + bh - 2.2, 1.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  map.addImage(id, ctx.getImageData(0, 0, w, h), { pixelRatio: 2 });
  return id;
}

/**
 * Generates a crisp, upright miniature route-number badge that floats cleanly
 * over the illustrated bus so route numbers stay readable at every heading & zoom.
 */
export function getBusBadgeIconId(
  color: string,
  shortName: string,
  emphasized: boolean
): string {
  const safeColor = color.replace(/[^A-Za-z0-9]/g, '');
  const safeLine = shortName.replace(/[^A-Za-z0-9]/g, '');
  return `maastricht-bus-num-${safeColor}-${safeLine}-${emphasized ? 'hi' : 'lo'}`;
}

export function ensureBusBadgeIcon(
  map: MapLibreMap,
  color: string,
  shortName: string,
  emphasized: boolean
): string {
  const id = getBusBadgeIconId(color, shortName, emphasized);
  if (map.hasImage(id)) {
    return id;
  }

  const label = shortName.slice(0, 4);
  const w = label.length >= 3 ? 62 : label.length === 2 ? 50 : 42;
  const h = 34;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return id;

  // Crisp warm-ivory framed route number pill
  ctx.save();
  ctx.fillStyle = '#FFFDF8';
  drawRoundedRect(ctx, 2, 2, w - 4, h - 4, 11);
  ctx.fill();
  ctx.strokeStyle = emphasized ? '#3E2F23' : 'rgba(85, 66, 50, 0.55)';
  ctx.lineWidth = emphasized ? 2.2 : 1.5;
  ctx.stroke();

  ctx.fillStyle = color;
  drawRoundedRect(ctx, 4.5, 4.5, w - 9, h - 9, 8.5);
  ctx.fill();

  ctx.fillStyle = '#FFFDF9';
  ctx.font = `700 ${label.length >= 3 ? 16 : 18}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, h / 2 + 0.8);
  ctx.restore();

  map.addImage(id, ctx.getImageData(0, 0, w, h), { pixelRatio: 2 });
  return id;
}

/**
 * Registers crisp directional chevrons for street-following GTFS route lines.
 */
export function ensureDirectionArrowIcon(map: MapLibreMap): void {
  if (!map.hasImage(BUS_DIRECTION_ICON_ID)) {
    const size = 96;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const cx = size / 2;
      ctx.beginPath();
      ctx.moveTo(cx, 5);
      ctx.lineTo(cx + 10, 19);
      ctx.lineTo(cx, 15.5);
      ctx.lineTo(cx - 10, 19);
      ctx.closePath();

      ctx.fillStyle = '#3B2F25';
      ctx.strokeStyle = '#FFFDF8';
      ctx.lineWidth = 2.8;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.fill();

      map.addImage(BUS_DIRECTION_ICON_ID, ctx.getImageData(0, 0, size, size), {
        pixelRatio: 2,
      });
    }
  }

  if (!map.hasImage(ROUTE_ARROW_ICON_ID)) {
    const size = 28;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.strokeStyle = '#FFFDF8';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(9, 6);
      ctx.lineTo(19, 14);
      ctx.lineTo(9, 22);
      ctx.stroke();

      map.addImage(ROUTE_ARROW_ICON_ID, ctx.getImageData(0, 0, size, size), {
        pixelRatio: 2,
      });
    }
  }
}
