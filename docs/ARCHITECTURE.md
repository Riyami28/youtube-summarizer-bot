# Architecture — YouTube Summarizer Bot

## System Overview

```
┌─────────────────┐     ┌──────────────────────────────────────┐
│                  │     │           OpenClaw Gateway            │
│   Telegram       │◄───►│                                      │
│   User           │     │  ┌─────────────┐  ┌──────────────┐  │
│                  │     │  │  Telegram    │  │  Claude LLM  │  │
└─────────────────┘     │  │  Channel     │  │  (Anthropic)  │  │
                        │  └─────────────┘  └──────┬───────┘  │
                        │                          │          │
                        │              ┌───────────▼────────┐ │
                        │              │ youtube-summarizer  │ │
                        │              │      SKILL.md       │ │
                        │              └───────────┬────────┘ │
                        └──────────────────────────┼──────────┘
                                                   │
                                    ┌──────────────▼──────────────┐
                                    │    fetch-transcript.mjs      │
                                    │    (Node.js helper script)   │
                                    └──────────────┬──────────────┘
                                                   │
                                    ┌──────────────▼──────────────┐
                                    │       youtube-transcript     │
                                    │       (npm package)          │
                                    └──────────────┬──────────────┘
                                                   │
                                    ┌──────────────▼──────────────┐
                                    │     Local File Cache         │
                                    │     cache/<videoId>.json     │
                                    └─────────────────────────────┘
```

## Data Flow

### 1. Summary Request
```
User sends YouTube URL
  → Telegram delivers message to OpenClaw Gateway
    → Gateway routes to Claude agent with youtube-summarizer skill
      → Claude recognizes URL pattern, runs fetch-transcript.mjs via shell
        → Script checks local cache (24h TTL)
          → Cache HIT: returns cached JSON
          → Cache MISS: fetches from YouTube, caches, returns JSON
      → Claude reads transcript JSON
      → Claude generates structured summary (5 key points, timestamps, takeaway)
    → Gateway sends response via Telegram
  → User receives formatted summary
```

### 2. Q&A Follow-up
```
User asks "What did they say about X?"
  → Claude searches its conversation context (already has transcript loaded)
    → Finds relevant segments with timestamps
    → Generates grounded answer citing timestamps
  → Response sent via Telegram
```

### 3. Hindi Translation
```
User sends /hindi or writes in Hindi
  → Claude translates last summary to Devanagari script
    → Technical terms kept in English with Hindi transliteration
  → Response sent via Telegram
```

## Design Decisions

### Why OpenClaw + Custom Skill (not a standalone bot)?
- OpenClaw handles all messaging infrastructure (Telegram polling, message routing, session management)
- OpenClaw provides the LLM integration (API key management, prompt caching, model selection)
- We only need to define the "what" (skill instructions) not the "how" (bot framework code)
- Easier to extend: add more channels (Discord, WhatsApp) just by enabling them in config

### Why a Shell Script Helper (not inline)?
- The AI agent can't install npm packages during a conversation
- `youtube-transcript` must be pre-installed and invoked as a Node.js script
- JSON stdout is the standard OpenClaw pattern for tool output
- Script always exits 0 to ensure the agent gets parseable JSON (not shell errors)

### Why File-Based Cache (not in-memory)?
- Survives OpenClaw daemon restarts
- Persists across different conversation sessions
- Small files (50-200KB per video) with negligible disk read latency
- Simple implementation: one JSON file per video ID

### Why Sonnet over Opus?
- 15x cheaper per token
- Sufficient quality for summarization and Q&A tasks
- Prompt caching (`cacheRetention: "short"`) further reduces costs for follow-up Q&A

### Why Hindi Inline (not a separate skill)?
- Same transcript context needed for both languages
- Avoids skill-switching overhead and context loss
- Simpler architecture: one skill handles everything

### Token Efficiency
- Transcript caching avoids re-fetching from YouTube
- Anthropic prompt caching (5-min window) reuses context for Q&A follow-ups
- Long transcripts (>100K chars) are truncated to prevent context overflow
- Sonnet model is cost-optimal for this use case

## Edge Cases Handled

| Scenario | Handling |
|----------|----------|
| Invalid YouTube URL | Script returns `INVALID_VIDEO_ID`, skill shows friendly error |
| No transcript available | Script returns `TRANSCRIPT_DISABLED`, skill explains limitation |
| Non-English transcript | Transcript fetched as-is, Claude summarizes regardless of language |
| Very long video (>3h) | Processed with truncation warning |
| Rate limiting | Script detects 429, skill suggests waiting |
| Network failure | Script detects connection errors, skill suggests retry |
| Concurrent requests | File-based cache handles reads safely; single-user bot by default |
| Telegram message limit | Skill instructs Claude to split messages at 4096 chars |
