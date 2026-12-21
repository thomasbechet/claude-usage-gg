import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const USAGE_URL = 'https://api.anthropic.com/api/oauth/usage';
export const WEEK_MS = 7 * 24 * 3600 * 1000;

export class UsageError extends Error {
  constructor(short, detail, { rateLimited = false, retryAfterMs = null } = {}) {
    super(detail ?? short);
    this.short = short; // short uppercase text that fits on the OLED
    this.rateLimited = rateLimited;
    this.retryAfterMs = retryAfterMs;
  }
}

export function claudeDir() {
  return process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
}

function credentialsPath() {
  return path.join(claudeDir(), '.credentials.json');
}

// Retry-After is either a number of seconds or an HTTP date.
function parseRetryAfter(value) {
  if (!value) return null;
  const ms = /^\d+$/.test(value.trim()) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  return ms > 0 ? ms : null;
}

// Claude Code keeps the OAuth token fresh in this file; we only read it.
function readAccessToken() {
  let raw;
  try {
    raw = fs.readFileSync(credentialsPath(), 'utf8');
  } catch {
    throw new UsageError('NO LOGIN', `Credentials not found at ${credentialsPath()}. Log in with Claude Code first.`);
  }
  const token = JSON.parse(raw)?.claudeAiOauth?.accessToken;
  if (!token) throw new UsageError('NO LOGIN', 'No claudeAiOauth.accessToken in credentials file.');
  return token;
}

function parseWindow(w) {
  if (!w) return null;
  const precise = w.utilization_precise ?? w.utilization;
  return {
    percent: w.utilization ?? Math.round(precise),
    precise,
    resetsAt: w.resets_at ? new Date(w.resets_at) : null,
  };
}

export async function fetchUsage() {
  const token = readAccessToken();
  let res;
  try {
    res = await fetch(USAGE_URL, {
      headers: {
        Authorization: `Bearer ${token}`,
        'anthropic-beta': 'oauth-2025-04-20',
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch (e) {
    throw new UsageError('OFFLINE', `Network error: ${e.message}`);
  }
  if (res.status === 401 || res.status === 403) {
    throw new UsageError('AUTH EXPIRED', `HTTP ${res.status}: open Claude Code to refresh your login.`);
  }
  if (res.status === 429) {
    const header = res.headers.get('retry-after');
    throw new UsageError('RATE LIMITED', `HTTP 429 from usage endpoint (Retry-After: ${header ?? 'none'}).`, {
      rateLimited: true,
      retryAfterMs: parseRetryAfter(header),
    });
  }
  if (!res.ok) throw new UsageError(`HTTP ${res.status}`, `HTTP ${res.status}: ${await res.text()}`);

  const data = await res.json();
  const weekly = parseWindow(data.seven_day);
  if (!weekly) throw new UsageError('NO DATA', 'Response has no seven_day window.');
  return { weekly, session: parseWindow(data.five_hour), fetchedAt: new Date() };
}

// Fraction (0..1) of the weekly window elapsed: where usage "should" be if spread evenly.
export function expectedFraction(resetsAt, now = new Date()) {
  if (!resetsAt) return null;
  const start = resetsAt.getTime() - WEEK_MS;
  return Math.min(1, Math.max(0, (now.getTime() - start) / WEEK_MS));
}
