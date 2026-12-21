import { GoogleGenAI } from '@google/genai';
import {
  BUILTIN_FALLBACK_CHALLENGES,
  isChallengeTextSafe,
  pickFallbackChallenge,
  validateChallengePayload,
  type StructuredChallengeCandidate,
} from '../src/utils/circles.ts';
import type {
  CircleChallengeType,
  CircleIntensity,
  CircleSpecialEvent,
} from '../src/types/circles.ts';

const GEMINI_MODEL = 'gemini-helium';
const AI_TIMEOUT_MS = 12_000;

function getAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('AI timeout')), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const CHALLENGE_SCHEMA = {
  type: 'object',
  properties: {
    type: {
      type: 'string',
      enum: ['truth', 'dare', 'group_challenge', 'hot_seat', 'random_chaos'],
    },
    category: { type: 'string' },
    intensity: { type: 'string', enum: ['mild', 'spicy', 'extreme'] },
    title: { type: 'string' },
    challenge: { type: 'string' },
    estimated_duration: { type: 'string' },
    target_type: { type: 'string', enum: ['single', 'pair', 'everyone'] },
    requires_answer: { type: 'boolean' },
  },
  required: [
    'type',
    'category',
    'intensity',
    'title',
    'challenge',
    'estimated_duration',
    'target_type',
    'requires_answer',
  ],
};

const REPLY_SUGGESTIONS_SCHEMA = {
  type: 'object',
  properties: {
    suggestions: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: ['suggestions'],
};

const SYSTEM_SAFETY_INSTRUCTION = `You are the HushDrop AI Game Master — a witty, playful, youthful, slightly chaotic social party host.
Always keep challenges safe, consensual, social, and fun for friends online or in person.
STRICTLY FORBIDDEN (never generate under any circumstances):
- Physical danger, self-harm, violence, or reckless stunts
- Criminal or illegal activities, trespassing, vandalism, or theft
- Non-consensual sexual content, nudity, or intimate images
- Harassment, bullying, hate speech, threats, or humiliation
- Passwords, OTPs, financial details, home addresses, or private data
- Alcohol poisoning, drugs, or substance abuse
- Secretly recording people without consent
- Coercive dares that trap players with no comfortable way to skip
Keep every challenge concise, punchy, memorable, and easy to understand in 1-2 sentences.`;

export interface GenerateChallengeRequest {
  type: CircleChallengeType;
  intensity: CircleIntensity;
  category?: string;
  customHostPrompt?: string;
  specialEvent?: CircleSpecialEvent | null;
  playerNames?: string[];
  previousChallenges?: string[];
  fallbackPool?: StructuredChallengeCandidate[];
}

export interface GenerateChallengeResult {
  challenge: StructuredChallengeCandidate;
  source: 'ai' | 'fallback';
  latencyMs: number;
  model: string;
}

export async function generateSafeCircleChallenge(
  req: GenerateChallengeRequest
): Promise<GenerateChallengeResult> {
  const started = Date.now();
  const pool = req.fallbackPool && req.fallbackPool.length > 0
    ? req.fallbackPool
    : BUILTIN_FALLBACK_CHALLENGES;

  // Reject unsafe custom host prompts immediately and return a safe fallback
  if (req.customHostPrompt && !isChallengeTextSafe(req.customHostPrompt)) {
    return {
      challenge: pickFallbackChallenge(
        { type: req.type, intensity: req.intensity, avoidTexts: req.previousChallenges },
        pool
      ),
      source: 'fallback',
      latencyMs: Date.now() - started,
      model: GEMINI_MODEL,
    };
  }

  const client = getAiClient();
  if (!client) {
    return {
      challenge: pickFallbackChallenge(
        { type: req.type, intensity: req.intensity, avoidTexts: req.previousChallenges },
        pool
      ),
      source: 'fallback',
      latencyMs: Date.now() - started,
      model: GEMINI_MODEL,
    };
  }

  const avoidList = (req.previousChallenges || []).slice(-12);
  const promptParts = [
    `Generate ONE original HushDrop ${req.type.replace('_', ' ')} challenge.`,
    `Intensity level: ${req.intensity}.`,
    req.category ? `Preferred category: ${req.category}.` : 'Category: pick a fun category like Funny, Friendship, Confessions, Relationships, Social Media, or Chaotic.',
    req.specialEvent ? `Special event modifier: ${req.specialEvent.replace('_', ' ')}. Make the challenge fit this twist.` : '',
    req.playerNames && req.playerNames.length > 0 ? `Players in the circle: ${req.playerNames.slice(0, 12).join(', ')}. (Optional flavor only.)` : '',
    req.customHostPrompt ? `Host custom theme request (follow ONLY if completely safe): "${req.customHostPrompt.slice(0, 160)}"` : '',
    avoidList.length > 0 ? `Do NOT repeat or closely paraphrase any of these previous prompts:\n- ${avoidList.join('\n- ')}` : '',
    'Respond strictly with valid JSON matching the schema.',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await withTimeout(
      client.interactions.create({
        model: GEMINI_MODEL,
        input: promptParts,
        system_instruction: SYSTEM_SAFETY_INSTRUCTION,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CHALLENGE_SCHEMA,
        },
        store: false,
      }),
      AI_TIMEOUT_MS
    );

    const rawText = interaction.output_text || '';
    const parsed = JSON.parse(rawText);
    const validated = validateChallengePayload(parsed);
    if (validated) {
      return {
        challenge: validated,
        source: 'ai',
        latencyMs: Date.now() - started,
        model: GEMINI_MODEL,
      };
    }
  } catch {
    // Fall through cleanly to safe curated challenge pool
  }

  return {
    challenge: pickFallbackChallenge(
      { type: req.type, intensity: req.intensity, avoidTexts: req.previousChallenges },
      pool
    ),
    source: 'fallback',
    latencyMs: Date.now() - started,
    model: GEMINI_MODEL,
  };
}

