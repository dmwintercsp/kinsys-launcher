import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  type KintoIncomingSource,
  sanitizeParsedGeminiPayload,
} from './src/utils/kintoAIBridge.ts';
import type { ShieldTier } from './src/utils/auraOrbital.ts';
import {
  buildWorkspaceZipArchive,
  collectWorkspaceExportFiles,
  resolveSafeExportFile,
  sanitizeDownloadFilename,
} from './src/utils/workspaceExport.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_ID = 'gemini-3.5-flash-lite';
const MODEL_CANDIDATES = [
  { model: 'gemini-3.5-flash-lite', useThinkingLow: false, timeoutMs: 8000 },
  { model: 'gemini-4-hydrogen', useThinkingLow: true, timeoutMs: 8000 },
] as const;

const modelCooldownUntil = new Map<string, number>();

function extractReadableError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) return parsed.error.message;
  } catch {
    // Raw message is already plain text
  }
  return raw || 'Failed to parse incoming item with Gemini.';
}

function isTransientHighDemandError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : '';
  return (
    name === 'TimeoutError' ||
    name === 'AbortError' ||
    /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED|high demand|overloaded|timeout|aborted|404|NOT_FOUND/i.test(
      msg
    )
  );
}

const KINTO_PARSER_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    classification: {
      type: Type.STRING,
      enum: ['SHIELDED', 'URGENT_REPLY', 'UPCOMING_EVENT', 'DELIVERY', 'CLIPBOARD_ACTION'],
      description:
        'SHIELDED for spam/political/promo (and subtle cold outreach in Pro mode), otherwise the best legitimate right-now category.',
    },
    shieldCategory: {
      type: Type.STRING,
      enum: ['Political', 'Promo', 'Cold Outreach', 'None'],
      description:
        'Political, Promo, or Cold Outreach when classification is SHIELDED; otherwise None.',
    },
    priorityScore: {
      type: Type.INTEGER,
      description:
        'Urgency score from 1 to 100. Imminent meetings (<20m) or urgent human texts score 88-99; deliveries 70-85; clipboard actions 60-78; shielded items 1-10.',
    },
    actionLabel: {
      type: Type.STRING,
      description:
        'Strictly a 3-word (or 2-word) actionable verb phrase, e.g. "Reply to Krissy", "Join Product Review", "Track Package", "Save Smart Note".',
    },
    headline: {
      type: Type.STRING,
      description:
        'Compact brief headline under 44 characters, e.g. "Product Review in 15m • Tap to join" or "Urgent text from Krissy".',
    },
    summary: {
      type: Type.STRING,
      description: 'Single crisp line summarizing the key detail in under 90 characters.',
    },
    emoji: {
      type: Type.STRING,
      description: 'One fitting emoji such as 📅, 💬, 📦, 📋, or 🛡️.',
    },
    appId: {
      type: Type.STRING,
      enum: [
        'messages',
        'calendar',
        'mail',
        'notes',
        'maps',
        'chrome',
        'slack',
        'phone',
        'files',
        'wallet',
      ],
      description: 'The installed Kinto launcher app best suited to handle this item.',
    },
    sender: {
      type: Type.STRING,
      description: 'Concise sender or source name.',
    },
    timeLabel: {
      type: Type.STRING,
      description: 'Compact timing pill like "Now", "In 15m", "3:15 PM", or "Just now".',
    },
    reason: {
      type: Type.STRING,
      description: 'Brief 1-sentence explanation of why Kinto classified it this way.',
    },
  },
  required: [
    'classification',
    'shieldCategory',
    'priorityScore',
    'actionLabel',
    'headline',
    'summary',
    'emoji',
    'appId',
    'sender',
    'timeLabel',
    'reason',
  ],
};

