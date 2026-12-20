#!/usr/bin/env node
import { fetchUsage, UsageError } from './usage.js';
import { renderUsage, renderMessage } from './render.js';
import { GameSense } from './gamesense.js';

const POLL_MS = Number(process.env.CLAUDE_USAGE_POLL_SECONDS || 180) * 1000;
const FRAME_MS = 5000; // redraw (keeps pace marker / countdown live and doubles as heartbeat)
const MAX_BACKOFF_MS = 30 * 60 * 1000;

const log = (...a) => console.log(new Date().toISOString(), ...a);

let usage = null;
let alert = null;

function currentFrame() {
  if (usage) return renderUsage(usage, { alert });
  return renderMessage('CLAUDE USAGE', alert ?? 'LOADING...');
}

async function refresh() {
  try {
    usage = await fetchUsage();
    alert = null;
    log(`weekly ${usage.weekly.precise}% (resets ${usage.weekly.resetsAt?.toISOString()}), session ${usage.session?.precise ?? '-'}%`);
    return true;
  } catch (e) {
    alert = e instanceof UsageError ? e.short : 'ERROR';
    log('usage fetch failed:', e.message);
    return false;
  }
}

async function preview() {
  await refresh();
  console.log(currentFrame().toAscii());
}

async function run() {
  const gs = new GameSense({
    game: 'CLAUDE_USAGE',
    displayName: 'Claude Usage',
    developer: 'claude-usage-gg',
  });

  let delay = POLL_MS;
  const poll = async () => {
    const ok = await refresh();
    delay = ok ? POLL_MS : Math.min(delay * 2, MAX_BACKOFF_MS);
    setTimeout(poll, delay);
  };

  let gsError = null;
  const draw = async () => {
    try {
      await gs.sendFrame(currentFrame().toBytes());
      if (gsError) log('GameSense reconnected');
      gsError = null;
    } catch (e) {
      if (gsError !== e.message) log(e.message);
      gsError = e.message;
    }
  };

  const shutdown = async () => {
    await gs.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  log(`polling every ${POLL_MS / 1000}s`);
  await poll();
  await draw();
  setInterval(draw, FRAME_MS);
}

if (process.argv.includes('--preview')) {
  preview();
} else {
  run();
}