const FALLBACK_REPLY_IDEAS = [
  'Okay wait, now you actually have to drop a hint 👀',
  'Honestly? I wasn’t expecting that one today.',
  'Appreciate you being real with me 💜',
  'Respect the boldness, mysterious stranger.',
];

export async function generateReplySuggestions(
  messageContent: string
): Promise<{ suggestions: string[]; source: 'ai' | 'fallback'; latencyMs: number }> {
  const started = Date.now();
  const clean = messageContent.trim().slice(0, 500);
  if (!clean) {
    return { suggestions: FALLBACK_REPLY_IDEAS, source: 'fallback', latencyMs: 0 };
  }

  const client = getAiClient();
  if (!client) {
    return { suggestions: FALLBACK_REPLY_IDEAS, source: 'fallback', latencyMs: Date.now() - started };
  }

  try {
    const interaction = await withTimeout(
      client.interactions.create({
        model: GEMINI_MODEL,
        input: `Someone sent this anonymous message to a HushDrop user:\n"${clean}"\n\nWrite 3 short, witty, friendly, safe reply options (each under 120 characters) suitable for posting on an Instagram or WhatsApp story card.`,
        system_instruction:
          'You help HushDrop users reply playfully and kindly to anonymous messages. Never encourage harassment, bullying, threats, or sharing private info.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: REPLY_SUGGESTIONS_SCHEMA,
        },
        store: false,
      }),
      AI_TIMEOUT_MS
    );

    const parsed = JSON.parse(interaction.output_text || '{}') as { suggestions?: unknown };
    if (Array.isArray(parsed.suggestions)) {
      const safe = parsed.suggestions
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim().slice(0, 140))
        .filter((s) => s.length >= 2 && isChallengeTextSafe(s))
        .slice(0, 4);
      if (safe.length > 0) {
        return { suggestions: safe, source: 'ai', latencyMs: Date.now() - started };
      }
    }
  } catch {
    // Graceful fallback below
  }

  return { suggestions: FALLBACK_REPLY_IDEAS, source: 'fallback', latencyMs: Date.now() - started };
}
