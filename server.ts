import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface ChatHistoryMessage {
  role: 'user' | 'model';
  text: string;
}

interface AnalyticsChatBody {
  message?: string;
  history?: ChatHistoryMessage[];
  timeframeLabel?: string;
  analyticsContext?: Record<string, unknown>;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractReadableErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? 'Unknown error');
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string }; message?: string };
    if (parsed?.error?.message) return parsed.error.message;
    if (parsed?.message) return parsed.message;
  } catch {
    // Not JSON; return raw message
  }
  return raw;
}

function isTransientError(error: unknown): boolean {
  const msg = extractReadableErrorMessage(error).toLowerCase();
  const status = (error as { status?: number })?.status;
  return (
    status === 503 ||
    status === 429 ||
    status === 500 ||
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('temporarily') ||
    msg.includes('rate limit')
  );
}

async function requestAdvisorReply(params: {
  ai: GoogleGenAI;
  systemInstruction: string;
  historyContents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
  message: string;
}): Promise<string> {
  const { ai, systemInstruction, historyContents, message } = params;

  const attempts: Array<{ model: string; thinkingLevel?: ThinkingLevel }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.1-flash-lite' },
    { model: 'gemini-3.1-flash-lite' },
  ];

  let lastError: unknown = null;

  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    try {
      const chat = ai.chats.create({
        model: attempt.model,
        history: historyContents,
        config: {
          systemInstruction,
          ...(attempt.thinkingLevel
            ? { thinkingConfig: { thinkingLevel: attempt.thinkingLevel } }
            : {}),
        },
      });
      const response = await chat.sendMessage({ message });
      const reply = response.text?.trim();
      if (reply) {
        return reply;
      }
      lastError = new Error('Empty response received from model.');
    } catch (err) {
      lastError = err;
      if (!isTransientError(err) || i === attempts.length - 1) {
        break;
      }
      await sleep(500 * Math.pow(1.6, i));
    }
  }

  throw lastError instanceof Error ? lastError : new Error(extractReadableErrorMessage(lastError));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/analytics/chat', async (req, res) => {
    try {
      const body = (req.body || {}) as AnalyticsChatBody;
      const message = typeof body.message === 'string' ? body.message.trim() : '';

      if (!message) {
        res.status(400).json({ error: 'Please enter a question to analyze your sales data.' });
        return;
      }

      if (message.length > 1500) {
        res.status(400).json({ error: 'Message is too long (maximum 1500 characters).' });
        return;
      }

      const timeframeLabel =
        typeof body.timeframeLabel === 'string' && body.timeframeLabel.trim()
          ? body.timeframeLabel.trim()
          : 'Selected Period';

      const analyticsJson = JSON.stringify(body.analyticsContext || {}, null, 2);
      const historyList = Array.isArray(body.history) ? body.history.slice(-12) : [];

      const systemInstruction = [
        'You are the commercial and inventory advisor for HarvestLedger, a Nigerian rice distribution company selling varieties including Gilaso Rice, Al Wabel Rice, Mama Africa Rice, Sweet Mama Rice, Rano Rice, and Mama Gold Rice in Nigerian Naira (₦).',
        `You are currently analyzing data strictly for the selected timeframe: ${timeframeLabel}.`,
        'Use ONLY the exact metrics, varieties, stock levels, payment methods, and salesperson numbers provided in the analytics context below. Never invent numbers that are not in the data.',
        'Provide clear, practical, actionable business advice on how to increase rice sales, improve inventory turnover, prevent stockouts on fast-moving SKUs, optimize credit vs bank transfer/cash collection, and coach sales reps.',
        'Keep responses concise, structured with short headings or bullet points, and format all currency amounts in Nigerian Naira (₦).',
        '',
        'CURRENT ANALYTICS SNAPSHOT:',
        analyticsJson,
      ].join('\n');

      const historyContents = historyList
        .filter(
          (item) =>
            (item.role === 'user' || item.role === 'model') &&
            typeof item.text === 'string' &&
            item.text.trim().length > 0
        )
        .map((item) => ({
          role: item.role,
          parts: [{ text: item.text.trim() }],
        }));

      const ai = getAiClient();
      const reply = await requestAdvisorReply({
        ai,
        systemInstruction,
        historyContents,
        message,
      });

      res.json({ reply });
    } catch (error) {
      console.error('Analytics chat error:', error);
      const msg = extractReadableErrorMessage(error);
      const status = msg.includes('GEMINI_API_KEY') ? 500 : 502;
      res.status(status).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HarvestLedger server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
