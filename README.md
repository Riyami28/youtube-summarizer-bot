# YouTube Summarizer & Q&A Bot

> **A smart Telegram bot that turns any YouTube video into structured summaries, answers your questions, and speaks Hindi too!**

Built with [OpenClaw](https://github.com/openclaw/openclaw) + [Google Gemini](https://aistudio.google.com/) + Telegram

---

## What It Does

| Feature | Description |
|---------|-------------|
| **Instant Summaries** | Send a YouTube link, get 5 key points + timestamps + core takeaway |
| **Smart Q&A** | Ask follow-up questions about any video — answers grounded in the transcript |
| **Hindi Support** | Get summaries and answers in Hindi with `/hindi` or just write in Hindi |
| **Deep Dive** | Extended analysis with speaker style, audience assessment, and more |
| **Action Points** | Extract concrete to-dos with priority levels from any video |
| **Smart Caching** | Transcripts cached locally for 24 hours — instant on repeat requests |

---

## Demo

### Summary Generation
```
User: https://youtube.com/watch?v=XXXXX

Bot:
  Video Title
  Duration: 12 minutes

  5 Key Points:
  1. The speaker introduces a new framework for productivity (0:45)
  2. Time-blocking is more effective than to-do lists (2:30)
  3. The 2-minute rule eliminates small task buildup (5:15)
  4. Deep work requires 90-minute uninterrupted blocks (7:40)
  5. Weekly reviews prevent tasks from falling through cracks (10:20)

  Important Timestamps:
  * 0:00 - Introduction and context
  * 0:45 - The productivity framework
  * 2:30 - Time-blocking vs to-do lists
  * 5:15 - The 2-minute rule
  * 7:40 - Deep work sessions
  * 10:20 - Weekly review process
  * 11:45 - Summary and call to action

  Core Takeaway:
  Productivity isn't about doing more — it's about structuring your time
  so the important work gets done first. The combination of time-blocking,
  the 2-minute rule, and weekly reviews creates a system that's sustainable.
```

### Q&A Follow-up
```
User: What did he say about the 2-minute rule?

Bot: At 5:15, the speaker explains that the 2-minute rule means: if a task
takes less than 2 minutes to complete, do it immediately rather than adding
it to your task list. He argues this prevents small tasks from accumulating
and creating mental clutter...
```

### Hindi Translation
```
User: /hindi

Bot:
  वीडियो शीर्षक
  अवधि: 12 मिनट

  5 मुख्य बिंदु:
  1. वक्ता productivity (उत्पादकता) के लिए एक नया framework पेश करते हैं (0:45)
  2. Time-blocking (समय-विभाजन) to-do lists से अधिक प्रभावी है (2:30)
  ...
```

---

## Architecture

```
  Telegram User  <-->  OpenClaw Gateway  <-->  Claude LLM (Anthropic)
                                                      |
                                           youtube-summarizer skill
                                                      |
                                           fetch-transcript.mjs
                                                      |
                                             Local File Cache
```

**How it works:**
1. User sends a YouTube URL to the Telegram bot
2. OpenClaw routes the message to Claude with the `youtube-summarizer` skill loaded
3. Claude invokes `fetch-transcript.mjs` via shell to get the transcript
4. The script fetches from YouTube (or returns cached data), outputs JSON
5. Claude generates a structured summary using the transcript
6. Response sent back through Telegram

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for detailed design decisions and trade-offs.

---

## Prerequisites

- **Node.js 22+** — [Download](https://nodejs.org/)
- **Telegram account** — [telegram.org](https://telegram.org)
- **LLM API key** — [Google Gemini (free)](https://aistudio.google.com/apikey) or [Anthropic](https://console.anthropic.com/) or [OpenAI](https://platform.openai.com/)

---

## Setup Guide

### Step 1: Clone and Install

```bash
git clone <your-repo-url>
cd youtube-summarizer-bot
npm install
```

### Step 2: Install OpenClaw

```bash
npm install -g openclaw@latest
openclaw onboard --install-daemon
```

During onboarding:
- Select your LLM provider (Google Gemini recommended — free tier)
- Enter your API key
- Select **Telegram** as channel

### Step 3: Create Telegram Bot

1. Open Telegram, search for **@BotFather**
2. Send `/newbot`
3. Choose a name: `YouTube Summarizer Bot`
4. Choose a username: `yt_summarizer_ai_bot` (must end in `bot`)
5. Copy the **HTTP API token**
6. (Optional) Send `/setcommands` to BotFather and paste:
   ```
   summary - Summarize a YouTube video
   deepdive - Detailed analysis of a video
   actionpoints - Extract action items from a video
   ask - Ask a question about the video
   hindi - Get summary in Hindi
   help - Show available commands
   ```

### Step 4: Get Your Telegram User ID

1. Open Telegram, search for **@userinfobot**
2. Send any message — it replies with your numeric user ID
3. Copy the ID (e.g., `123456789`)

### Step 5: Configure OpenClaw

Copy the template and edit it:

```bash
cp config/openclaw.json.template ~/.openclaw/openclaw.json
```

Edit `~/.openclaw/openclaw.json` and replace:
- `YOUR_GEMINI_API_KEY_HERE` with your Gemini API key (or Anthropic/OpenAI key)
- `YOUR_TELEGRAM_BOT_TOKEN_HERE` with the token from BotFather
- Add your numeric Telegram user ID to the `allowFrom` array
- Update the `extraDirs` path if your project is in a different location

### Step 6: Start the Bot

```bash
openclaw daemon start
```

Verify it's running:

```bash
openclaw status
openclaw doctor     # Check for config issues
```

### Step 7: Test It!

1. Open your Telegram bot
2. Send a YouTube link
3. Wait for the structured summary
4. Ask follow-up questions
5. Try `/hindi` for Hindi translation

---

## Commands

| Command | Description |
|---------|-------------|
| *Send a YouTube link* | Get an instant structured summary |
| `/summary <URL>` | Summarize a specific video |
| `/deepdive <URL\|last>` | Extended in-depth analysis |
| `/actionpoints <URL\|last>` | Extract action items with priorities |
| `/ask <question>` | Ask about the current video |
| `/hindi` | Translate last summary to Hindi |
| `/help` | Show all available commands |

---

## Project Structure

```
youtube-summarizer-bot/
├── README.md                              # You are here
├── package.json                           # Node.js dependencies
├── .gitignore
├── config/
│   └── openclaw.json.template             # OpenClaw configuration template
├── skills/
│   └── youtube-summarizer/
│       ├── SKILL.md                       # Core skill definition (the brain)
│       └── scripts/
│           ├── fetch-transcript.mjs       # Transcript fetcher + cacher
│           └── cache-manager.mjs          # Cache read/write/eviction
├── cache/                                 # Cached transcripts (gitignored)
└── docs/
    └── ARCHITECTURE.md                    # Design decisions & data flow
```

---

## Design Trade-offs

| Decision | Why |
|----------|-----|
| **OpenClaw skill** over standalone bot | Zero boilerplate — OpenClaw handles Telegram, LLM routing, sessions |
| **Gemini Flash** as default | Free tier, fast, quality sufficient for summarization |
| **File-based cache** over database | Simple, survives restarts, no external dependency |
| **Shell script helper** over inline | npm packages need pre-installation; JSON stdout is OpenClaw standard |
| **Hindi inline** in same skill | Avoids context loss from skill-switching |
| **Always exit 0** in scripts | Ensures agent always gets parseable JSON, not shell errors |

---

## Edge Cases Handled

- Invalid YouTube URLs — friendly error message
- Videos without captions — explains limitation
- Non-English transcripts — processed as-is, Claude handles multilingual content
- Very long videos (3+ hours) — processed with truncation warning
- YouTube rate limiting — detected and user notified
- Network failures — graceful retry suggestion
- Telegram 4096-char message limit — auto-split long responses

---

## Cache Management

Transcripts are cached in `cache/` as JSON files (one per video).

```bash
# View cache statistics
npm run cache:stats

# Clear all cached transcripts
npm run cache:clear
```

Default TTL: 24 hours. Expired entries are refreshed on next request.

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Bot not responding | Run `openclaw status` and `openclaw doctor` |
| "Transcript disabled" error | The video has no captions — try a different video |
| Skill not loading | Check `openclaw daemon logs` for errors |
| Wrong response format | Restart daemon: `openclaw daemon restart` |
| Cache not working | Check `cache/` directory permissions |

---

## Tech Stack

- **[OpenClaw](https://github.com/openclaw/openclaw)** — Open-source AI agent framework
- **[Google Gemini](https://aistudio.google.com/)** / **[Claude](https://anthropic.com)** — LLM for summarization, Q&A, and translation
- **[youtube-transcript](https://www.npmjs.com/package/youtube-transcript)** — YouTube transcript fetching
- **Telegram Bot API** — Messaging interface (via OpenClaw)

---

## License

MIT
