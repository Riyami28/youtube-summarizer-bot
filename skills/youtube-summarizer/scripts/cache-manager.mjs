import { readFileSync, writeFileSync, readdirSync, unlinkSync, statSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const PROJECT_ROOT = resolve(__dirname, '..', '..', '..');
const CACHE_DIR = join(PROJECT_ROOT, 'cache');

const DEFAULT_TTL_HOURS = 24;

// Ensure cache directory exists
if (!existsSync(CACHE_DIR)) {
  mkdirSync(CACHE_DIR, { recursive: true });
}

/**
 * Read a cached transcript by video ID.
 * Returns the parsed JSON or null if not cached / expired.
 */
export function readCache(videoId, maxAgeHours = DEFAULT_TTL_HOURS) {
  const filePath = join(CACHE_DIR, `${videoId}.json`);
  try {
    const stat = statSync(filePath);
    const ageMs = Date.now() - stat.mtimeMs;
    if (ageMs > maxAgeHours * 60 * 60 * 1000) {
      return null; // expired
    }
    const raw = readFileSync(filePath, 'utf-8');
    const data = JSON.parse(raw);
    return data;
  } catch {
    return null;
  }
}

/**
 * Write transcript data to cache.
 */
export function writeCache(videoId, data) {
  const filePath = join(CACHE_DIR, `${videoId}.json`);
  const payload = {
    ...data,
    metadata: {
      ...data.metadata,
      cachedAt: new Date().toISOString(),
    },
  };
  writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8');
}

/**
 * Remove all cached transcripts.
 */
export function clearAll() {
  const files = readdirSync(CACHE_DIR).filter(f => f.endsWith('.json'));
  let removed = 0;
  for (const file of files) {
    try {
      unlinkSync(join(CACHE_DIR, file));
      removed++;
    } catch { /* ignore */ }
  }
  return removed;
}

/**
 * Remove entries older than the given hours.
 */
export function evict(maxAgeHours) {
  const files = readdirSync(CACHE_DIR).filter(f => f.endsWith('.json'));
  let removed = 0;
  const cutoff = Date.now() - maxAgeHours * 60 * 60 * 1000;
  for (const file of files) {
    try {
      const filePath = join(CACHE_DIR, file);
      const stat = statSync(filePath);
      if (stat.mtimeMs < cutoff) {
        unlinkSync(filePath);
        removed++;
      }
    } catch { /* ignore */ }
  }
  return removed;
}

/**
 * Get cache statistics.
 */
export function getCacheStats() {
  const files = readdirSync(CACHE_DIR).filter(f => f.endsWith('.json'));
  let totalSize = 0;
  let oldest = Infinity;
  let newest = 0;

  for (const file of files) {
    try {
      const stat = statSync(join(CACHE_DIR, file));
      totalSize += stat.size;
      if (stat.mtimeMs < oldest) oldest = stat.mtimeMs;
      if (stat.mtimeMs > newest) newest = stat.mtimeMs;
    } catch { /* ignore */ }
  }

  return {
    totalFiles: files.length,
    totalSizeMB: (totalSize / (1024 * 1024)).toFixed(2),
    oldestEntry: files.length > 0 ? new Date(oldest).toISOString() : null,
    newestEntry: files.length > 0 ? new Date(newest).toISOString() : null,
  };
}

// CLI mode
const args = process.argv.slice(2);
if (args.includes('--clear')) {
  const removed = clearAll();
  console.log(JSON.stringify({ action: 'clear', removed }));
} else if (args.includes('--stats')) {
  console.log(JSON.stringify(getCacheStats(), null, 2));
} else if (args.includes('--evict')) {
  const idx = args.indexOf('--evict');
  const hours = parseInt(args[idx + 1], 10) || DEFAULT_TTL_HOURS;
  const removed = evict(hours);
  console.log(JSON.stringify({ action: 'evict', maxAgeHours: hours, removed }));
}
