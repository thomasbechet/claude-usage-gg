import { glyph, ADVANCE, GLYPH_W, GLYPH_H } from './font.js';

// 1-bit canvas matching the SteelSeries OLED bitmap format.
export class Canvas {
  constructor(width = 128, height = 40) {
    this.width = width;
    this.height = height;
    this.px = new Uint8Array(width * height);
  }

  set(x, y, on = true) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.px[y * this.width + x] = on ? 1 : 0;
  }

  get(x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    return this.px[y * this.width + x];
  }

  invert(x, y) {
    this.set(x, y, !this.get(x, y));
  }

  fillRect(x, y, w, h, on = true) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, on);
  }

  rect(x, y, w, h) {
    for (let i = x; i < x + w; i++) { this.set(i, y); this.set(i, y + h - 1); }
    for (let j = y; j < y + h; j++) { this.set(x, j); this.set(x + w - 1, j); }
  }

  text(str, x, y, scale = 1) {
    let cx = x;
    for (const ch of str) {
      const rows = glyph(ch);
      for (let r = 0; r < GLYPH_H; r++) {
        for (let c = 0; c < GLYPH_W; c++) {
          if (rows[r][c] === '#') this.fillRect(cx + c * scale, y + r * scale, scale, scale);
        }
      }
      cx += ADVANCE * scale;
    }
  }

  // Row-major, 8 pixels per byte, most significant bit = leftmost pixel.
  toBytes() {
    const bytesPerRow = Math.ceil(this.width / 8);
    const out = new Array(bytesPerRow * this.height).fill(0);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.px[y * this.width + x]) out[y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
    return out;
  }

  toAscii() {
    const border = '+' + '-'.repeat(this.width) + '+';
    const lines = [border];
    for (let y = 0; y < this.height; y++) {
      let line = '|';
      for (let x = 0; x < this.width; x++) line += this.px[y * this.width + x] ? '#' : ' ';
      lines.push(line + '|');
    }
    lines.push(border);
    return lines.join('\n');
  }
}
