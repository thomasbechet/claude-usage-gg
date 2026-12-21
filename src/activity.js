import fs from 'node:fs';
import path from 'node:path';
import { claudeDir } from './usage.js';

const ACTIVE_WINDOW_MS = 5 * 60 * 1000;

// Claude Code appends to a .jsonl transcript under projects/ while it works.
// Only modification times are looked at, never the contents.
export function isClaudeActive(now = Date.now()) {
  const root = path.join(claudeDir(), 'projects');
  let files;
  try {
    files = fs.readdirSync(root, { recursive: true });
  } catch {
    return false;
  }
  return files.some((f) => {
    if (!f.endsWith('.jsonl')) return false;
    try {
      return now - fs.statSync(path.join(root, f)).mtimeMs < ACTIVE_WINDOW_MS;
    } catch {
      return false; // deleted since the listing
    }
  });
}
