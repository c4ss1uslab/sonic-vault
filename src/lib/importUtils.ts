import { MusicItem } from '../types';

const TRACKING_QUERY_PARAMS = new Set([
  'si',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'ref',
  'ref_src',
  'ref_url',
  'nd',
  'context',
  'dl_branch',
  'feature',
  'app',
  'share_id',
  'igsh',
  'igshid',
  'pp',
  's',
  'usp',
]);

/**
 * Extracts a millisecond epoch timestamp from a Firestore Timestamp, number, or date string.
 * Returns null if the value is missing or invalid.
 */
export function parseFlexibleTimestamp(value: any): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  }
  if (typeof value === 'object') {
    if (typeof value.toDate === 'function') {
      try {
        const ms = value.toDate().getTime();
        return Number.isFinite(ms) && ms > 0 ? ms : null;
      } catch {
        return null;
      }
    }
    if (typeof value.seconds === 'number') {
      const ms = value.seconds * 1000 + (typeof value.nanoseconds === 'number' ? Math.floor(value.nanoseconds / 1e6) : 0);
      return Number.isFinite(ms) && ms > 0 ? ms : null;
    }
  }
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  }
  return null;
}

/**
 * Resolves an item's import date ISO string:
 * 1) item.importedAt if present & valid
 * 2) item.createdAt if present & valid (retroactive)
 * 3) fallbackIso (defaults to today's date)
 */
export function resolveItemImportDate(item: Partial<MusicItem> | null | undefined, fallbackIso?: string): string {
  const importedMs = parseFlexibleTimestamp(item?.importedAt);
  if (importedMs !== null) {
    return new Date(importedMs).toISOString();
  }
  const createdMs = parseFlexibleTimestamp(item?.createdAt);
  if (createdMs !== null) {
    return new Date(createdMs).toISOString();
  }
  return fallbackIso || new Date().toISOString();
}

export function formatImportedDateShort(dateIso?: string, item?: Partial<MusicItem>): string {
  const resolved = dateIso || resolveItemImportDate(item);
  const ms = parseFlexibleTimestamp(resolved) ?? Date.now();
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatImportedDateLabel(item: Partial<MusicItem>): string {
  return `imported in ${formatImportedDateShort(undefined, item)}`;
}

export function formatImportedDateTooltip(item: Partial<MusicItem>): string {
  const resolved = resolveItemImportDate(item);
  const ms = parseFlexibleTimestamp(resolved) ?? Date.now();
  return `Imported on ${new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })}`;
}

export function formatLastImportTimestamp(dateIso?: string | null): string {
  const ms = parseFlexibleTimestamp(dateIso);
  if (ms === null) return 'Not recorded yet';
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function normalizeTextKey(text?: string): string {
  return (text || '').toLowerCase().trim().replace(/\s+/g, ' ');
}

/**
 * Normalizes a music URL for reliable duplicate detection across tracking params,
 * Spotify /intl-xx/ paths, youtu.be shortlinks, trailing slashes, and www prefixes.
 */
export function normalizeMusicUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let trimmed = rawUrl.trim();
  if (!trimmed) return '';

  if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) {
    if (trimmed.includes('.') && !trimmed.includes(' ')) {
      trimmed = `https://${trimmed}`;
    } else {
      return '';
    }
  }

  try {
    const parsed = new URL(trimmed);
    let host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    let pathname = parsed.pathname;

    // Normalize YouTube shortlinks and mobile links
    if (host === 'youtu.be') {
      const videoId = pathname.replace(/^\/+/, '').split('/')[0];
      if (videoId) {
        host = 'youtube.com';
        pathname = '/watch';
        parsed.searchParams.set('v', videoId);
      }
    } else if (host === 'm.youtube.com') {
      host = 'youtube.com';
    }

    // Normalize Spotify localized paths like /intl-es/artist/...
    if (host === 'open.spotify.com') {
      pathname = pathname.replace(/^\/intl-[a-z]{2}(?:-[a-z]{2})?\//i, '/');
    }

    // Strip trailing slashes (except root)
    if (pathname.length > 1) {
      pathname = pathname.replace(/\/+$/, '');
    }

    // Strip tracking query params and sort remaining params
    const keptParams: [string, string][] = [];
    parsed.searchParams.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      if (TRACKING_QUERY_PARAMS.has(lowerKey) || lowerKey.startsWith('utm_')) {
        return;
      }
      keptParams.push([lowerKey, value]);
    });
    keptParams.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));

    const queryStr = keptParams.length > 0
      ? `?${keptParams.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`
      : '';

    return `${host}${pathname}${queryStr}`.toLowerCase();
  } catch {
    return trimmed.toLowerCase().replace(/\/+$/, '');
  }
}

function getUrlHost(normUrl: string): string {
  if (!normUrl) return '';
  const slashIdx = normUrl.indexOf('/');
  return slashIdx === -1 ? normUrl : normUrl.slice(0, slashIdx);
}

const GENERIC_UNTITLED_NAMES = new Set([
  '',
  'untitled',
  'untitled playlist',
  'untitled album',
  'untitled track',
  'untitled artist',
]);