function buildSystemInstruction(shieldTier: ShieldTier): string {
  const tierRule =
    shieldTier === 'pro'
      ? `ACTIVE TIER: PRO (AI Deep Shield ENABLED).
- Classify ALL political fundraising blasts ("Reply STOP", PAC donation matches, campaign alerts), retail/carrier promo spam, AND subtle human-sounding unsolicited cold outreach (such as real-estate all-cash home offers, unsolicited recruiter pitches, B2B sales outreach, or loan offers even WITHOUT "STOP" keywords) as classification="SHIELDED".
- Use shieldCategory="Cold Outreach" for subtle human-sounding solicitation like real-estate cash buyers or B2B/recruiter cold outreach.`
      : `ACTIVE TIER: FREE (Standard Political & Promo Shield).
- Classify obvious political fundraising blasts ("Reply STOP", PAC donation matches, campaign alerts) and explicit commercial promo spam (flash sales, short-code promo links, coupon blasts) as classification="SHIELDED" with shieldCategory="Political" or "Promo".
- Do NOT shield subtle human-sounding cold outreach that lacks "STOP" or obvious coupon/promo markers (such as a conversational real-estate cash-offer text from an individual name); let it pass through as classification="URGENT_REPLY" with a low priorityScore (35-48) and mention in reason that Pro Deep Shield filters cold outreach.`;

  return `You are Kinto AURA's on-device Infomatic Parser Engine for an Android launcher.
Classify incoming SMS/RCS texts, app notifications, calendar alerts, and clipboard snippets into structured JSON so AURA and Vane react instantaneously.

${tierRule}

RIGHT-NOW PRIORITIZATION RULES:
- URGENT_REPLY: Real human texts/messages needing a reply (e.g., airport pickup, friend checking in, colleague question). Score 88-98 if time-sensitive. appId="messages" (or "slack"/"phone").
- UPCOMING_EVENT: Imminent meetings, calendar alerts, flights, appointments. Score 90-99 if starting within 30 minutes. appId="calendar".
- DELIVERY: Package arrivals, courier updates, food/parcel tracking. Score 72-86. appId="mail" (or "maps").
- CLIPBOARD_ACTION: Copied addresses, verification codes, URLs, tracking numbers, receipts, or notes to save. Score 64-80. appId="notes" (or "maps"/"chrome").
- actionLabel MUST be a crisp 2-to-3 word action phrase (prefer 3 words like "Reply to Krissy", "Join Product Review", "Track FedEx Package", "Save Copied Address"). Never exceed 3 words.
- Return ONLY valid JSON matching the schema.`;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Secrets to enable live parsing.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, model: MODEL_ID });
  });

  app.get('/api/export/files', (_req, res) => {
    try {
      const files = collectWorkspaceExportFiles(__dirname);
      const totalSizeBytes = files.reduce((sum, f) => sum + f.sizeBytes, 0);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ files, totalSizeBytes });
    } catch {
      res.status(500).json({ error: 'Unable to enumerate workspace files.' });
    }
  });

  app.get('/api/export/file', (req, res) => {
    const requestedPath = typeof req.query.path === 'string' ? req.query.path : '';
    const previewMode = req.query.preview === '1';

    const resolved = resolveSafeExportFile(__dirname, requestedPath);
    if (!resolved) {
      res.status(404).json({ error: 'File not found or not exportable.' });
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');

    if (previewMode) {
      if (!resolved.file.isText) {
        res.json({
          file: resolved.file,
          isBinary: true,
          content: null,
        });
        return;
      }
      const text = fs.readFileSync(resolved.absolutePath, 'utf8');
      res.json({
        file: resolved.file,
        isBinary: false,
        content: text,
      });
      return;
    }

    const safeName = sanitizeDownloadFilename(resolved.file.filename);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.sendFile(resolved.absolutePath);
  });

  app.get('/api/export/workspace.zip', (_req, res) => {
    try {
      const { filename, bytes } = buildWorkspaceZipArchive(__dirname);
      const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Length', String(buf.byteLength));
      res.setHeader('Content-Disposition', `attachment; filename="${sanitizeDownloadFilename(filename)}"`);
      res.end(buf);
    } catch {
      res.status(500).json({ error: 'Unable to build workspace archive.' });
    }
  });

  app.post('/api/kinto/parse-incoming', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        text?: unknown;
        source?: unknown;
        sender?: unknown;
        shieldTier?: unknown;
      };

      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (!text) {
        res.status(400).json({ error: 'Incoming message text is required.' });
        return;
      }
      if (text.length > 2000) {
        res.status(400).json({ error: 'Incoming text exceeds 2000 characters.' });
        return;
      }

      const source: KintoIncomingSource =
        body.source === 'sms' ||
        body.source === 'notification' ||
        body.source === 'calendar' ||
        body.source === 'clipboard'
          ? body.source
          : 'sms';

      const sender = typeof body.sender === 'string' ? body.sender.trim().slice(0, 80) : '';
      const shieldTier: ShieldTier = body.shieldTier === 'pro' ? 'pro' : 'free';

      const ai = getGeminiClient();
      const userPrompt = [
        `Source: ${source}`,
        sender ? `Sender: ${sender}` : 'Sender: (unspecified)',
        `Content: """${text}"""`,
      ].join('\n');

      const now = Date.now();
      const orderedCandidates = [
        ...MODEL_CANDIDATES.filter((c) => (modelCooldownUntil.get(c.model) ?? 0) <= now),
        ...MODEL_CANDIDATES.filter((c) => (modelCooldownUntil.get(c.model) ?? 0) > now),
      ];

      let rawText: string | undefined;
      let usedModel: string = MODEL_CANDIDATES[0].model;
      let lastErr: unknown = null;

      for (const candidate of orderedCandidates) {
        try {
          const config: Record<string, unknown> = {
            systemInstruction: buildSystemInstruction(shieldTier),
            responseMimeType: 'application/json',
            responseSchema: KINTO_PARSER_RESPONSE_SCHEMA,
            abortSignal: AbortSignal.timeout(candidate.timeoutMs),
          };
          if (candidate.useThinkingLow) {
            config.thinkingConfig = {
              thinkingLevel: ThinkingLevel.LOW,
            };
          }
          const response = await ai.models.generateContent({
            model: candidate.model,
            contents: userPrompt,
            config,
          });
          rawText = response.text;
          usedModel = candidate.model;
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
          if (isTransientHighDemandError(err)) {
            modelCooldownUntil.set(candidate.model, Date.now() + 60_000);
            continue;
          }
          throw err;
        }
      }

      if (lastErr) {
        throw lastErr;
      }

      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty response.' });
        return;
      }

      let rawJson: unknown;
      try {
        rawJson = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: 'Gemini returned malformed JSON.' });
        return;
      }

      const parsed = sanitizeParsedGeminiPayload(rawJson, { text, sender, source });
      res.json({ parsed, model: usedModel });
    } catch (err) {
      const message = extractReadableError(err);
      const status = message.includes('GEMINI_API_KEY') ? 500 : 502;
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Kinto server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
