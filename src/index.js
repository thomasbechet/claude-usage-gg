#!/usr/bin/env node
import { fetchUsage, UsageError } from './usage.js';
import { renderUsage, renderMessage } from './render.js';
import { GameSense } from './gamesense.js';
import { Schedule } from './schedule.js';
import { isClaudeActive } from './activity.js';
import { loadState, saveState } from './state.js';

const ACTIVE_MS = Number(process.env.CLAUDE_USAGE_POLL_SECONDS || 60) * 1000; // while Claude Code is in use
const FRAME_MS = 5000; // redraw (keeps pace marker / countdown live and doubles as heartbeat)

const log = (...a) => console.log(new Date().toISOString(), ...a);

let usage = null;
let alert = null;

function currentFrame() {
  if (usage) return renderUsage(usage, { alert });
  return renderMessage('CLAUDE USAGE', alert ?? 'LOADING...');
}

// Returns the error, or null on success.
async function refresh() {
  try {
    usage = await fetchUsage();
    alert = null;
    log(`weekly ${usage.weekly.precise}% (resets ${usage.weekly.resetsAt?.toISOString()}), session ${usage.session?.precise ?? '-'}%`);
    return null;
  } catch (e) {
    alert = e instanceof UsageError ? e.short : 'ERROR';
    log('usage fetch failed:', e.message);
    return e;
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

  const saved = loadState();
  usage = saved.usage;
  const schedule = new Schedule(ACTIVE_MS, saved.schedule);
  if (Date.now() < schedule.blockedUntil) {
    alert = 'WAITING';
    log(`not fetching before ${new Date(schedule.blockedUntil).toISOString()} (earlier failure)`);
  }

  let wasActive = null;
  const poll = async () => {
    const active = isClaudeActive();
    if (active !== wasActive) log(`Claude Code ${active ? 'active' : 'idle'}`);
    wasActive = active;
    if (!schedule.isDue(active, Date.now())) return;

    const error = await refresh();
    if (error) {
      schedule.failed(Date.now(), error);
      log(`next try after ${new Date(schedule.blockedUntil).toISOString()}`);
    } else {
      schedule.succeeded(Date.now());
    }
    try {
      saveState({ usage, schedule });
    } catch (e) {
      log('could not save state:', e.message);
    }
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

  log(`polling every ${ACTIVE_MS / 1000}s while Claude Code is active`);
  const tick = async () => {
    await poll();
    await draw();
    setTimeout(tick, FRAME_MS);
  };
  await tick();
}

if (process.argv.includes('--preview')) {
  preview();
} else {
  run();
}
