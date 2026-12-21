import { Canvas } from './canvas.js';
import { textWidth } from './font.js';
import { expectedFraction } from './usage.js';

export const WIDTH = 128;
export const HEIGHT = 40;
const MIN_GAP = 6; // blank pixels between left and right text on a row

function formatDuration(ms) {
  if (ms <= 0) return 'NOW';
  const totalMin = Math.floor(ms / 60000);
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return `${d}D ${h}H`;
  if (h > 0) return `${h}H ${m}M`;
  return `${m}M`;
}

function rightText(c, str, y) {
  c.text(str, WIDTH - textWidth(str), y);
}

/*
 * Layout (128x40):
 *   y 0-13  big weekly %          | PACE xx%  / RESET 2D 3H
 *   y15-17  pace marker triangle
 *   y18-29  progress bar (fill = used, vertical line = expected pace)
 *   y33-39  SESSION x%            | xx% UNDER / OVER
 */
export function renderUsage(usage, { now = new Date(), alert = null } = {}) {
  const c = new Canvas(WIDTH, HEIGHT);
  const { weekly, session } = usage;
  const expected = expectedFraction(weekly.resetsAt, now);
  const used = Math.min(1, Math.max(0, weekly.precise / 100));

  // Big weekly percentage.
  c.text(`${weekly.percent}%`, 0, 0, 2);

  // Right column: pace + reset countdown.
  if (expected !== null) rightText(c, `PACE ${Math.round(expected * 100)}%`, 0);
  if (weekly.resetsAt) rightText(c, `RESET ${formatDuration(weekly.resetsAt - now)}`, 8);

  // Bar.
  const barX = 0, barY = 18, barW = WIDTH, barH = 12;
  const inner = barW - 4;
  c.rect(barX, barY, barW, barH);
  const fillW = Math.round(inner * used);
  c.fillRect(barX + 2, barY + 2, fillW, barH - 4);

  // Expected-position marker: triangle above, tick below, inverted line through the bar.
  if (expected !== null) {
    const mx = barX + 2 + Math.min(inner - 1, Math.round(inner * expected));
    for (let i = 0; i < 3; i++) for (let dx = -(2 - i); dx <= 2 - i; dx++) c.set(mx + dx, 15 + i);
    for (let y = barY + 1; y < barY + barH - 1; y++) c.invert(mx, y);
    c.set(mx, barY + barH);
    c.set(mx, barY + barH + 1);
  }

  // Bottom row.
  let status = '';
  if (alert) {
    status = `! ${alert}`;
  } else if (expected !== null) {
    const delta = Math.round(weekly.precise - expected * 100);
    status = delta === 0 ? 'ON PACE' : `${Math.abs(delta)}% ${delta > 0 ? 'OVER' : 'UNDER'}`;
  }
  // Shorten the session label when a long status (e.g. an alert) needs the room.
  const room = WIDTH - (status ? textWidth(status) + MIN_GAP : 0);
  const labels = ['SESSION', 'SES', 'S'].map((l) => `${l} ${session ? `${session.percent}%` : '-'}`);
  c.text(labels.find((l) => textWidth(l) <= room) ?? labels.at(-1), 0, 33);
  if (status) rightText(c, status, 33);

  return c;
}

export function renderMessage(title, message) {
  const c = new Canvas(WIDTH, HEIGHT);
  const center = (s, y) => c.text(s, Math.max(0, Math.floor((WIDTH - textWidth(s)) / 2)), y);
  center(title, 6);
  c.fillRect(8, 17, WIDTH - 16, 1);
  center(message, 24);
  return c;
}
