#!/usr/bin/env node

import { YoutubeTranscript } from '@danielxceron/youtube-transcript';
import { readCache, writeCache } from './cache-manager.mjs';

// ── Video ID Extraction ─────────────────────────────────────────────────────

const YOUTUBE_ID_REGEX = /(?:v=|\/embed\/|\/watch\?.*v=|youtu\.be\/|\/v\/|\/shorts\/)([a-zA-Z0-9_-]{11})/;
const BARE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

function extractVideoId(input) {
  if (!input || typeof input !== 'string') return null;
  input = input.trim();

  // Bare video ID
  if (BARE_ID_REGEX.test(input)) return input;

  // URL-based extraction
  const match = input.match(YOUTUBE_ID_REGEX);
  return match ? match[1] : null;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatTimestamp(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function buildResult(videoId, segments, source) {
  const fullText = segments.map(s => s.text).join(' ');
  const lastSegment = segments[segments.length - 1];
  const estimatedDurationSeconds = lastSegment
    ? lastSegment.offset + lastSegment.duration
    : 0;
  const estimatedDurationMinutes = Math.ceil(estimatedDurationSeconds / 60);
  const language = segments[0]?.lang || 'auto';

  return {
    success: true,
    videoId,
    source,
    transcript: {
      segments: segments.map(s => ({
        text: s.text,
        offset: s.offset,
        duration: s.duration,
        timestamp: formatTimestamp(s.offset),
      })),
      fullText,
      segmentCount: segments.length,
      estimatedDurationMinutes,
      language,
    },
    metadata: {
      fetchedAt: new Date().toISOString(),
    },
  };
}

function outputError(errorCode, message, videoId) {
  console.log(JSON.stringify({
    success: false,
    error: errorCode,
    message,
    videoId: videoId || null,
  }));
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const input = process.argv[2];

  // --test mode: use a known public video with captions
  if (input === '--test') {
    process.argv[2] = 'pEfrdAtAmqk';
    return main();
  }

  if (!input) {
    outputError('MISSING_INPUT', 'No YouTube URL or video ID provided.');
    return;
  }

  const videoId = extractVideoId(input);

  if (!videoId) {
    outputError('INVALID_VIDEO_ID', `Could not extract a valid video ID from: ${input}`, input);
    return;
  }

  // Check cache first
  const cached = readCache(videoId);
  if (cached && cached.transcript && cached.transcript.segments?.length > 0) {
    // Return cached data directly — it's already in the correct format
    cached.source = 'cache';
    console.log(JSON.stringify(cached));
    return;
  }

  // Fetch from YouTube
  try {
    const segments = await YoutubeTranscript.fetchTranscript(videoId);

    if (!segments || segments.length === 0) {
      outputError('TRANSCRIPT_DISABLED', 'This video does not have captions/subtitles available.', videoId);
      return;
    }

    const result = buildResult(videoId, segments, 'youtube');

    // Output to stdout for the agent
    console.log(JSON.stringify(result));

    // Cache to disk
    writeCache(videoId, result);

  } catch (err) {
    const msg = err.message || String(err);

    if (msg.includes('Transcript is disabled') || msg.includes('Could not get')) {
      outputError('TRANSCRIPT_DISABLED', 'This video does not have captions/subtitles available.', videoId);
    } else if (msg.includes('Too Many Requests') || msg.includes('429')) {
      outputError('RATE_LIMITED', 'YouTube is temporarily limiting requests. Please wait a minute and try again.', videoId);
    } else if (msg.includes('ENOTFOUND') || msg.includes('ETIMEDOUT') || msg.includes('fetch failed')) {
      outputError('NETWORK_ERROR', 'Cannot reach YouTube right now. Please try again in a moment.', videoId);
    } else {
      outputError('UNKNOWN_ERROR', msg, videoId);
    }
  }
}

main();