/**
 * Finds an existing MusicItem in `existingItems` that duplicates `candidate`.
 * Checks normalized URL first, then type + normalized name (+ parent/creator).
 */
export function findDuplicateMusicItem(
  candidate: Partial<MusicItem>,
  existingItems: MusicItem[]
): MusicItem | null {
  const candUrl = normalizeMusicUrl(candidate.url);

  // 1. Canonical URL match (strongest signal)
  if (candUrl) {
    const urlMatch = existingItems.find((existing) => {
      const existingUrl = normalizeMusicUrl(existing.url);
      const existingLfmUrl = normalizeMusicUrl(existing.lastFmUrl);
      return (existingUrl && existingUrl === candUrl) || (existingLfmUrl && existingLfmUrl === candUrl);
    });
    if (urlMatch) return urlMatch;
  }

  // 2. Identity match by type + normalized name (+ parentName / creator)
  const candType = candidate.type;
  const candName = normalizeTextKey(candidate.name);
  if (!candType || GENERIC_UNTITLED_NAMES.has(candName)) {
    return null;
  }

  const candHost = getUrlHost(candUrl);

  for (const existing of existingItems) {
    if (existing.type !== candType) continue;
    if (normalizeTextKey(existing.name) !== candName) continue;

    const existingUrl = normalizeMusicUrl(existing.url);
    const existingHost = getUrlHost(existingUrl);

    if (candType === 'artist') {
      // If both have distinct canonical URLs on the exact same platform, treat as different artists (e.g. two artists sharing a name on Spotify)
      if (candUrl && existingUrl && candHost === existingHost && candUrl !== existingUrl) {
        continue;
      }
      return existing;
    }

    if (candType === 'playlist') {
      // Different playlist IDs on the same platform are distinct playlists even if similarly named
      if (candUrl && existingUrl && candHost === existingHost && candUrl !== existingUrl) {
        continue;
      }
      const candCreator = normalizeTextKey(candidate.creator);
      const existingCreator = normalizeTextKey(existing.creator);
      if (candCreator && existingCreator && candCreator !== existingCreator) {
        continue;
      }
      return existing;
    }

    if (candType === 'album' || candType === 'track') {
      const candParent = normalizeTextKey(candidate.parentName);
      const existingParent = normalizeTextKey(existing.parentName);
      if (candParent && existingParent) {
        if (candParent === existingParent) {
          return existing;
        }
        continue;
      }
      // If neither has a parentName, match only if not conflicting same-platform URLs
      if (!candParent && !existingParent) {
        if (candUrl && existingUrl && candHost === existingHost && candUrl !== existingUrl) {
          continue;
        }
        return existing;
      }
    }
  }

  return null;
}

export interface PartitionedLinksResult {
  remainingText: string;
  preMatchedDuplicates: { url: string; matchedItem: MusicItem }[];
  inBatchDuplicateUrls: string[];
  totalDetectedUrls: number;
}

/**
 * Inspects raw textarea lines in "Links" mode before sending to Gemini.
 * Standalone URLs that already exist in `existingItems` (or repeat within the input)
 * are filtered out immediately so we never re-parse or add duplicate links.
 */
export function partitionImportLinksInput(
  rawInput: string,
  existingItems: MusicItem[]
): PartitionedLinksResult {
  const lines = rawInput.split(/\r?\n/);
  const existingByNormUrl = new Map<string, MusicItem>();
  for (const item of existingItems) {
    const u1 = normalizeMusicUrl(item.url);
    if (u1 && !existingByNormUrl.has(u1)) existingByNormUrl.set(u1, item);
    const u2 = normalizeMusicUrl(item.lastFmUrl);
    if (u2 && !existingByNormUrl.has(u2)) existingByNormUrl.set(u2, item);
  }

  const seenInputNormUrls = new Set<string>();
  const keptLines: string[] = [];
  const preMatchedDuplicates: { url: string; matchedItem: MusicItem }[] = [];
  const inBatchDuplicateUrls: string[] = [];
  let totalDetectedUrls = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Check if the line is a standalone URL (or comma/space separated single URL)
    const isStandaloneUrl = /^https?:\/\/\S+$/i.test(trimmed);
    if (isStandaloneUrl) {
      totalDetectedUrls++;
      const norm = normalizeMusicUrl(trimmed);
      if (norm) {
        const existingMatch = existingByNormUrl.get(norm);
        if (existingMatch) {
          preMatchedDuplicates.push({ url: trimmed, matchedItem: existingMatch });
          continue;
        }
        if (seenInputNormUrls.has(norm)) {
          inBatchDuplicateUrls.push(trimmed);
          continue;
        }
        seenInputNormUrls.add(norm);
      }
      keptLines.push(trimmed);
    } else {
      // Line contains extra text or multiple URLs; count URLs for preview and keep for Gemini
      const urlsInLine = trimmed.match(/https?:\/\/\S+/gi) || [];
      totalDetectedUrls += urlsInLine.length;
      keptLines.push(trimmed);
    }
  }

  return {
    remainingText: keptLines.join('\n'),
    preMatchedDuplicates,
    inBatchDuplicateUrls,
    totalDetectedUrls,
  };
}
