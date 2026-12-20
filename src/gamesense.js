import fs from 'node:fs';
import path from 'node:path';

function corePropsPath() {
  if (process.platform === 'darwin') {
    return '/Library/Application Support/SteelSeries Engine 3/coreProps.json';
  }
  const programData = process.env.PROGRAMDATA || 'C:\\ProgramData';
  return path.join(programData, 'SteelSeries', 'SteelSeries Engine 3', 'coreProps.json');
}

// The GameSense port changes whenever SteelSeries GG restarts, so it is re-read after failures.
function readAddress() {
  try {
    const props = JSON.parse(fs.readFileSync(corePropsPath(), 'utf8'));
    return props.address;
  } catch {
    throw new Error(`SteelSeries GG not found (${corePropsPath()}). Is GG running?`);
  }
}

export class GameSense {
  constructor({ game, displayName, developer, event = 'USAGE', width = 128, height = 40 }) {
    this.game = game;
    this.displayName = displayName;
    this.developer = developer;
    this.event = event;
    this.imageKey = `image-data-${width}x${height}`;
    this.deviceType = `screened-${width}x${height}`;
    this.blank = new Array(Math.ceil(width / 8) * height).fill(0);
    this.address = null;
    this.registered = false;
    this.counter = 0;
  }

  async post(endpoint, body) {
    if (!this.address) this.address = readAddress();
    let res;
    try {
      res = await fetch(`http://${this.address}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      });
    } catch (e) {
      this.address = null;
      this.registered = false;
      throw new Error(`GameSense unreachable: ${e.cause?.code ?? e.message}`);
    }
    if (!res.ok) {
      this.registered = false;
      throw new Error(`GameSense ${endpoint} -> HTTP ${res.status}: ${await res.text()}`);
    }
    return res;
  }

  async register() {
    await this.post('game_metadata', {
      game: this.game,
      game_display_name: this.displayName,
      developer: this.developer,
      deinitialize_timer_length_ms: 60000,
    });
    await this.post('bind_game_event', {
      game: this.game,
      event: this.event,
      value_optional: true,
      handlers: [
        {
          'device-type': this.deviceType,
          mode: 'screen',
          zone: 'one',
          // Static binding uses plain 'image-data'; the sized key is only for dynamic frames in game_event.
          datas: [{ 'has-text': false, 'image-data': this.blank }],
        },
      ],
    });
    this.registered = true;
  }

  async sendFrame(bytes) {
    if (!this.registered) await this.register();
    // Changing value each time makes sure GG never dedupes the frame.
    this.counter = (this.counter + 1) % 100;
    await this.post('game_event', {
      game: this.game,
      event: this.event,
      data: { value: this.counter, frame: { [this.imageKey]: bytes } },
    });
  }

  async stop() {
    try {
      await this.post('stop_game', { game: this.game });
    } catch {
      /* GG may already be gone */
    }
  }
}
