import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Last known numbers and request timing, so a restart neither blanks the screen
// nor sends a request earlier than allowed.
const FILE = fileURLToPath(new URL('../claude-usage-gg.state.json', import.meta.url));

function reviveWindow(w, now) {
  if (!w) return null;
  const resetsAt = w.resetsAt ? new Date(w.resetsAt) : null;
  return resetsAt && resetsAt <= now ? null : { ...w, resetsAt }; // outdated once the window has reset
}

export function loadState(now = new Date()) {
  try {
    const { usage, schedule } = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    const weekly = reviveWindow(usage?.weekly, now);
    return {
      usage: weekly && { weekly, session: reviveWindow(usage.session, now) },
      // A last fetch in the future means the clock changed: start over.
      schedule: schedule?.lastFetch <= now.getTime() ? schedule : {},
    };
  } catch {
    return { usage: null, schedule: {} };
  }
}

export function saveState(state) {
  fs.writeFileSync(FILE, JSON.stringify(state, null, 2));
}
