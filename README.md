# claude-usage-gg

Shows your Claude **weekly usage** on the OLED screen of a SteelSeries keyboard
(128x40, e.g. Apex Pro / Apex 7) through SteelSeries GG's GameSense API.

```
49%                 PACE 82%
                 RESET 22H 28M
                         v
[##############          |        ]
                         '
SESSION 2%           33% UNDER
```

- **Big number** - current weekly usage (same value as claude.ai > Settings > Usage).
- **Bar** - filled portion = weekly usage.
- **Marker** (triangle + line) - expected position if usage were spread linearly
  over the 7-day window (`elapsed / 7 days`).
- **PACE** - that expected percentage. **RESET** - time until the weekly window resets.
- **SESSION** - current 5-hour session usage. Bottom right - how far over / under pace you are.

## Requirements

- Node.js 18.17+ (no npm dependencies)
- SteelSeries GG running
- Logged in with [Claude Code](https://claude.com/claude-code): the app reads the OAuth
  token from `~/.claude/.credentials.json` (or `$CLAUDE_CONFIG_DIR`). It never refreshes or
  writes the token; if it expires, just open Claude Code once and the screen recovers.

## Usage

```sh
npm start              # run (Ctrl+C to stop)
npm run preview        # fetch once and print the frame as ASCII art
```

Environment variables:

| Variable | Default | Meaning |
|---|---|---|
| `CLAUDE_USAGE_POLL_SECONDS` | `60` | How often usage is fetched while Claude Code is in use |

The usage endpoint is rate limited, so requests are spent when the numbers can be moving:

- **Claude Code used in the last 5 min** (a transcript under `~/.claude/projects` was modified;
  contents are not read): every 60 s.
- **Idle**: every 5 min, with a fetch as soon as activity resumes.
- **After `RATE LIMITED`**: waits for the server's `Retry-After` if given, otherwise 3 min doubling up
  to 30 min. Then at most every 3 min for an hour.

The last known numbers and these timings are kept in `claude-usage-gg.state.json` in the project folder,
so restarting keeps the screen filled and does not send early requests.

The frame is redrawn every 5 s so the pace marker and countdown stay live between fetches.

### Start with Windows

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-startup.ps1             # install + start
powershell -ExecutionPolicy Bypass -File scripts\install-startup.ps1 -Uninstall  # remove
```

Logs go to `claude-usage-gg.log` in the project folder.

## How it works

1. `GET https://api.anthropic.com/api/oauth/usage` (the endpoint behind Claude Code's `/usage`)
   returns `seven_day.utilization` and `seven_day.resets_at`.
2. Expected pace = `(now - (resets_at - 7d)) / 7d`.
3. A 128x40 1-bit bitmap is drawn with a built-in 5x7 pixel font and sent to GameSense
   (`game_event` with `frame.image-data-128x40`). The GameSense address is read from
   `%PROGRAMDATA%\SteelSeries\SteelSeries Engine 3\coreProps.json` and re-read if GG restarts.

The usage endpoint is undocumented and may change.

In SteelSeries GG, the app appears as **Claude Usage** under Engine > Apps.
