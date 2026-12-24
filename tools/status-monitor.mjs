import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../site/js/status-history-model-v1.js';

const model = globalThis.VozenStatusHistory;
const endpoints = Object.freeze({ tts: 'https://api.vozen.org/api/public/status', helper: 'https://api.vozen.org/rust/health', music: 'https://api.vozen.org/music/health', website: 'https://vozen.org/' });
// One 5xx is how a normal restart looks, so probe reports it apart from a real reading.
const serverError = 'server-error';
export async function probe(fetcher = fetch) {
  return Object.fromEntries(await Promise.all(Object.entries(endpoints).map(async ([key, url]) => {
    try {
      const response = await fetcher(url, { method: key === 'website' ? 'HEAD' : 'GET', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(8000), headers: { accept: 'application/json' } });
      if (key === 'website') return [key, response.ok ? 'operational' : response.status >= 500 ? 'unavailable' : 'unknown'];
      if (!response.ok) return [key, response.status >= 500 ? serverError : 'unknown'];
      const raw = await response.text();
      if (raw.length > 16384) return [key, 'unknown'];
      const data = JSON.parse(raw);
      if (key === 'helper') return [key, data.status === 'ok' ? 'operational' : 'unknown'];
      if (key === 'music') return [key, data.status === 'ok' ? 'operational' : data.status === 'degraded' ? 'degraded' : 'unknown'];
      const readings = [data.status, ...['bot', 'database', 'providers'].map(name => data.components?.[name])];
      return [key, readings.includes('unavailable') ? 'unavailable' : readings.includes('degraded') ? 'degraded' : readings.every(value => value === 'operational') ? 'operational' : 'unknown'];
    } catch { return [key, 'unknown']; }
  })));
}
export async function collect(directory, { fetcher = fetch, time = Date.now(), previousReadings = {} } = {}) {
  const filename = path.join(directory, 'history.json');
  let previous;
  try { previous = model.normalize(JSON.parse(await fs.readFile(filename, 'utf8'))); }
  catch (error) { if (error.code !== 'ENOENT') throw new Error('Existing history cannot be read; preserving it'); previous = model.empty(); }
  const readings = await probe(fetcher);
  const observations = Object.fromEntries(Object.entries(readings).map(([key, state]) => [key, state !== serverError ? state : previousReadings[key] === serverError ? 'unavailable' : 'unknown']));
  const history = model.record(previous, observations, time);
  await fs.mkdir(directory, { recursive: true, mode: 0o755 });
  const temporary = filename + '.pending';
  await fs.writeFile(temporary, JSON.stringify(history) + '\n', { mode: 0o644 });
  await fs.rename(temporary, filename);
  return { updatedAt: history.updatedAt, observations, readings };
}
if (process.argv[1] && await fs.realpath(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const directory = process.env.VOZEN_STATUS_DIRECTORY;
  if (!directory || !path.isAbsolute(directory)) throw new Error('Set an absolute VOZEN_STATUS_DIRECTORY');
  let previousReadings;
  do {
    const { readings, ...result } = await collect(directory, { previousReadings });
    previousReadings = readings;
    console.log(JSON.stringify(result));
    if (process.argv.includes('--once')) break;
    await new Promise(resolve => setTimeout(resolve, 60000 - Date.now() % 60000));
  } while (true);
}
