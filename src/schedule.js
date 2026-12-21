// Decides when the usage endpoint may be called again. All times are epoch milliseconds.
const MIN = 60 * 1000;
const IDLE_MS = 5 * MIN; // Claude Code not in use
const SLOW_MS = 3 * MIN; // active, but rate limited recently
const SLOW_PERIOD_MS = 60 * MIN; // how long to stay slow after a rate limit
const MAX_BACKOFF_MS = 30 * MIN;

export class Schedule {
  constructor(activeMs, saved = {}) {
    this.activeMs = activeMs;
    this.lastFetch = saved.lastFetch ?? 0;
    this.blockedUntil = saved.blockedUntil ?? 0;
    this.slowUntil = saved.slowUntil ?? 0;
    this.failures = saved.failures ?? 0;
  }

  interval(active, now) {
    if (!active) return Math.max(IDLE_MS, this.activeMs);
    return now < this.slowUntil ? Math.max(SLOW_MS, this.activeMs) : this.activeMs;
  }

  isDue(active, now) {
    return now >= Math.max(this.lastFetch + this.interval(active, now), this.blockedUntil);
  }

  succeeded(now) {
    this.lastFetch = now;
    this.blockedUntil = 0;
    this.failures = 0;
  }

  // retryAfterMs is the wait asked for by the server, if it gave one.
  failed(now, { rateLimited = false, retryAfterMs = null } = {}) {
    this.lastFetch = now;
    const base = rateLimited ? Math.max(SLOW_MS, this.activeMs) : this.activeMs;
    const backoff = Math.min(base * 2 ** this.failures, MAX_BACKOFF_MS);
    this.failures++;
    this.blockedUntil = now + (retryAfterMs || backoff);
    if (rateLimited) this.slowUntil = this.blockedUntil + SLOW_PERIOD_MS;
  }

  toJSON() {
    const { lastFetch, blockedUntil, slowUntil, failures } = this;
    return { lastFetch, blockedUntil, slowUntil, failures };
  }
}
