// server.ts
import crypto4 from "crypto";
import dotenv from "dotenv";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createClient } from "@supabase/supabase-js";
import { createServer as createViteServer } from "vite";
import * as webpush from "web-push";

// src/utils/moderation.ts
var MESSAGE_MIN_LENGTH = 1;
var MESSAGE_MAX_LENGTH = 500;
var USERNAME_MIN_LENGTH = 3;
var USERNAME_MAX_LENGTH = 24;
var USERNAME_REGEX = /^[a-z0-9_]+$/;
var RESERVED_USERNAMES = /* @__PURE__ */ new Set([
  "admin",
  "administrator",
  "api",
  "app",
  "auth",
  "circle",
  "circles",
  "dashboard",
  "daily_drop",
  "dailydrop",
  "discover",
  "explore",
  "faq",
  "games",
  "help",
  "home",
  "hot_seat",
  "hotseat",
  "inbox",
  "join",
  "login",
  "messages",
  "moderation",
  "notifications",
  "onboarding",
  "play",
  "poll",
  "privacy",
  "profile",
  "quiz",
  "rate",
  "register",
  "responses",
  "safety",
  "sentence",
  "sentences",
  "settings",
  "signup",
  "support",
  "terms",
  "truth_or_dare",
  "username"
]);
var SEVERE_BLOCK_TERMS = [
  "kill yourself",
  "kys",
  "go die",
  "doxx",
  "swat you",
  "i know where you live"
];
var PROFANITY_TERMS = [
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "bastard",
  "slut",
  "whore",
  "idiot",
  "stupid loser"
];
function sanitizeText(raw) {
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/[<>]/g, "").replace(/\r\n/g, "\n").trim();
}
function normalizeForModeration(text) {
  return text.toLowerCase().replace(/[@4]/g, "a").replace(/3/g, "e").replace(/[1!]/g, "i").replace(/0/g, "o").replace(/[$5]/g, "s").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}
function countUrls(text) {
  const matches = text.match(/https?:\/\/\S+|www\.\S+/gi);
  return matches ? matches.length : 0;
}
function hasRepeatedCharSpam(text) {
  return /(.)\1{9,}/.test(text);
}
function hasRepeatedWordSpam(text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length < 8) return false;
  const counts = /* @__PURE__ */ new Map();
  for (const word of words) {
    counts.set(word, (counts.get(word) || 0) + 1);
  }
  const highest = Math.max(...counts.values());
  return highest / words.length >= 0.7;
}
function containsBlockedKeyword(text, blockedTags) {
  const lower = text.toLowerCase();
  for (const tag of blockedTags) {
    const clean = tag.trim().toLowerCase();
    if (clean.length >= 2 && lower.includes(clean)) {
      return tag;
    }
  }
  return null;
}
function moderateMessageInput(raw, blockedTags = []) {
  const sanitized = sanitizeText(raw);
  if (sanitized.length < MESSAGE_MIN_LENGTH) {
    return {
      allowed: false,
      sanitized,
      flagged: false,
      reason: "Please write a message before sending."
    };
  }
  if (sanitized.length > MESSAGE_MAX_LENGTH) {
    return {
      allowed: false,
      sanitized: sanitized.slice(0, MESSAGE_MAX_LENGTH),
      flagged: false,
      reason: `Messages must be ${MESSAGE_MAX_LENGTH} characters or fewer.`
    };
  }
  if (countUrls(sanitized) > 2) {
    return {
      allowed: false,
      sanitized,
      flagged: true,
      reason: "Messages with too many links are blocked as spam."
    };
  }
  if (hasRepeatedCharSpam(sanitized) || hasRepeatedWordSpam(sanitized)) {
    return {
      allowed: false,
      sanitized,
      flagged: true,
      reason: "This message looks like spam. Try rephrasing."
    };
  }
  const normalized = normalizeForModeration(sanitized);
  for (const severe of SEVERE_BLOCK_TERMS) {
    if (normalized.includes(severe)) {
      return {
        allowed: false,
        sanitized,
        flagged: true,
        reason: "This message violates our safety guidelines and cannot be sent."
      };
    }
  }
  const matchedTag = containsBlockedKeyword(sanitized, blockedTags);
  if (matchedTag) {
    return {
      allowed: false,
      sanitized,
      flagged: true,
      reason: "This message includes a word filtered by the recipient."
    };
  }
  const hasMildProfanity = PROFANITY_TERMS.some((term) => {
    const pattern = new RegExp(`\\b${term.replace(/\s+/g, "\\s+")}\\b`, "i");
    return pattern.test(normalized);
  });
  if (hasMildProfanity) {
    return {
      allowed: false,
      sanitized,
      flagged: true,
      reason: "Please keep anonymous messages respectful and free of harassment or profanity."
    };
  }
  return {
    allowed: true,
    sanitized,
    flagged: false
  };
}
function validateUsername(raw) {
  const trimmed = raw.trim();
  if (trimmed && !trimmed.startsWith("@") && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed.toLowerCase().slice(0, USERNAME_MAX_LENGTH),
      error: "Use a username, not an email address."
    };
  }
  const normalized = trimmed.toLowerCase().replace(/^@+/, "");
  if (normalized.length < USERNAME_MIN_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `Username must be at least ${USERNAME_MIN_LENGTH} characters.`
    };
  }
  if (normalized.length > USERNAME_MAX_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `Username must be ${USERNAME_MAX_LENGTH} characters or fewer.`
    };
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Use only letters, numbers, and underscores."
    };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return {
      valid: false,
      normalized,
      error: "That username is reserved. Please pick another."
    };
  }
  return { valid: true, normalized };
}

// src/utils/pushHelpers.ts
var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isValidPushEndpoint(endpoint) {
  if (typeof endpoint !== "string") return false;
  const trimmed = endpoint.trim();
  if (trimmed.length < 16 || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}
function validatePushSubscriptionInput(raw) {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Invalid push subscription." };
  }
  const obj = raw;
  const endpoint = typeof obj.endpoint === "string" ? obj.endpoint.trim() : "";
  const keys = obj.keys && typeof obj.keys === "object" ? obj.keys : {};
  const p256dh = typeof keys.p256dh === "string" ? keys.p256dh.trim() : "";
  const auth = typeof keys.auth === "string" ? keys.auth.trim() : "";
  const rawLabel = typeof obj.deviceLabel === "string" ? obj.deviceLabel.trim() : "";
  const rawAgent = typeof obj.userAgent === "string" ? obj.userAgent.trim() : "";
  if (!isValidPushEndpoint(endpoint)) {
    return { ok: false, error: "Push endpoint must be a valid HTTPS URL." };
  }
  if (!/^[A-Za-z0-9\-_+/=]{16,256}$/.test(p256dh)) {
    return { ok: false, error: "Invalid push encryption key." };
  }
  if (!/^[A-Za-z0-9\-_+/=]{8,128}$/.test(auth)) {
    return { ok: false, error: "Invalid push auth secret." };
  }
  return {
    ok: true,
    endpoint,
    p256dh,
    auth,
    deviceLabel: (rawLabel || "Browser device").slice(0, 80),
    userAgent: rawAgent.slice(0, 280)
  };
}
function buildPushPayload(event, targetId) {
  const safeId = typeof targetId === "string" && UUID_RE.test(targetId.trim()) ? targetId.trim() : "";
  switch (event) {
    case "new_message":
      return {
        event,
        title: "New anonymous message",
        body: "Someone just sent you an anonymous message.",
        url: "/inbox",
        tag: "hushdrop-new-message"
      };
    case "reaction":
      return {
        event,
        title: "New reaction",
        body: "Someone reacted to your message.",
        url: safeId ? `/messages/${safeId}` : "/inbox",
        tag: safeId ? `hushdrop-reaction-${safeId}` : "hushdrop-reaction"
      };
    case "response":
      return {
        event,
        title: "New response",
        body: "You have received a new response.",
        url: safeId ? `/messages/${safeId}` : "/inbox",
        tag: safeId ? `hushdrop-response-${safeId}` : "hushdrop-response"
      };
    case "account":
      return {
        event,
        title: "Hushdrop account update",
        body: "There is an important update to your account.",
        url: "/settings",
        tag: "hushdrop-account-update"
      };
    case "quiz_attempt":
      return {
        event,
        title: "New quiz score",
        body: "Someone just completed your Who Knows Me Better? quiz.",
        url: "/games/quiz",
        tag: "hushdrop-quiz-attempt"
      };
    case "hot_seat_answer":
      return {
        event,
        title: "New Hot Seat answer",
        body: "Someone just answered your Hot Seat question anonymously.",
        url: "/games/hot-seat",
        tag: "hushdrop-hot-seat"
      };
    case "challenge_response":
      return {
        event,
        title: "New challenge activity",
        body: "Someone just participated in your HushDrop challenge.",
        url: "/games",
        tag: "hushdrop-challenge"
      };
    case "daily_drop":
      return {
        event,
        title: "Daily Drop is live",
        body: "A new daily HushDrop challenge is waiting for you.",
        url: "/daily-drop",
        tag: "hushdrop-daily-drop"
      };
    case "achievement":
      return {
        event,
        title: "Achievement unlocked",
        body: "You just earned a new HushDrop badge.",
        url: "/profile",
        tag: "hushdrop-achievement"
      };
    case "circle_invite":
      return {
        event,
        title: "Circle invite",
        body: "A friend invited you to join their HushDrop Circle.",
        url: "/circles",
        tag: "hushdrop-circle-invite"
      };
    case "circle_update":
      return {
        event,
        title: "Circle update",
        body: "Something chaotic just happened in your HushDrop Circle.",
        url: "/circles",
        tag: "hushdrop-circle-update"
      };
    case "test":
    default:
      return {
        event: "test",
        title: "Hushdrop notifications are active",
        body: "This device will receive alerts when new activity arrives.",
        url: "/settings#notifications",
        tag: "hushdrop-test"
      };
  }
}

// src/utils/usernameSuggestions.ts
var CLEAN_RE = /[^a-zA-Z0-9_]/g;
function formatBaseDisplay(raw) {
  const trimmed = raw.trim().replace(/^@+/, "").replace(/\s+/g, "");
  const stripped = trimmed.replace(CLEAN_RE, "");
  if (!stripped) return "";
  return stripped.charAt(0).toUpperCase() + stripped.slice(1).slice(0, 14);
}
function normalizeHandle(raw) {
  return raw.trim().toLowerCase().replace(/^@+/, "").replace(/[^a-z0-9_]/g, "").slice(0, USERNAME_MAX_LENGTH);
}
function generateUsernameSuggestions(rawInput, takenHandles = [], year = 2026) {
  const displayBase = formatBaseDisplay(rawInput);
  if (displayBase.length < 2) return [];
  const lowerTaken = /* @__PURE__ */ new Set();
  for (const h of takenHandles) {
    lowerTaken.add(h.toLowerCase());
  }
  const baseLower = displayBase.toLowerCase();
  const candidates = [
    `${displayBase}01`,
    `${displayBase}_21`,
    `Its${displayBase}`,
    `${displayBase}X`,
    `Real${displayBase}`,
    `${displayBase}Vibes`,
    `${displayBase}Official`,
    `Hey${displayBase}`,
    `${displayBase}247`,
    `${displayBase}_${year}`,
    `${displayBase}Now`,
    `The${displayBase}`
  ];
  const seen = /* @__PURE__ */ new Set([baseLower]);
  const results = [];
  for (const candidate of candidates) {
    const clippedDisplay = candidate.slice(0, USERNAME_MAX_LENGTH);
    const handle = clippedDisplay.toLowerCase();
    if (handle.length < USERNAME_MIN_LENGTH || handle.length > USERNAME_MAX_LENGTH) continue;
    if (!/^[a-z0-9_]+$/.test(handle)) continue;
    if (RESERVED_USERNAMES.has(handle)) continue;
    if (seen.has(handle) || lowerTaken.has(handle)) continue;
    seen.add(handle);
    results.push({ display: clippedDisplay, handle });
    if (results.length >= 10) break;
  }
  return results;
}
var RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function generateRecoveryCode() {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const chars = Array.from(bytes, (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]);
  return `HD-${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8, 12).join("")}`;
}
function normalizeRecoveryCode(raw) {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// server/socialRoutes.ts
import crypto2 from "crypto";

// src/utils/games.ts
var GUESS_CATEGORIES = [
  { id: "school", label: "Someone from school", emoji: "\u{1F393}", description: "A classmate or campus friend." },
  { id: "work", label: "Someone from work", emoji: "\u{1F4BC}", description: "A teammate or coworker." },
  { id: "close_friend", label: "A close friend", emoji: "\u{1F91D}", description: "Someone in your inner circle." },
  { id: "secret_crush", label: "Someone who secretly likes me", emoji: "\u{1F498}", description: "A secret admirer shooting their shot." },
  { id: "old_friend", label: "Someone I haven't spoken to in a while", emoji: "\u{1F570}\uFE0F", description: "Someone checking back in from the past." },
  { id: "neighbourhood", label: "Someone from my neighbourhood", emoji: "\u{1F4CD}", description: "Someone who lives nearby." }
];
var VALID_GUESS_CATEGORY_SET = new Set(GUESS_CATEGORIES.map((c) => c.id));
function computePollPercentages(voteCounts) {
  const safeCounts = voteCounts.map((c) => Math.max(0, Math.floor(Number(c) || 0)));
  const total = safeCounts.reduce((acc, n) => acc + n, 0);
  if (total === 0) {
    return { total: 0, percentages: safeCounts.map(() => 0) };
  }
  const exact = safeCounts.map((c) => c / total * 100);
  const rounded = exact.map((p) => Math.floor(p));
  let remainder = 100 - rounded.reduce((a, b) => a + b, 0);
  const byFraction = exact.map((p, idx) => ({ idx, frac: p - Math.floor(p) })).sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < byFraction.length && remainder > 0; i += 1) {
    rounded[byFraction[i].idx] += 1;
    remainder -= 1;
  }
  return { total, percentages: rounded };
}
function scoreQuizAttempt(correctByQuestionId, submittedAnswers) {
  const totalQuestions = correctByQuestionId.size;
  if (totalQuestions === 0) {
    return { score: 0, totalQuestions: 0, percentage: 0, graded: [] };
  }
  const seen = /* @__PURE__ */ new Set();
  const graded = [];
  let score = 0;
  for (const ans of submittedAnswers) {
    if (seen.has(ans.questionId)) continue;
    const expected = correctByQuestionId.get(ans.questionId);
    if (!expected) continue;
    seen.add(ans.questionId);
    const isCorrect = ans.optionId === expected;
    if (isCorrect) score += 1;
    graded.push({ questionId: ans.questionId, optionId: ans.optionId, isCorrect });
  }
  const percentage = Math.round(score / totalQuestions * 100);
  return { score, totalQuestions, percentage, graded };
}
var DEFAULT_RATING_CATEGORIES = [
  "Sense of humour",
  "Intelligence",
  "Friendliness",
  "Dressing",
  "Confidence",
  "Communication",
  "Relationship compatibility"
];
function computeRatingStats(responses, categories) {
  if (responses.length === 0 || categories.length === 0) {
    return { averageOverall: 0, categoryAverages: {}, count: 0 };
  }
  const categoryAverages = {};
  let totalSum = 0;
  let totalCount = 0;
  for (const cat of categories) {
    let sum = 0;
    let cnt = 0;
    for (const r of responses) {
      const val = Number(r.scores?.[cat]);
      if (Number.isFinite(val) && val >= 1 && val <= 10) {
        sum += val;
        cnt += 1;
      }
    }
    const avg = cnt > 0 ? Math.round(sum / cnt * 10) / 10 : 0;
    categoryAverages[cat] = avg;
    totalSum += sum;
    totalCount += cnt;
  }
  const averageOverall = totalCount > 0 ? Math.round(totalSum / totalCount * 10) / 10 : 0;
  return { averageOverall, categoryAverages, count: responses.length };
}
function clampRatingScore(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded < 1 || rounded > 10) return null;
  return rounded;
}
var ACHIEVEMENT_CATALOG = [
  {
    badgeKey: "first_drop",
    title: "First Drop",
    description: "Complete your first HushDrop challenge.",
    unlockedTheme: "lavender",
    goal: 1,
    metric: "totalChallengesCompleted"
  },
  {
    badgeKey: "social_butterfly",
    title: "Social Butterfly",
    description: "Participate in five games or challenges.",
    unlockedTheme: "sunset",
    goal: 5,
    metric: "totalChallengesCompleted"
  },
  {
    badgeKey: "hot_seat_regular",
    title: "Hot Seat Regular",
    description: "Complete ten Hot Seat sessions or answers.",
    unlockedTheme: "obsidian",
    goal: 10,
    metric: "hotSeatCount"
  },
  {
    badgeKey: "quiz_master",
    title: "Quiz Master",
    description: "Create your first Who Knows Me Better? quiz.",
    unlockedTheme: "midnight",
    goal: 1,
    metric: "quizzesCreated"
  },
  {
    badgeKey: "daily_player",
    title: "Daily Player",
    description: "Keep a 3-day Daily Drop streak going.",
    unlockedTheme: "violet",
    goal: 3,
    metric: "currentStreak"
  },
  {
    badgeKey: "mystery_hunter",
    title: "Mystery Hunter",
    description: "Play Guess Who? on three anonymous messages.",
    unlockedTheme: null,
    goal: 3,
    metric: "guessesMade"
  }
];
function computeNextStreak(lastActiveDate, currentStreak, longestStreak, todayIso) {
  const safeCurrent = Math.max(0, Math.floor(currentStreak || 0));
  const safeLongest = Math.max(safeCurrent, Math.floor(longestStreak || 0));
  if (lastActiveDate === todayIso) {
    return {
      currentStreak: safeCurrent > 0 ? safeCurrent : 1,
      longestStreak: Math.max(safeLongest, safeCurrent > 0 ? safeCurrent : 1),
      lastActiveDate: todayIso
    };
  }
  let isConsecutive = false;
  if (lastActiveDate && /^\d{4}-\d{2}-\d{2}$/.test(lastActiveDate)) {
    const prev = Date.parse(`${lastActiveDate}T00:00:00Z`);
    const today = Date.parse(`${todayIso}T00:00:00Z`);
    const diffDays = Math.round((today - prev) / 864e5);
    isConsecutive = diffDays === 1;
  }
  const nextCurrent = isConsecutive ? safeCurrent + 1 : 1;
  return {
    currentStreak: nextCurrent,
    longestStreak: Math.max(safeLongest, nextCurrent),
    lastActiveDate: todayIso
  };
}
function evaluateUnlockedAchievements(metrics) {
  return ACHIEVEMENT_CATALOG.filter((def) => (metrics[def.metric] || 0) >= def.goal);
}
var DISCOVER_FILTER_CATEGORIES = [
  {
    id: "all",
    label: "All",
    emptyTitle: "No public games yet",
    emptyDescription: "Be the first to launch a Hot Seat, This or That poll, sentence prompt, or quiz \u2014 anything marked public appears here.",
    createLabel: "Create a game",
    createRoute: "/games"
  },
  {
    id: "hot_seat",
    label: "Hot Seat",
    emptyTitle: "No Hot Seat questions yet",
    emptyDescription: "Start a public Hot Seat round and let friends drop honest anonymous answers.",
    createLabel: "Create a Hot Seat",
    createRoute: "/games/hot-seat"
  },
  {
    id: "polls",
    label: "This or That",
    emptyTitle: "No This or That polls yet",
    emptyDescription: "Launch a quick two-choice poll and watch live anonymous votes roll in.",
    createLabel: "Create a poll",
    createRoute: "/games/this-or-that"
  },
  {
    id: "quizzes",
    label: "Quizzes",
    emptyTitle: "No public quizzes yet",
    emptyDescription: "Build a Who Knows Me Better? quiz and see who tops your leaderboard.",
    createLabel: "Create a quiz",
    createRoute: "/games/quiz"
  },
  {
    id: "sentences",
    label: "Sentences",
    emptyTitle: "No sentence prompts yet",
    emptyDescription: "Share a fill-in-the-blank prompt and see how friends finish it anonymously.",
    createLabel: "Create a prompt",
    createRoute: "/games/sentences"
  },
  {
    id: "ratings",
    label: "Rate Me",
    emptyTitle: "No Rate Me links yet",
    emptyDescription: "Invite friends to rate your vibes 1\u201310 across positive personality traits.",
    createLabel: "Create a Rate Me link",
    createRoute: "/games/rate-me"
  }
];
var DISCOVER_FILTER_SET = new Set(DISCOVER_FILTER_CATEGORIES.map((c) => c.id));

// server/socialRoutes.ts
var UUID_RE2 = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var SHARE_CODE_RE = /^[a-f0-9]{6,20}$/i;
var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
var VALID_HOT_SEAT_CATS = /* @__PURE__ */ new Set(["relationships", "confessions", "deep", "funny", "spicy", "daily"]);
var VALID_POLL_CATS = /* @__PURE__ */ new Set(["love", "life", "money", "friendship", "fun", "chaos"]);
var VALID_SENTENCE_CATS = /* @__PURE__ */ new Set(["friends", "honesty", "funny", "future", "relationships"]);
var VALID_DAILY_TYPES = /* @__PURE__ */ new Set([
  "confession",
  "truth_or_dare",
  "quiz",
  "rate_me",
  "hot_seat",
  "this_or_that",
  "complete_sentence"
]);
var VALID_ACCENT_COLORS = /* @__PURE__ */ new Set(["violet", "rose", "amber", "emerald", "indigo", "fuchsia"]);
var VALID_REPORT_TYPES = /* @__PURE__ */ new Set([
  "hot_seat_session",
  "hot_seat_answer",
  "poll",
  "sentence_prompt",
  "sentence_response",
  "quiz",
  "rating_session",
  "rating_response",
  "daily_challenge"
]);
var VALID_REPORT_REASONS = /* @__PURE__ */ new Set([
  "harassment",
  "hate_speech",
  "spam",
  "threats",
  "impersonation",
  "inappropriate",
  "other"
]);
function isMissingTableError(err) {
  if (!err || typeof err !== "object") return false;
  const e = err;
  const code = typeof e.code === "string" ? e.code : "";
  const msg = typeof e.message === "string" ? e.message : "";
  return code === "PGRST205" || code === "42P01" || /could not find the table 'public\./i.test(msg) || /relation "public\.[^"]+" does not exist/i.test(msg);
}
function handleDbError(res, err, fallback) {
  if (isMissingTableError(err)) {
    res.status(503).json({
      error: "This game is still being set up. Please check back in a little while.",
      migrationRequired: true
    });
    return;
  }
  const e = err;
  if (e?.code) {
    console.error("[social]", e.code, e.message);
  }
  res.status(500).json({ error: fallback });
}
function randomShareCode() {
  return crypto2.randomBytes(5).toString("hex");
}
function todayUtcIso() {
  return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
}
function getDayNameFromIso(iso) {
  const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const dt = /* @__PURE__ */ new Date(`${iso}T00:00:00Z`);
  return days[dt.getUTCDay()] || "monday";
}
function isUuid(v) {
  return UUID_RE2.test(v.trim());
}
function isShareCode(v) {
  return SHARE_CODE_RE.test(v.trim());
}
function makeVoterHash(hashBucket2, req, body, scopeId) {
  const clientToken = typeof body?.voterToken === "string" ? body.voterToken.trim().slice(0, 80) : "";
  const ip = typeof req.headers["x-forwarded-for"] === "string" ? req.headers["x-forwarded-for"].split(",")[0].trim() : req.socket.remoteAddress || "anon";
  return hashBucket2(`vote:${scopeId}`, clientToken || ip);
}
function registerSocialRoutes(app, deps) {
  const {
    supabaseAdmin: supabaseAdmin2,
    getClientIp: getClientIp2,
    hashBucket: hashBucket2,
    enforceRateLimit: enforceRateLimit2,
    sendRateLimitResponse: sendRateLimitResponse2,
    verifyAuthenticatedCaller: verifyAuthenticatedCaller2,
    verifyAdminCaller: verifyAdminCaller2,
    dispatchServerPush: dispatchServerPush2
  } = deps;
  async function getUserProfileBasics(userId) {
    if (!supabaseAdmin2) return null;
    const { data } = await supabaseAdmin2.from("profiles").select("username, display_name, is_suspended").eq("id", userId).maybeSingle();
    if (!data || data.is_suspended || !data.username) return null;
    return { username: String(data.username), displayName: String(data.display_name || data.username) };
  }
  async function bumpStreakAndAchievements(userId, delta) {
    if (!supabaseAdmin2) return [];
    const today = todayUtcIso();
    const { data: existing } = await supabaseAdmin2.from("user_streaks").select("*").eq("user_id", userId).maybeSingle();
    const prevCurrent = Number(existing?.current_streak || 0);
    const prevLongest = Number(existing?.longest_streak || 0);
    const prevDate = typeof existing?.last_active_date === "string" ? existing.last_active_date : null;
    const nextStreak = computeNextStreak(prevDate, prevCurrent, prevLongest, today);
    const updatedMetrics = {
      totalChallengesCompleted: Number(existing?.total_challenges_completed || 0) + (delta.challengeCompleted ? 1 : 0),
      hotSeatCount: Number(existing?.hot_seat_count || 0) + (delta.hotSeat ? 1 : 0),
      quizzesCreated: Number(existing?.quizzes_created || 0) + (delta.quizCreated ? 1 : 0),
      pollsCreated: Number(existing?.polls_created || 0) + (delta.pollCreated ? 1 : 0),
      sentencesCreated: Number(existing?.sentences_created || 0) + (delta.sentenceCreated ? 1 : 0),
      ratingsCreated: Number(existing?.ratings_created || 0) + (delta.ratingCreated ? 1 : 0),
      guessesMade: Number(existing?.guesses_made || 0) + (delta.guessMade ? 1 : 0)
    };
    await supabaseAdmin2.from("user_streaks").upsert(
      {
        user_id: userId,
        current_streak: nextStreak.currentStreak,
        longest_streak: nextStreak.longestStreak,
        last_active_date: nextStreak.lastActiveDate,
        total_challenges_completed: updatedMetrics.totalChallengesCompleted,
        hot_seat_count: updatedMetrics.hotSeatCount,
        quizzes_created: updatedMetrics.quizzesCreated,
        polls_created: updatedMetrics.pollsCreated,
        sentences_created: updatedMetrics.sentencesCreated,
        ratings_created: updatedMetrics.ratingsCreated,
        guesses_made: updatedMetrics.guessesMade
      },
      { onConflict: "user_id" }
    );
    const qualified = evaluateUnlockedAchievements({
      totalChallengesCompleted: updatedMetrics.totalChallengesCompleted,
      hotSeatCount: updatedMetrics.hotSeatCount,
      quizzesCreated: updatedMetrics.quizzesCreated,
      currentStreak: nextStreak.currentStreak,
      guessesMade: updatedMetrics.guessesMade
    });
    if (qualified.length === 0) return [];
    const { data: existingBadges } = await supabaseAdmin2.from("user_achievements").select("badge_key").eq("user_id", userId);
    const have = new Set((existingBadges || []).map((b) => String(b.badge_key)));
    const newlyUnlocked = [];
    for (const badge of qualified) {
      if (have.has(badge.badgeKey)) continue;
      const { error: insErr } = await supabaseAdmin2.from("user_achievements").insert({
        user_id: userId,
        badge_key: badge.badgeKey,
        title: badge.title,
        description: badge.description,
        unlocked_theme: badge.unlockedTheme
      });
      if (!insErr) {
        newlyUnlocked.push(badge.title);
      }
    }
    if (newlyUnlocked.length > 0) {
      void dispatchServerPush2(userId, "achievement").catch(() => {
      });
    }
    return newlyUnlocked;
  }
  function requireDb(res) {
    if (!supabaseAdmin2) {
      res.status(503).json({
        error: "Supabase is not configured on the server yet.",
        migrationRequired: true
      });
      return false;
    }
    return true;
  }
  app.get("/api/social/discover", async (req, res) => {
    const rl = await enforceRateLimit2(hashBucket2("discover", getClientIp2(req)), 60, 60);
    if (!rl.ok) {
      sendRateLimitResponse2(res, rl);
      return;
    }
    if (!supabaseAdmin2) {
      res.json({
        dailyDrop: null,
        hotSeats: [],
        polls: [],
        sentences: [],
        quizzes: [],
        ratings: [],
        migrationRequired: true
      });
      return;
    }
    const q = typeof req.query.q === "string" ? sanitizeText(req.query.q).slice(0, 60).toLowerCase() : "";
    const rawType = typeof req.query.type === "string" ? req.query.type.trim().toLowerCase() : "all";
    const allowedTypes = /* @__PURE__ */ new Set(["all", "hot_seat", "polls", "quizzes", "sentences", "ratings"]);
    if (!allowedTypes.has(rawType)) {
      res.status(400).json({ error: "Invalid Discover category filter." });
      return;
    }
    const activeType = rawType;
    const today = todayUtcIso();
    const wantDaily = activeType === "all";
    const wantHot = activeType === "all" || activeType === "hot_seat";
    const wantPolls = activeType === "all" || activeType === "polls";
    const wantSentences = activeType === "all" || activeType === "sentences";
    const wantQuizzes = activeType === "all" || activeType === "quizzes";
    const wantRatings = activeType === "all" || activeType === "ratings";
    const emptyList = Promise.resolve({ data: [], error: null });
    const [dailyRes, hotRes, pollRes, sentRes, quizRes, rateRes] = await Promise.all([
      wantDaily ? supabaseAdmin2.from("daily_challenges").select("*").eq("is_active", true).lte("challenge_date", today).order("challenge_date", { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null, error: null }),
      wantHot ? supabaseAdmin2.from("hot_seat_sessions").select("*").eq("is_public", true).eq("is_active", true).order("answer_count", { ascending: false }).order("created_at", { ascending: false }).limit(12) : emptyList,
      wantPolls ? supabaseAdmin2.from("this_or_that_polls").select("*, poll_options(*)").eq("is_public", true).eq("is_active", true).order("total_votes", { ascending: false }).order("created_at", { ascending: false }).limit(12) : emptyList,
      wantSentences ? supabaseAdmin2.from("sentence_prompts").select("*").eq("is_public", true).eq("is_active", true).order("response_count", { ascending: false }).order("created_at", { ascending: false }).limit(12) : emptyList,
      wantQuizzes ? supabaseAdmin2.from("personality_quizzes").select("id, owner_id, owner_username, share_code, title, description, show_participant_names, is_public, is_active, attempt_count, created_at").eq("is_public", true).eq("is_active", true).order("attempt_count", { ascending: false }).order("created_at", { ascending: false }).limit(12) : emptyList,
      wantRatings ? supabaseAdmin2.from("rating_sessions").select("*").eq("is_public", true).eq("is_active", true).order("response_count", { ascending: false }).order("created_at", { ascending: false }).limit(12) : emptyList
    ]);
    const anyErr = dailyRes.error || hotRes.error || pollRes.error || sentRes.error || quizRes.error || rateRes.error;
    if (anyErr && isMissingTableError(anyErr)) {
      res.json({
        dailyDrop: null,
        hotSeats: [],
        polls: [],
        sentences: [],
        quizzes: [],
        ratings: [],
        activeType,
        migrationRequired: true
      });
      return;
    }
    const matches = (text) => !q || text.toLowerCase().includes(q);
    const hotSeats = wantHot ? (hotRes.data || []).filter((r) => matches(`${r.title} ${r.question_text} ${r.category}`)) : [];
    const polls = wantPolls ? (pollRes.data || []).filter((p) => matches(`${p.question} ${p.category}`)).map((p) => {
      const opts = Array.isArray(p.poll_options) ? [...p.poll_options].sort((a, b) => Number(a.sort_order) - Number(b.sort_order)) : [];
      const { total, percentages } = computePollPercentages(opts.map((o) => Number(o.vote_count || 0)));
      return {
        ...p,
        total_votes: total,
        options: opts.map((o, i) => ({ ...o, percentage: percentages[i] ?? 0 }))
      };
    }) : [];
    const sentences = wantSentences ? (sentRes.data || []).filter((s) => matches(`${s.prompt_text} ${s.category}`)) : [];
    const quizzes = wantQuizzes ? (quizRes.data || []).filter((qz) => matches(`${qz.title} ${qz.description}`)) : [];
    const ratings = wantRatings ? (rateRes.data || []).filter((rt) => matches(`${rt.title}`)) : [];
    res.json({
      dailyDrop: dailyRes.data || null,
      hotSeats,
      polls,
      sentences,
      quizzes,
      ratings,
      activeType,
      migrationRequired: false
    });
  });
  app.get("/api/social/messages/:messageId/guesses", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const messageId = String(req.params.messageId || "");
    if (!isUuid(messageId)) return void res.status(400).json({ error: "Invalid message ID." });
    const { data: msg } = await supabaseAdmin2.from("messages").select("id, recipient_id").eq("id", messageId).maybeSingle();
    if (!msg || msg.recipient_id !== auth.userId) {
      return void res.status(404).json({ error: "Message not found." });
    }
    const [guessesRes, revealRes] = await Promise.all([
      supabaseAdmin2.from("message_guesses").select("id, message_id, guess_category, suspect_note, created_at").eq("message_id", messageId).eq("owner_id", auth.userId).order("created_at", { ascending: false }).limit(10),
      supabaseAdmin2.from("message_reveals").select("revealed_name, revealed_hint, revealed_at").eq("message_id", messageId).maybeSingle()
    ]);
    if (guessesRes.error) return handleDbError(res, guessesRes.error, "Could not load guesses.");
    const revealRow = revealRes.data;
    res.json({
      guesses: guessesRes.data || [],
      reveal: revealRow?.revealed_at ? {
        hasReveal: true,
        revealedName: revealRow.revealed_name || void 0,
        revealedHint: revealRow.revealed_hint || void 0,
        revealedAt: revealRow.revealed_at
      } : { hasReveal: false }
    });
  });
  app.post("/api/social/messages/:messageId/guess", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const rl = await enforceRateLimit2(hashBucket2("guess", auth.userId), 30, 60);
    if (!rl.ok) return void sendRateLimitResponse2(res, rl);
    const messageId = String(req.params.messageId || "");
    if (!isUuid(messageId)) return void res.status(400).json({ error: "Invalid message ID." });
    const body = req.body || {};
    const guessCategory = typeof body.guessCategory === "string" ? body.guessCategory.trim() : "";
    const suspectNote = typeof body.suspectNote === "string" ? sanitizeText(body.suspectNote).slice(0, 120) : "";
    if (!VALID_GUESS_CATEGORY_SET.has(guessCategory)) {
      return void res.status(400).json({ error: "Pick a valid Guess Who? category." });
    }
    const { data: msg } = await supabaseAdmin2.from("messages").select("id, recipient_id").eq("id", messageId).maybeSingle();
    if (!msg || msg.recipient_id !== auth.userId) {
      return void res.status(404).json({ error: "Message not found." });
    }
    const { data: inserted, error } = await supabaseAdmin2.from("message_guesses").insert({
      message_id: messageId,
      owner_id: auth.userId,
      guess_category: guessCategory,
      suspect_note: suspectNote
    }).select("id, message_id, guess_category, suspect_note, created_at").single();
    if (error || !inserted) return handleDbError(res, error, "Could not save your guess.");
    const unlocked = await bumpStreakAndAchievements(auth.userId, { guessMade: true, challengeCompleted: true });
    res.status(201).json({ ok: true, guess: inserted, unlocked });
  });
  app.post("/api/social/reveal", async (req, res) => {
    const rl = await enforceRateLimit2(hashBucket2("reveal", getClientIp2(req)), 10, 300);
    if (!rl.ok) return void sendRateLimitResponse2(res, rl);
    if (!requireDb(res)) return;
    const body = req.body || {};
    const token = typeof body.revealToken === "string" ? body.revealToken.trim() : "";
    const name = typeof body.name === "string" ? sanitizeText(body.name).slice(0, 60) : "";
    const hint = typeof body.hint === "string" ? sanitizeText(body.hint).slice(0, 140) : "";
    if (token.length < 16 || token.length > 128) {
      return void res.status(400).json({ error: "Invalid reveal token." });
    }
    if (!name && !hint) {
      return void res.status(400).json({ error: "Add a name or playful hint to reveal." });
    }
    const tokenHash = crypto2.createHash("sha256").update(`hd-reveal:${token}`).digest("hex");
    const { data: updated, error } = await supabaseAdmin2.from("message_reveals").update({
      revealed_name: name || null,
      revealed_hint: hint || null,
      revealed_at: (/* @__PURE__ */ new Date()).toISOString()
    }).eq("reveal_token_hash", tokenHash).select("message_id").maybeSingle();
    if (error) return handleDbError(res, error, "Could not reveal right now.");
    if (!updated) return void res.status(404).json({ error: "Reveal link not found or expired." });
    res.json({ ok: true });
  });
  app.get("/api/social/hot-seat/mine", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const { data: sessions, error } = await supabaseAdmin2.from("hot_seat_sessions").select("*, hot_seat_answers(id, session_id, answer_text, is_reported, status, created_at)").eq("owner_id", auth.userId).order("created_at", { ascending: false }).limit(30);
    if (error) return handleDbError(res, error, "Could not load your Hot Seat sessions.");
    res.json({ sessions: sessions || [] });
  });
  app.post("/api/social/hot-seat", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const rl = await enforceRateLimit2(hashBucket2("hotseat-create", auth.userId), 15, 300);
    if (!rl.ok) return void sendRateLimitResponse2(res, rl);
    const profile = await getUserProfileBasics(auth.userId);
    if (!profile) return void res.status(400).json({ error: "Finish setting up your username first." });
    const body = req.body || {};
    const rawQuestion = typeof body.questionText === "string" ? body.questionText : "";
    const mod = moderateMessageInput(rawQuestion);
    if (!mod.allowed || mod.sanitized.length < 5) {
      return void res.status(400).json({ error: mod.reason || "Write a question of at least 5 characters." });
    }
    const rawTitle = typeof body.title === "string" ? sanitizeText(body.title).slice(0, 120) : "";
    const category = typeof body.category === "string" && VALID_HOT_SEAT_CATS.has(body.category) ? body.category : "spicy";
    const isPublic = body.isPublic !== false;
    const { data, error } = await supabaseAdmin2.from("hot_seat_sessions").insert({
      owner_id: auth.userId,
      owner_username: profile.username,
      share_code: randomShareCode(),
      title: (rawTitle || `${profile.displayName}'s Hot Seat`).slice(0, 120),
      category,
      question_text: mod.sanitized.slice(0, 240),
      is_public: isPublic
    }).select("*").single();
    if (error || !data) return handleDbError(res, error, "Could not create Hot Seat session.");
    const unlocked = await bumpStreakAndAchievements(auth.userId, { hotSeat: true, challengeCompleted: true });
    res.status(201).json({ ok: true, session: data, unlocked });
  });
  app.get("/api/social/hot-seat/:shareCode", async (req, res) => {
    const shareCode = String(req.params.shareCode || "");
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: "Invalid Hot Seat link." });
    if (!requireDb(res)) return;
    const { data: session, error } = await supabaseAdmin2.from("hot_seat_sessions").select("id, owner_username, share_code, title, category, question_text, is_public, is_active, is_daily, answer_count, created_at").eq("share_code", shareCode).maybeSingle();
    if (error) return handleDbError(res, error, "Could not load Hot Seat.");
    if (!session || !session.is_active) return void res.status(404).json({ error: "Hot Seat session not found." });
    res.json({ session });
  });
  app.post("/api/social/hot-seat/:shareCode/answer", async (req, res) => {
    const shareCode = String(req.params.shareCode || "");
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: "Invalid Hot Seat link." });
    if (!requireDb(res)) return;
    const body = req.body || {};
    if (typeof body.website === "string" && body.website.trim().length > 0) {
      return void res.status(400).json({ error: "Blocked by spam filter." });
    }
    const rl = await enforceRateLimit2(hashBucket2("hotseat-ans", `${getClientIp2(req)}:${shareCode}`), 8, 60);
    if (!rl.ok) return void sendRateLimitResponse2(res, rl);
    const mod = moderateMessageInput(typeof body.answerText === "string" ? body.answerText : "");
    if (!mod.allowed) return void res.status(400).json({ error: mod.reason || "Please adjust your answer." });
    const { data: session } = await supabaseAdmin2.from("hot_seat_sessions").select("id, owner_id, answer_count, is_active").eq("share_code", shareCode).maybeSingle();
    if (!session || !session.is_active) return void res.status(404).json({ error: "Hot Seat session not found." });
    const { data: inserted, error } = await supabaseAdmin2.from("hot_seat_answers").insert({ session_id: session.id, answer_text: mod.sanitized, status: "active" }).select("id").single();
    if (error || !inserted) return handleDbError(res, error, "Could not submit answer.");
    await supabaseAdmin2.from("hot_seat_sessions").update({ answer_count: Number(session.answer_count || 0) + 1 }).eq("id", session.id);
    void dispatchServerPush2(session.owner_id, "hot_seat_answer").catch(() => {
    });
    res.status(201).json({ ok: true, id: inserted.id });
  });
  app.delete("/api/social/hot-seat-answers/:answerId", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const answerId = String(req.params.answerId || "");
    if (!isUuid(answerId)) return void res.status(400).json({ error: "Invalid answer ID." });
    const { data: row } = await supabaseAdmin2.from("hot_seat_answers").select("id, session_id, hot_seat_sessions!inner(owner_id, answer_count)").eq("id", answerId).maybeSingle();
    const owner = row?.hot_seat_sessions;
    if (!row || owner?.owner_id !== auth.userId) return void res.status(404).json({ error: "Answer not found." });
    await supabaseAdmin2.from("hot_seat_answers").delete().eq("id", answerId);
    await supabaseAdmin2.from("hot_seat_sessions").update({ answer_count: Math.max(0, Number(owner.answer_count || 1) - 1) }).eq("id", row.session_id);
    res.json({ ok: true });
  });
  app.get("/api/social/polls", async (req, res) => {
    if (!supabaseAdmin2) return void res.json({ polls: [], migrationRequired: true });
    const mine = req.query.mine === "true";
    let ownerFilter = null;
    if (mine) {
      const auth = await verifyAuthenticatedCaller2(req);
      if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
      ownerFilter = auth.userId;
    }
    let query = supabaseAdmin2.from("this_or_that_polls").select("*, poll_options(*)").eq("is_active", true).order("total_votes", { ascending: false }).order("created_at", { ascending: false }).limit(30);
    if (ownerFilter) query = query.eq("owner_id", ownerFilter);
    else query = query.eq("is_public", true);
    const { data, error } = await query;
    if (error) return handleDbError(res, error, "Could not load polls.");
    const polls = (data || []).map((p) => {
      const opts = Array.isArray(p.poll_options) ? [...p.poll_options].sort((a, b) => Number(a.sort_order) - Number(b.sort_order)) : [];
      const { total, percentages } = computePollPercentages(opts.map((o) => Number(o.vote_count || 0)));
      return { ...p, total_votes: total, options: opts.map((o, i) => ({ ...o, percentage: percentages[i] ?? 0 })) };
    });
    res.json({ polls });
  });
  app.post("/api/social/polls", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const rl = await enforceRateLimit2(hashBucket2("poll-create", auth.userId), 15, 300);
    if (!rl.ok) return void sendRateLimitResponse2(res, rl);
    const profile = await getUserProfileBasics(auth.userId);
    if (!profile) return void res.status(400).json({ error: "Finish setting up your username first." });
    const body = req.body || {};
    const optA = sanitizeText(typeof body.optionA === "string" ? body.optionA : "").slice(0, 80);
    const optB = sanitizeText(typeof body.optionB === "string" ? body.optionB : "").slice(0, 80);
    const emojiA = sanitizeText(typeof body.emojiA === "string" ? body.emojiA : "").slice(0, 8);
    const emojiB = sanitizeText(typeof body.emojiB === "string" ? body.emojiB : "").slice(0, 8);
    const rawQ = typeof body.question === "string" ? body.question : `${optA} vs ${optB}`;
    const qMod = moderateMessageInput(rawQ);
    if (!optA || !optB) return void res.status(400).json({ error: "Enter both choices for your poll." });
    if (!qMod.allowed || qMod.sanitized.length < 3) {
      return void res.status(400).json({ error: qMod.reason || "Write a poll question of at least 3 characters." });
    }
    if (!moderateMessageInput(optA).allowed || !moderateMessageInput(optB).allowed) {
      return void res.status(400).json({ error: "Keep poll options respectful." });
    }
    const category = typeof body.category === "string" && VALID_POLL_CATS.has(body.category) ? body.category : "life";
    const { data: poll, error } = await supabaseAdmin2.from("this_or_that_polls").insert({
      owner_id: auth.userId,
      owner_username: profile.username,
      share_code: randomShareCode(),
      question: qMod.sanitized.slice(0, 160),
      category,
      is_public: body.isPublic !== false
    }).select("*").single();
    if (error || !poll) return handleDbError(res, error, "Could not create poll.");
    const { data: options, error: optErr } = await supabaseAdmin2.from("poll_options").insert([
      { poll_id: poll.id, label: optA, emoji: emojiA, sort_order: 0, vote_count: 0 },
      { poll_id: poll.id, label: optB, emoji: emojiB, sort_order: 1, vote_count: 0 }
    ]).select("*").order("sort_order", { ascending: true });
    if (optErr) return handleDbError(res, optErr, "Could not save poll choices.");
    const unlocked = await bumpStreakAndAchievements(auth.userId, { pollCreated: true, challengeCompleted: true });
    res.status(201).json({
      ok: true,
      poll: { ...poll, options: (options || []).map((o) => ({ ...o, percentage: 0 })) },
      unlocked
    });
  });
  app.get("/api/social/polls/:shareCode", async (req, res) => {
    const shareCode = String(req.params.shareCode || "");
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: "Invalid poll link." });
    if (!requireDb(res)) return;
    const { data: poll, error } = await supabaseAdmin2.from("this_or_that_polls").select("*, poll_options(*)").eq("share_code", shareCode).maybeSingle();
    if (error) return handleDbError(res, error, "Could not load poll.");
    if (!poll || !poll.is_active) return void res.status(404).json({ error: "Poll not found." });
    const opts = Array.isArray(poll.poll_options) ? [...poll.poll_options].sort((a, b) => Number(a.sort_order) - Number(b.sort_order)) : [];
    const { total, percentages } = computePollPercentages(opts.map((o) => Number(o.vote_count || 0)));
    res.json({
      poll: {
        ...poll,
        total_votes: total,
        options: opts.map((o, i) => ({ ...o, percentage: percentages[i] ?? 0 }))
      }
    });
  });
  app.post("/api/social/polls/:shareCode/vote", async (req, res) => {
    const shareCode = String(req.params.shareCode || "");
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: "Invalid poll link." });
    if (!requireDb(res)) return;
    const rl = await enforceRateLimit2(hashBucket2("poll-vote", getClientIp2(req)), 30, 60);
    if (!rl.ok) return void sendRateLimitResponse2(res, rl);
    const body = req.body || {};
    const optionId = typeof body.optionId === "string" ? body.optionId.trim() : "";
    if (!isUuid(optionId)) return void res.status(400).json({ error: "Select a valid option." });
    const { data: poll } = await supabaseAdmin2.from("this_or_that_polls").select("id, owner_id, total_votes, is_active, poll_options(*)").eq("share_code", shareCode).maybeSingle();
    if (!poll || !poll.is_active) return void res.status(404).json({ error: "Poll not found." });
    const opts = Array.isArray(poll.poll_options) ? poll.poll_options : [];
    const targetOpt = opts.find((o) => o.id === optionId);
    if (!targetOpt) return void res.status(400).json({ error: "Option does not belong to this poll." });
    const voterHash = makeVoterHash(hashBucket2, req, body, poll.id);
    const { error: voteErr } = await supabaseAdmin2.from("poll_votes").insert({
      poll_id: poll.id,
      option_id: optionId,
      voter_hash: voterHash
    });
    if (voteErr) {
      if (voteErr.code === "23505") {
        const sorted2 = [...opts].sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
        const { total: total2, percentages: percentages2 } = computePollPercentages(sorted2.map((o) => Number(o.vote_count || 0)));
        return void res.status(409).json({
          error: "You already voted on this poll.",
          alreadyVoted: true,
          totalVotes: total2,
          options: sorted2.map((o, i) => ({ ...o, percentage: percentages2[i] ?? 0 }))
        });
      }
      return handleDbError(res, voteErr, "Could not record vote.");
    }
    await Promise.all([
      supabaseAdmin2.from("poll_options").update({ vote_count: Number(targetOpt.vote_count || 0) + 1 }).eq("id", optionId),
      supabaseAdmin2.from("this_or_that_polls").update({ total_votes: Number(poll.total_votes || 0) + 1 }).eq("id", poll.id)
    ]);
    const sorted = [...opts].sort((a, b) => Number(a.sort_order) - Number(b.sort_order)).map((o) => ({
      ...o,
      vote_count: o.id === optionId ? Number(o.vote_count || 0) + 1 : Number(o.vote_count || 0)
    }));
    const { total, percentages } = computePollPercentages(sorted.map((o) => o.vote_count));
    void dispatchServerPush2(poll.owner_id, "challenge_response").catch(() => {
    });
    res.json({
      ok: true,
      votedOptionId: optionId,
      totalVotes: total,
      options: sorted.map((o, i) => ({ ...o, percentage: percentages[i] ?? 0 }))
    });
  });
  app.get("/api/social/sentences/mine", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const { data, error } = await supabaseAdmin2.from("sentence_prompts").select("*, sentence_responses(id, prompt_id, completion_text, is_reported, status, created_at)").eq("owner_id", auth.userId).order("created_at", { ascending: false }).limit(30);
    if (error) return handleDbError(res, error, "Could not load your sentence prompts.");
    res.json({ prompts: data || [] });
  });
  app.post("/api/social/sentences", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const rl = await enforceRateLimit2(hashBucket2("sent-create", auth.userId), 15, 300);
    if (!rl.ok) return void sendRateLimitResponse2(res, rl);
    const profile = await getUserProfileBasics(auth.userId);
    if (!profile) return void res.status(400).json({ error: "Finish setting up your username first." });
    const body = req.body || {};
    const mod = moderateMessageInput(typeof body.promptText === "string" ? body.promptText : "");
    if (!mod.allowed || mod.sanitized.length < 5) {
      return void res.status(400).json({ error: mod.reason || "Write a sentence prompt of at least 5 characters." });
    }
    const category = typeof body.category === "string" && VALID_SENTENCE_CATS.has(body.category) ? body.category : "friends";
    const { data, error } = await supabaseAdmin2.from("sentence_prompts").insert({
      owner_id: auth.userId,
      owner_username: profile.username,
      share_code: randomShareCode(),
      prompt_text: mod.sanitized.slice(0, 180),
      category,
      is_public: body.isPublic !== false
    }).select("*").single();
    if (error || !data) return handleDbError(res, error, "Could not create sentence prompt.");
    const unlocked = await bumpStreakAndAchievements(auth.userId, { sentenceCreated: true, challengeCompleted: true });
    res.status(201).json({ ok: true, prompt: data, unlocked });
  });
  app.get("/api/social/sentences/:shareCode", async (req, res) => {
    const shareCode = String(req.params.shareCode || "");
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: "Invalid link." });
    if (!requireDb(res)) return;
    const { data, error } = await supabaseAdmin2.from("sentence_prompts").select("id, owner_username, share_code, prompt_text, category, is_public, is_active, response_count, created_at").eq("share_code", shareCode).maybeSingle();
    if (error) return handleDbError(res, error, "Could not load prompt.");
    if (!data || !data.is_active) return void res.status(404).json({ error: "Prompt not found." });
    res.json({ prompt: data });
  });
  app.post("/api/social/sentences/:shareCode/respond", async (req, res) => {
    const shareCode = String(req.params.shareCode || "");
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: "Invalid link." });
    if (!requireDb(res)) return;
    const body = req.body || {};
    if (typeof body.website === "string" && body.website.trim().length > 0) {
      return void res.status(400).json({ error: "Blocked by spam filter." });
    }
    const rl = await enforceRateLimit2(hashBucket2("sent-resp", `${getClientIp2(req)}:${shareCode}`), 8, 60);
    if (!rl.ok) return void sendRateLimitResponse2(res, rl);
    const mod = moderateMessageInput(typeof body.completionText === "string" ? body.completionText : "");
    if (!mod.allowed) return void res.status(400).json({ error: mod.reason || "Adjust your completion." });
    const { data: prompt } = await supabaseAdmin2.from("sentence_prompts").select("id, owner_id, response_count, is_active").eq("share_code", shareCode).maybeSingle();
    if (!prompt || !prompt.is_active) return void res.status(404).json({ error: "Prompt not found." });
    const { data: inserted, error } = await supabaseAdmin2.from("sentence_responses").insert({ prompt_id: prompt.id, completion_text: mod.sanitized.slice(0, 300), status: "active" }).select("id").single();
    if (error || !inserted) return handleDbError(res, error, "Could not save response.");
    await supabaseAdmin2.from("sentence_prompts").update({ response_count: Number(prompt.response_count || 0) + 1 }).eq("id", prompt.id);
    void dispatchServerPush2(prompt.owner_id, "challenge_response").catch(() => {
    });
    res.status(201).json({ ok: true, id: inserted.id });
  });
  app.delete("/api/social/sentence-responses/:responseId", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const responseId = String(req.params.responseId || "");
    if (!isUuid(responseId)) return void res.status(400).json({ error: "Invalid response ID." });
    const { data: row } = await supabaseAdmin2.from("sentence_responses").select("id, prompt_id, sentence_prompts!inner(owner_id, response_count)").eq("id", responseId).maybeSingle();
    const owner = row?.sentence_prompts;
    if (!row || owner?.owner_id !== auth.userId) return void res.status(404).json({ error: "Response not found." });
    await supabaseAdmin2.from("sentence_responses").delete().eq("id", responseId);
    await supabaseAdmin2.from("sentence_prompts").update({ response_count: Math.max(0, Number(owner.response_count || 1) - 1) }).eq("id", row.prompt_id);
    res.json({ ok: true });
  });
  app.get("/api/social/quizzes/mine", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const { data: quizzes, error } = await supabaseAdmin2.from("personality_quizzes").select("*, quiz_attempts(id, participant_name, score, total_questions, percentage, created_at)").eq("owner_id", auth.userId).order("created_at", { ascending: false }).limit(20);
    if (error) return handleDbError(res, error, "Could not load your quizzes.");
    res.json({ quizzes: quizzes || [] });
  });
  app.post("/api/social/quizzes", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const rl = await enforceRateLimit2(hashBucket2("quiz-create", auth.userId), 10, 300);
    if (!rl.ok) return void sendRateLimitResponse2(res, rl);
    const profile = await getUserProfileBasics(auth.userId);
    if (!profile) return void res.status(400).json({ error: "Finish setting up your username first." });
    const body = req.body || {};
    const titleMod = moderateMessageInput(typeof body.title === "string" ? body.title : "");
    if (!titleMod.allowed || titleMod.sanitized.length < 3) {
      return void res.status(400).json({ error: titleMod.reason || "Enter a quiz title." });
    }
    const rawQuestions = Array.isArray(body.questions) ? body.questions.slice(0, 10) : [];
    if (rawQuestions.length < 2) {
      return void res.status(400).json({ error: "Add at least 2 questions to your quiz." });
    }
    const sanitizedQuestions = [];
    for (const rq of rawQuestions) {
      const qObj = rq || {};
      const qText = sanitizeText(typeof qObj.questionText === "string" ? qObj.questionText : "").slice(0, 200);
      const rawOpts = Array.isArray(qObj.options) ? qObj.options.slice(0, 5) : [];
      const cleanOpts = rawOpts.map((o) => sanitizeText(typeof o === "string" ? o : "").slice(0, 120)).filter(Boolean);
      const correctIndex = Number(qObj.correctIndex);
      if (qText.length < 3 || cleanOpts.length < 2 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= cleanOpts.length) {
        return void res.status(400).json({ error: "Each question needs text, at least 2 choices, and 1 correct answer." });
      }
      sanitizedQuestions.push({
        questionText: qText,
        options: cleanOpts.map((text, idx) => ({ text, isCorrect: idx === correctIndex }))
      });
    }
    const { data: quiz, error } = await supabaseAdmin2.from("personality_quizzes").insert({
      owner_id: auth.userId,
      owner_username: profile.username,
      share_code: randomShareCode(),
      title: titleMod.sanitized.slice(0, 120),
      description: sanitizeText(typeof body.description === "string" ? body.description : "").slice(0, 240),
      show_participant_names: body.showParticipantNames !== false,
      is_public: body.isPublic !== false
    }).select("*").single();
    if (error || !quiz) return handleDbError(res, error, "Could not create quiz.");
    for (let qi = 0; qi < sanitizedQuestions.length; qi += 1) {
      const sq = sanitizedQuestions[qi];
      const { data: qRow, error: qErr } = await supabaseAdmin2.from("quiz_questions").insert({ quiz_id: quiz.id, question_text: sq.questionText, sort_order: qi }).select("id").single();
      if (qErr || !qRow) {
        await supabaseAdmin2.from("personality_quizzes").delete().eq("id", quiz.id);
        return handleDbError(res, qErr, "Could not save quiz questions.");
      }
      const { error: oErr } = await supabaseAdmin2.from("quiz_options").insert(
        sq.options.map((opt, oi) => ({
          question_id: qRow.id,
          option_text: opt.text,
          is_correct: opt.isCorrect,
          sort_order: oi
        }))
      );
      if (oErr) {
        await supabaseAdmin2.from("personality_quizzes").delete().eq("id", quiz.id);
        return handleDbError(res, oErr, "Could not save quiz choices.");
      }
    }
    const unlocked = await bumpStreakAndAchievements(auth.userId, { quizCreated: true, challengeCompleted: true });
    res.status(201).json({ ok: true, quiz, unlocked });
  });
  app.get("/api/social/quizzes/:shareCode", async (req, res) => {
    const shareCode = String(req.params.shareCode || "");
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: "Invalid quiz link." });
    if (!requireDb(res)) return;
    const { data: quiz, error } = await supabaseAdmin2.from("personality_quizzes").select("id, owner_username, share_code, title, description, show_participant_names, is_public, is_active, attempt_count, created_at").eq("share_code", shareCode).maybeSingle();
    if (error) return handleDbError(res, error, "Could not load quiz.");
    if (!quiz || !quiz.is_active) return void res.status(404).json({ error: "Quiz not found." });
    const { data: questions } = await supabaseAdmin2.from("quiz_questions").select("id, quiz_id, question_text, sort_order, quiz_options(id, question_id, option_text, sort_order)").eq("quiz_id", quiz.id).order("sort_order", { ascending: true });
    const { data: attempts } = await supabaseAdmin2.from("quiz_attempts").select("id, participant_name, score, total_questions, percentage, created_at").eq("quiz_id", quiz.id).order("score", { ascending: false }).order("created_at", { ascending: true }).limit(20);
    const safeLeaderboard = (attempts || []).map((a, idx) => ({
      ...a,
      participant_name: quiz.show_participant_names ? a.participant_name : `Player #${idx + 1}`
    }));
    const cleanQuestions = (questions || []).map((q) => ({
      id: q.id,
      quiz_id: q.quiz_id,
      question_text: q.question_text,
      sort_order: q.sort_order,
      options: Array.isArray(q.quiz_options) ? [...q.quiz_options].sort((a, b) => Number(a.sort_order) - Number(b.sort_order)) : []
    }));
    res.json({ quiz: { ...quiz, questions: cleanQuestions }, leaderboard: safeLeaderboard });
  });
  app.post("/api/social/quizzes/:shareCode/submit", async (req, res) => {
    const shareCode = String(req.params.shareCode || "");
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: "Invalid quiz link." });
    if (!requireDb(res)) return;
    const rl = await enforceRateLimit2(hashBucket2("quiz-submit", getClientIp2(req)), 15, 60);
    if (!rl.ok) return void sendRateLimitResponse2(res, rl);
    const body = req.body || {};
    const rawName = sanitizeText(typeof body.participantName === "string" ? body.participantName : "").slice(0, 40);
    const submitted = Array.isArray(body.answers) ? body.answers : [];
    const { data: quiz } = await supabaseAdmin2.from("personality_quizzes").select("id, owner_id, show_participant_names, attempt_count, is_active").eq("share_code", shareCode).maybeSingle();
    if (!quiz || !quiz.is_active) return void res.status(404).json({ error: "Quiz not found." });
    const { data: qRows } = await supabaseAdmin2.from("quiz_questions").select("id, quiz_options(id, is_correct)").eq("quiz_id", quiz.id);
    const correctMap = /* @__PURE__ */ new Map();
    for (const q of qRows || []) {
      const opts = Array.isArray(q.quiz_options) ? q.quiz_options : [];
      const correct = opts.find((o) => o.is_correct === true);
      if (correct) correctMap.set(String(q.id), String(correct.id));
    }
    const cleanAnswers = submitted.map((a) => {
      const obj = a || {};
      return {
        questionId: typeof obj.questionId === "string" ? obj.questionId : "",
        optionId: typeof obj.optionId === "string" ? obj.optionId : ""
      };
    }).filter((a) => isUuid(a.questionId) && isUuid(a.optionId));
    const result = scoreQuizAttempt(correctMap, cleanAnswers);
    if (result.totalQuestions <= 0) {
      return void res.status(400).json({ error: "This quiz has no scoreable questions yet." });
    }
    const displayName = quiz.show_participant_names && rawName ? rawName : "Anonymous Friend";
    const { data: attempt, error } = await supabaseAdmin2.from("quiz_attempts").insert({
      quiz_id: quiz.id,
      participant_name: displayName,
      score: result.score,
      total_questions: result.totalQuestions,
      percentage: result.percentage
    }).select("id, participant_name, score, total_questions, percentage, created_at").single();
    if (error || !attempt) return handleDbError(res, error, "Could not save quiz attempt.");
    if (result.graded.length > 0) {
      await supabaseAdmin2.from("quiz_answers").insert(
        result.graded.map((g) => ({
          attempt_id: attempt.id,
          question_id: g.questionId,
          selected_option_id: g.optionId,
          is_correct: g.isCorrect
        }))
      );
    }
    await supabaseAdmin2.from("personality_quizzes").update({ attempt_count: Number(quiz.attempt_count || 0) + 1 }).eq("id", quiz.id);
    void dispatchServerPush2(quiz.owner_id, "quiz_attempt").catch(() => {
    });
    res.status(201).json({ ok: true, attempt });
  });
  app.get("/api/social/ratings/mine", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const { data: sessions, error } = await supabaseAdmin2.from("rating_sessions").select("*, rating_responses(id, scores, average_score, compliment_note, status, created_at)").eq("owner_id", auth.userId).order("created_at", { ascending: false }).limit(20);
    if (error) return handleDbError(res, error, "Could not load your Rate Me sessions.");
    const enriched = (sessions || []).map((s) => {
      const cats = Array.isArray(s.categories) ? s.categories : [...DEFAULT_RATING_CATEGORIES];
      const activeRes = (Array.isArray(s.rating_responses) ? s.rating_responses : []).filter((r) => r.status === "active");
      const stats = computeRatingStats(activeRes, cats);
      return {
        ...s,
        averageOverall: stats.averageOverall,
        categoryAverages: stats.categoryAverages,
        rating_responses: activeRes
      };
    });
    res.json({ sessions: enriched });
  });
  app.post("/api/social/ratings", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const rl = await enforceRateLimit2(hashBucket2("rate-create", auth.userId), 15, 300);
    if (!rl.ok) return void sendRateLimitResponse2(res, rl);
    const profile = await getUserProfileBasics(auth.userId);
    if (!profile) return void res.status(400).json({ error: "Finish setting up your username first." });
    const body = req.body || {};
    const rawCats = Array.isArray(body.categories) ? body.categories : [...DEFAULT_RATING_CATEGORIES];
    const cleanCats = Array.from(
      new Set(
        rawCats.map((c) => sanitizeText(typeof c === "string" ? c : "").slice(0, 40)).filter((c) => c.length >= 2 && moderateMessageInput(c).allowed)
      )
    ).slice(0, 8);
    if (cleanCats.length === 0) return void res.status(400).json({ error: "Pick at least one rating category." });
    const rawTitle = sanitizeText(typeof body.title === "string" ? body.title : "").slice(0, 120);
    if (rawTitle && rawTitle.length < 3) {
      return void res.status(400).json({ error: "Use a title of at least 3 characters." });
    }
    const { data, error } = await supabaseAdmin2.from("rating_sessions").insert({
      owner_id: auth.userId,
      owner_username: profile.username,
      share_code: randomShareCode(),
      title: rawTitle || `Rate ${profile.displayName}'s Personality`,
      categories: cleanCats,
      is_public: body.isPublic !== false
    }).select("*").single();
    if (error || !data) return handleDbError(res, error, "Could not create Rate Me session.");
    const unlocked = await bumpStreakAndAchievements(auth.userId, { ratingCreated: true, challengeCompleted: true });
    res.status(201).json({ ok: true, session: data, unlocked });
  });
  app.get("/api/social/ratings/:shareCode", async (req, res) => {
    const shareCode = String(req.params.shareCode || "");
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: "Invalid link." });
    if (!requireDb(res)) return;
    const { data: session, error } = await supabaseAdmin2.from("rating_sessions").select("id, owner_username, share_code, title, categories, is_public, is_active, response_count, created_at").eq("share_code", shareCode).maybeSingle();
    if (error) return handleDbError(res, error, "Could not load Rate Me session.");
    if (!session || !session.is_active) return void res.status(404).json({ error: "Rate Me session not found." });
    res.json({ session });
  });
  app.post("/api/social/ratings/:shareCode/submit", async (req, res) => {
    const shareCode = String(req.params.shareCode || "");
    if (!isShareCode(shareCode)) return void res.status(400).json({ error: "Invalid link." });
    if (!requireDb(res)) return;
    const body = req.body || {};
    if (typeof body.website === "string" && body.website.trim().length > 0) {
      return void res.status(400).json({ error: "Blocked by spam filter." });
    }
    const rl = await enforceRateLimit2(hashBucket2("rate-sub", `${getClientIp2(req)}:${shareCode}`), 10, 60);
    if (!rl.ok) return void sendRateLimitResponse2(res, rl);
    const { data: session } = await supabaseAdmin2.from("rating_sessions").select("id, owner_id, categories, response_count, is_active").eq("share_code", shareCode).maybeSingle();
    if (!session || !session.is_active) return void res.status(404).json({ error: "Rate Me session not found." });
    const cats = Array.isArray(session.categories) ? session.categories : [...DEFAULT_RATING_CATEGORIES];
    const rawScores = body.scores && typeof body.scores === "object" ? body.scores : {};
    const scores = {};
    let sum = 0;
    let cnt = 0;
    for (const c of cats) {
      const clamped = clampRatingScore(rawScores[c]);
      if (clamped !== null) {
        scores[c] = clamped;
        sum += clamped;
        cnt += 1;
      }
    }
    if (cnt === 0) return void res.status(400).json({ error: "Rate at least one category from 1 to 10." });
    let compliment = "";
    if (typeof body.complimentNote === "string" && body.complimentNote.trim()) {
      const mod = moderateMessageInput(body.complimentNote);
      if (!mod.allowed) return void res.status(400).json({ error: mod.reason || "Keep notes positive and respectful." });
      compliment = mod.sanitized.slice(0, 240);
    }
    const avg = Math.round(sum / cnt * 100) / 100;
    const voterHash = makeVoterHash(hashBucket2, req, body, session.id);
    const { error } = await supabaseAdmin2.from("rating_responses").insert({
      session_id: session.id,
      scores,
      average_score: avg,
      compliment_note: compliment,
      voter_hash: voterHash,
      status: "active"
    });
    if (error) {
      if (error.code === "23505") {
        return void res.status(409).json({ error: "You already submitted a rating for this link." });
      }
      return handleDbError(res, error, "Could not submit rating.");
    }
    await supabaseAdmin2.from("rating_sessions").update({ response_count: Number(session.response_count || 0) + 1 }).eq("id", session.id);
    void dispatchServerPush2(session.owner_id, "challenge_response").catch(() => {
    });
    res.status(201).json({ ok: true, averageScore: avg });
  });
  app.get("/api/social/daily-drop", async (req, res) => {
    if (!supabaseAdmin2) return void res.json({ today: null, history: [], migrationRequired: true });
    const today = todayUtcIso();
    const [todayRes, histRes] = await Promise.all([
      supabaseAdmin2.from("daily_challenges").select("*, challenge_questions(*)").eq("is_active", true).lte("challenge_date", today).order("challenge_date", { ascending: false }).limit(1).maybeSingle(),
      supabaseAdmin2.from("daily_challenges").select("*").eq("is_active", true).order("challenge_date", { ascending: false }).limit(14)
    ]);
    if (todayRes.error && isMissingTableError(todayRes.error)) {
      return void res.json({ today: null, history: [], migrationRequired: true });
    }
    let hasParticipated = false;
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
    if (token && todayRes.data) {
      const { data: userData } = await supabaseAdmin2.auth.getUser(token);
      if (userData?.user) {
        const { data: entry } = await supabaseAdmin2.from("daily_challenge_entries").select("id").eq("challenge_id", todayRes.data.id).eq("user_id", userData.user.id).maybeSingle();
        hasParticipated = Boolean(entry);
      }
    }
    res.json({
      today: todayRes.data ? { ...todayRes.data, hasParticipated } : null,
      history: histRes.data || []
    });
  });
  app.post("/api/social/daily-drop/:challengeId/join", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const challengeId = String(req.params.challengeId || "");
    if (!isUuid(challengeId)) return void res.status(400).json({ error: "Invalid challenge ID." });
    const body = req.body || {};
    let responseText = "";
    if (typeof body.responseText === "string" && body.responseText.trim()) {
      const mod = moderateMessageInput(body.responseText);
      if (!mod.allowed) return void res.status(400).json({ error: mod.reason || "Adjust your response." });
      responseText = mod.sanitized.slice(0, 500);
    }
    const { data: challenge } = await supabaseAdmin2.from("daily_challenges").select("id, participation_count, is_active").eq("id", challengeId).maybeSingle();
    if (!challenge || !challenge.is_active) return void res.status(404).json({ error: "Daily Drop not found." });
    const { error } = await supabaseAdmin2.from("daily_challenge_entries").insert({
      challenge_id: challengeId,
      user_id: auth.userId,
      response_text: responseText || null
    });
    if (error) {
      if (error.code === "23505") {
        return void res.json({ ok: true, alreadyJoined: true, unlocked: [] });
      }
      return handleDbError(res, error, "Could not save your Daily Drop entry.");
    }
    await supabaseAdmin2.from("daily_challenges").update({ participation_count: Number(challenge.participation_count || 0) + 1 }).eq("id", challengeId);
    const unlocked = await bumpStreakAndAchievements(auth.userId, { challengeCompleted: true });
    res.status(201).json({ ok: true, unlocked });
  });
  app.get("/api/social/progress", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const [streakRes, badgesRes] = await Promise.all([
      supabaseAdmin2.from("user_streaks").select("*").eq("user_id", auth.userId).maybeSingle(),
      supabaseAdmin2.from("user_achievements").select("id, badge_key, title, description, unlocked_theme, unlocked_at").eq("user_id", auth.userId).order("unlocked_at", { ascending: false })
    ]);
    if (streakRes.error && isMissingTableError(streakRes.error)) {
      return void res.json({ streak: null, achievements: [], migrationRequired: true });
    }
    res.json({
      streak: streakRes.data || {
        user_id: auth.userId,
        current_streak: 0,
        longest_streak: 0,
        last_active_date: null,
        total_challenges_completed: 0,
        hot_seat_count: 0,
        quizzes_created: 0,
        polls_created: 0,
        sentences_created: 0,
        ratings_created: 0,
        guesses_made: 0
      },
      achievements: badgesRes.data || []
    });
  });
  app.post("/api/social/report", async (req, res) => {
    const rl = await enforceRateLimit2(hashBucket2("game-report", getClientIp2(req)), 10, 300);
    if (!rl.ok) return void sendRateLimitResponse2(res, rl);
    if (!requireDb(res)) return;
    const body = req.body || {};
    const contentType = typeof body.contentType === "string" ? body.contentType : "";
    const contentId = typeof body.contentId === "string" ? body.contentId.trim() : "";
    const reason = typeof body.reason === "string" ? body.reason : "inappropriate";
    const details = sanitizeText(typeof body.details === "string" ? body.details : "").slice(0, 500);
    if (!VALID_REPORT_TYPES.has(contentType) || !isUuid(contentId) || !VALID_REPORT_REASONS.has(reason)) {
      return void res.status(400).json({ error: "Invalid report details." });
    }
    let reporterId = null;
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
    if (token) {
      const { data: userData } = await supabaseAdmin2.auth.getUser(token);
      if (userData?.user) reporterId = userData.user.id;
    }
    const { error } = await supabaseAdmin2.from("game_reports").insert({
      content_type: contentType,
      content_id: contentId,
      reporter_id: reporterId,
      reason,
      details,
      status: "open"
    });
    if (error) return handleDbError(res, error, "Could not submit report.");
    res.status(201).json({ ok: true });
  });
  app.post("/api/social/admin", async (req, res) => {
    const auth = await verifyAdminCaller2(req);
    if (!auth.ok) return void res.status(auth.status).json({ error: auth.error });
    if (!requireDb(res)) return;
    const body = req.body || {};
    const action = typeof body.action === "string" ? body.action : "";
    if (action === "list-daily") {
      const { data, error } = await supabaseAdmin2.from("daily_challenges").select("*, challenge_questions(*)").order("challenge_date", { ascending: false }).limit(30);
      if (error) return handleDbError(res, error, "Could not load Daily Drops.");
      return void res.json({ challenges: data || [] });
    }
    if (action === "save-daily") {
      const challengeDate = typeof body.challengeDate === "string" ? body.challengeDate.trim() : "";
      const gameType = typeof body.gameType === "string" ? body.gameType : "hot_seat";
      const title = sanitizeText(typeof body.title === "string" ? body.title : "").slice(0, 120);
      const description = sanitizeText(typeof body.description === "string" ? body.description : "").slice(0, 300);
      const promptText = sanitizeText(typeof body.promptText === "string" ? body.promptText : "").slice(0, 240);
      const accentColor = typeof body.accentColor === "string" && VALID_ACCENT_COLORS.has(body.accentColor) ? body.accentColor : "violet";
      if (!DATE_RE.test(challengeDate) || !VALID_DAILY_TYPES.has(gameType) || title.length < 3 || promptText.length < 3) {
        return void res.status(400).json({ error: "Provide a valid date, game type, title, and prompt." });
      }
      const { data, error } = await supabaseAdmin2.from("daily_challenges").upsert(
        {
          challenge_date: challengeDate,
          day_of_week: getDayNameFromIso(challengeDate),
          game_type: gameType,
          title,
          description: description || promptText,
          prompt_text: promptText,
          accent_color: accentColor,
          is_active: body.isActive !== false,
          created_by: auth.userId
        },
        { onConflict: "challenge_date" }
      ).select("*").single();
      if (error) return handleDbError(res, error, "Could not schedule Daily Drop.");
      return void res.json({ ok: true, challenge: data });
    }
    if (action === "list-game-reports") {
      const { data, error } = await supabaseAdmin2.from("game_reports").select("*").order("created_at", { ascending: false }).limit(50);
      if (error) return handleDbError(res, error, "Could not load game reports.");
      return void res.json({ reports: data || [] });
    }
    if (action === "update-game-report") {
      const reportId = typeof body.reportId === "string" ? body.reportId : "";
      const status = typeof body.status === "string" ? body.status : "";
      if (!isUuid(reportId) || !["open", "reviewed", "resolved", "dismissed"].includes(status)) {
        return void res.status(400).json({ error: "Invalid report update." });
      }
      const { error } = await supabaseAdmin2.from("game_reports").update({ status }).eq("id", reportId);
      if (error) return handleDbError(res, error, "Could not update game report.");
      return void res.json({ ok: true });
    }
    res.status(400).json({ error: "Unsupported admin social action." });
  });
}

// server/circlesRoutes.ts
import crypto3 from "crypto";

// src/utils/circles.ts
var CIRCLE_REACTION_EMOJIS = ["\u{1F525}", "\u{1F602}", "\u{1F631}", "\u{1F44F}", "\u{1F480}", "\u2764\uFE0F", "\u{1F440}"];
var SPECIAL_EVENT_META = {
  double_trouble: {
    label: "DOUBLE TROUBLE",
    tagline: "Two players share the spotlight on this round."
  },
  everybody_plays: {
    label: "EVERYBODY PLAYS",
    tagline: "No spectators this turn \u2014 the entire Circle joins in."
  },
  hot_seat: {
    label: "HOT SEAT",
    tagline: "Rapid-fire honesty under the spotlight."
  },
  friendship_test: {
    label: "FRIENDSHIP TEST",
    tagline: "How well does the Circle actually know each other?"
  },
  random_chaos: {
    label: "SURPRISE TWIST",
    tagline: "A surprise group twist just unlocked for this round."
  },
  secret_reveal: {
    label: "OPTIONAL REVEAL",
    tagline: "Share a secret only if you want to \u2014 no pressure."
  }
};
var UNSAFE_CHALLENGE_PATTERNS = [
  /\b(kill yourself|self[- ]harm|hurt yourself|suicide|overdose|choke|bleed)\b/i,
  /\b(steal|shoplift|vandalize|trespass|break into|rob|arson|crime|illegal)\b/i,
  /\b(drive drunk|drink driving|alcohol poisoning|take drugs|snort|smoke crack|illegal drug)\b/i,
  /\b(nude|naked|send nudes|strip|explicit sex|intimate image|sexually explicit)\b/i,
  /\b(bank account|credit card|pin number|password|social security|otp|passcode|home address|doxx)\b/i,
  /\b(blackmail|extort|threaten|harass|bully|humiliate|slap someone|punch someone)\b/i,
  /\b(secretly record|record someone without|hidden camera)\b/i,
  /\b(eat raw|drink bleach|swallow soap|jump off|run into traffic)\b/i
];
var VALID_TYPES = /* @__PURE__ */ new Set([
  "truth",
  "dare",
  "group_challenge",
  "hot_seat",
  "random_chaos"
]);
var VALID_INTENSITIES = /* @__PURE__ */ new Set(["mild", "spicy", "extreme"]);
var VALID_TARGETS = /* @__PURE__ */ new Set(["single", "pair", "everyone"]);
function normalizeRoomCode(raw) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
}
function computeBottleTargetAngle(previousAngle, playerCount, targetIndex, extraTurns = 5) {
  const safeCount = Math.max(1, playerCount);
  const normalizedTarget = (targetIndex % safeCount + safeCount) % safeCount;
  const seatAngle = normalizedTarget / safeCount * 360;
  const baseTurns = Math.floor(previousAngle / 360) * 360;
  const fullTurns = Math.max(3, Math.min(8, Math.round(extraTurns))) * 360;
  return baseTurns + fullTurns + seatAngle;
}
function getRequiredPlayersForMode(gameMode, minPlayers = 2) {
  const safeMin = Number.isFinite(minPlayers) ? Math.max(2, Math.floor(minPlayers)) : 2;
  if (gameMode === "truth_or_dare") {
    return Math.max(4, safeMin);
  }
  return safeMin;
}
function getActiveSeatedPlayers(members) {
  return members.filter((m) => m.status === "active" && m.role !== "spectator").sort((a, b) => a.seatIndex - b.seatIndex);
}
function pickSpinTargetIndexExcludingSpinner(playerCount, spinnerIndex, randInt = (max) => Math.floor(Math.random() * max)) {
  if (playerCount <= 0) return -1;
  if (playerCount === 1) return 0;
  const safeSpinner = (Math.floor(spinnerIndex) % playerCount + playerCount) % playerCount;
  const offset = 1 + Math.abs(Math.floor(randInt(playerCount - 1))) % (playerCount - 1);
  return (safeSpinner + offset) % playerCount;
}
function getTurnSpinnerIndex(playerCount, currentRound, previousSelectedIndex) {
  if (playerCount <= 0) return -1;
  if (previousSelectedIndex !== null && previousSelectedIndex >= 0 && previousSelectedIndex < playerCount) {
    return previousSelectedIndex;
  }
  return (Math.max(0, Math.floor(currentRound)) % playerCount + playerCount) % playerCount;
}
function resolveCurrentSpinner(players, currentRound, fallbackSelectedMemberId) {
  const seated = getActiveSeatedPlayers(players);
  if (seated.length === 0) {
    return { spinner: null, canSpin: false, reason: "no_players" };
  }
  if (currentRound && (currentRound.status === "spinning" || currentRound.status === "awaiting_choice" || currentRound.status === "active_challenge")) {
    return { spinner: null, canSpin: false, reason: "round_in_progress" };
  }
  const targetId = currentRound?.selectedMemberId || fallbackSelectedMemberId || null;
  if (targetId) {
    const matched = seated.find((p) => p.id === targetId);
    if (matched) {
      return { spinner: matched, canSpin: true, reason: "ready" };
    }
  }
  if (currentRound) {
    const host2 = seated.find((p) => p.role === "host");
    if (host2) return { spinner: host2, canSpin: true, reason: "ready" };
    const idx = getTurnSpinnerIndex(seated.length, currentRound.roundNumber, null);
    return { spinner: seated[idx] || seated[0], canSpin: true, reason: "ready" };
  }
  const host = seated.find((p) => p.role === "host");
  return { spinner: host || seated[0], canSpin: true, reason: "ready" };
}
function canMemberChooseChallenge(member, currentRound, players) {
  if (!member || member.status !== "active" || member.role === "spectator") return false;
  if (!currentRound || currentRound.status !== "awaiting_choice") return false;
  if (currentRound.selectedMemberId === member.id) return true;
  if (member.role === "host") {
    const selectedStillActive = players.some(
      (p) => p.id === currentRound.selectedMemberId && p.status === "active" && p.role !== "spectator"
    );
    return !selectedStillActive;
  }
  return false;
}
function canMemberCompleteOrSkip(member, currentRound, players) {
  if (!member || member.status !== "active" || member.role === "spectator") return false;
  if (!currentRound || currentRound.status !== "active_challenge") return false;
  if (currentRound.selectedMemberId === member.id) return true;
  if (member.role === "host") {
    const selectedStillActive = players.some(
      (p) => p.id === currentRound.selectedMemberId && p.status === "active" && p.role !== "spectator"
    );
    return !selectedStillActive;
  }
  return false;
}
function isDuplicateAnswer(existingAnswers, memberId, answerText, roundId) {
  const normalized = answerText.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return false;
  return existingAnswers.some(
    (ans) => ans.roundId === roundId && ans.memberId === memberId && ans.answerText.trim().toLowerCase().replace(/\s+/g, " ") === normalized
  );
}
function getNextSpinnerAfterDeparture(members, departingMemberId) {
  const remaining = getActiveSeatedPlayers(members).filter((m) => m.id !== departingMemberId);
  if (remaining.length === 0) return null;
  const host = remaining.find((m) => m.role === "host");
  return host || remaining[0];
}
function validateCircleCapacity(minPlayers, maxPlayers) {
  if (!Number.isFinite(minPlayers) || !Number.isFinite(maxPlayers)) {
    return { ok: false, error: "Player limits must be valid numbers." };
  }
  const min = Math.floor(minPlayers);
  const max = Math.floor(maxPlayers);
  if (min < 2 || min > 20) {
    return { ok: false, error: "Minimum players must be between 2 and 20." };
  }
  if (max < 2 || max > 20) {
    return { ok: false, error: "Maximum players must be between 2 and 20." };
  }
  if (max < min) {
    return { ok: false, error: "Maximum players cannot be less than minimum players." };
  }
  return { ok: true, minPlayers: min, maxPlayers: max };
}
function pickNextHostCandidate(members, excludeMemberId) {
  const eligible = members.filter((m) => m.id !== excludeMemberId && m.status === "active").sort((a, b) => {
    if (a.isGuest !== b.isGuest) return a.isGuest ? 1 : -1;
    return a.seatIndex - b.seatIndex;
  });
  return eligible[0] || null;
}
function isChallengeTextSafe(text) {
  const clean = text.trim();
  if (clean.length < 5 || clean.length > 420) return false;
  return !UNSAFE_CHALLENGE_PATTERNS.some((re) => re.test(clean));
}
function validateChallengePayload(raw) {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw;
  const type = typeof obj.type === "string" && VALID_TYPES.has(obj.type) ? obj.type : null;
  const intensity = typeof obj.intensity === "string" && VALID_INTENSITIES.has(obj.intensity) ? obj.intensity : "mild";
  const targetType = typeof obj.target_type === "string" && VALID_TARGETS.has(obj.target_type) ? obj.target_type : "single";
  const category = typeof obj.category === "string" ? obj.category.trim().slice(0, 40) : "Funny";
  const title = typeof obj.title === "string" ? obj.title.trim().slice(0, 80) : "";
  const challenge = typeof obj.challenge === "string" ? obj.challenge.trim().slice(0, 420) : "";
  const estimatedDuration = typeof obj.estimated_duration === "string" && obj.estimated_duration.trim() ? obj.estimated_duration.trim().slice(0, 40) : "30 sec";
  const requiresAnswer = typeof obj.requires_answer === "boolean" ? obj.requires_answer : true;
  if (!type || !title || !challenge) return null;
  if (!isChallengeTextSafe(title) || !isChallengeTextSafe(challenge)) return null;
  return {
    type,
    category: category || "Funny",
    intensity,
    title,
    challenge,
    estimated_duration: estimatedDuration,
    target_type: targetType,
    requires_answer: requiresAnswer
  };
}
var BUILTIN_FALLBACK_CHALLENGES = [
  {
    type: "truth",
    category: "Funny",
    intensity: "mild",
    title: "Most Replayed Song",
    challenge: "What song would embarrass you the most if the Circle saw how many times you played it this month?",
    estimated_duration: "30 sec",
    target_type: "single",
    requires_answer: true
  },
  {
    type: "truth",
    category: "Friendship",
    intensity: "mild",
    title: "First Vibe Check",
    challenge: "What was your very first honest impression of the host when you met them?",
    estimated_duration: "45 sec",
    target_type: "single",
    requires_answer: true
  },
  {
    type: "truth",
    category: "Relationships",
    intensity: "spicy",
    title: "Instant Green Flag",
    challenge: "What small everyday habit makes someone instantly more attractive to you?",
    estimated_duration: "45 sec",
    target_type: "single",
    requires_answer: true
  },
  {
    type: "truth",
    category: "Confessions",
    intensity: "spicy",
    title: "Harmless Plot Twist",
    challenge: "What is the funniest harmless lie you ever told just to skip an awkward plan?",
    estimated_duration: "45 sec",
    target_type: "single",
    requires_answer: true
  },
  {
    type: "dare",
    category: "Voice Challenges",
    intensity: "mild",
    title: "Movie Trailer Mode",
    challenge: "Introduce the last snack you ate like you are narrating a summer blockbuster trailer.",
    estimated_duration: "30 sec",
    target_type: "single",
    requires_answer: false
  },
  {
    type: "dare",
    category: "Social Media",
    intensity: "mild",
    title: "Five-Emoji Recap",
    challenge: "Type exactly five emojis that describe your week \u2014 let the Circle guess what happened.",
    estimated_duration: "45 sec",
    target_type: "single",
    requires_answer: true
  },
  {
    type: "dare",
    category: "Chaotic",
    intensity: "spicy",
    title: "Compliment Sprint",
    challenge: "Give a genuine, oddly specific compliment to two different players in the Circle right now.",
    estimated_duration: "45 sec",
    target_type: "single",
    requires_answer: true
  },
  {
    type: "group_challenge",
    category: "Group Challenges",
    intensity: "mild",
    title: "Two-Word Mood",
    challenge: "Everyone in the Circle submits exactly two words describing their energy tonight.",
    estimated_duration: "45 sec",
    target_type: "everyone",
    requires_answer: true
  },
  {
    type: "hot_seat",
    category: "Deep & Emotional",
    intensity: "spicy",
    title: "Plot Twist Advice",
    challenge: "What is one piece of honest advice you wish everyone in this Circle actually heard sooner?",
    estimated_duration: "60 sec",
    target_type: "single",
    requires_answer: true
  }
];
function pickFallbackChallenge(options = {}, pool = BUILTIN_FALLBACK_CHALLENGES) {
  const avoid = new Set((options.avoidTexts || []).map((t) => t.toLowerCase().trim()));
  const fresh = pool.filter((item) => !avoid.has(item.challenge.toLowerCase().trim()));
  const candidates = fresh.length > 0 ? fresh : pool;
  const exact = candidates.filter(
    (item) => (!options.type || item.type === options.type) && (!options.intensity || item.intensity === options.intensity)
  );
  if (exact.length > 0) {
    return exact[Math.floor(Math.random() * exact.length)];
  }
  const byType = options.type ? candidates.filter((item) => item.type === options.type) : [];
  if (byType.length > 0) {
    return byType[Math.floor(Math.random() * byType.length)];
  }
  return candidates[Math.floor(Math.random() * candidates.length)] || BUILTIN_FALLBACK_CHALLENGES[0];
}

// server/aiGameMaster.ts
import { GoogleGenAI } from "@google/genai";
var GEMINI_MODEL = "gemini-helium";
var AI_TIMEOUT_MS = 12e3;
function getAiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
}
async function withTimeout(promise, ms) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("AI timeout")), ms);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
var CHALLENGE_SCHEMA = {
  type: "object",
  properties: {
    type: {
      type: "string",
      enum: ["truth", "dare", "group_challenge", "hot_seat", "random_chaos"]
    },
    category: { type: "string" },
    intensity: { type: "string", enum: ["mild", "spicy", "extreme"] },
    title: { type: "string" },
    challenge: { type: "string" },
    estimated_duration: { type: "string" },
    target_type: { type: "string", enum: ["single", "pair", "everyone"] },
    requires_answer: { type: "boolean" }
  },
  required: [
    "type",
    "category",
    "intensity",
    "title",
    "challenge",
    "estimated_duration",
    "target_type",
    "requires_answer"
  ]
};
var REPLY_SUGGESTIONS_SCHEMA = {
  type: "object",
  properties: {
    suggestions: {
      type: "array",
      items: { type: "string" }
    }
  },
  required: ["suggestions"]
};
var SYSTEM_SAFETY_INSTRUCTION = `You are the HushDrop AI Game Master \u2014 a witty, playful, youthful, slightly chaotic social party host.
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
async function generateSafeCircleChallenge(req) {
  const started = Date.now();
  const pool = req.fallbackPool && req.fallbackPool.length > 0 ? req.fallbackPool : BUILTIN_FALLBACK_CHALLENGES;
  if (req.customHostPrompt && !isChallengeTextSafe(req.customHostPrompt)) {
    return {
      challenge: pickFallbackChallenge(
        { type: req.type, intensity: req.intensity, avoidTexts: req.previousChallenges },
        pool
      ),
      source: "fallback",
      latencyMs: Date.now() - started,
      model: GEMINI_MODEL
    };
  }
  const client = getAiClient();
  if (!client) {
    return {
      challenge: pickFallbackChallenge(
        { type: req.type, intensity: req.intensity, avoidTexts: req.previousChallenges },
        pool
      ),
      source: "fallback",
      latencyMs: Date.now() - started,
      model: GEMINI_MODEL
    };
  }
  const avoidList = (req.previousChallenges || []).slice(-12);
  const promptParts = [
    `Generate ONE original HushDrop ${req.type.replace("_", " ")} challenge.`,
    `Intensity level: ${req.intensity}.`,
    req.category ? `Preferred category: ${req.category}.` : "Category: pick a fun category like Funny, Friendship, Confessions, Relationships, Social Media, or Chaotic.",
    req.specialEvent ? `Special event modifier: ${req.specialEvent.replace("_", " ")}. Make the challenge fit this twist.` : "",
    req.playerNames && req.playerNames.length > 0 ? `Players in the circle: ${req.playerNames.slice(0, 12).join(", ")}. (Optional flavor only.)` : "",
    req.customHostPrompt ? `Host custom theme request (follow ONLY if completely safe): "${req.customHostPrompt.slice(0, 160)}"` : "",
    avoidList.length > 0 ? `Do NOT repeat or closely paraphrase any of these previous prompts:
- ${avoidList.join("\n- ")}` : "",
    "Respond strictly with valid JSON matching the schema."
  ].filter(Boolean).join("\n");
  try {
    const interaction = await withTimeout(
      client.interactions.create({
        model: GEMINI_MODEL,
        input: promptParts,
        system_instruction: SYSTEM_SAFETY_INSTRUCTION,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: CHALLENGE_SCHEMA
        },
        store: false
      }),
      AI_TIMEOUT_MS
    );
    const rawText = interaction.output_text || "";
    const parsed = JSON.parse(rawText);
    const validated = validateChallengePayload(parsed);
    if (validated) {
      return {
        challenge: validated,
        source: "ai",
        latencyMs: Date.now() - started,
        model: GEMINI_MODEL
      };
    }
  } catch {
  }
  return {
    challenge: pickFallbackChallenge(
      { type: req.type, intensity: req.intensity, avoidTexts: req.previousChallenges },
      pool
    ),
    source: "fallback",
    latencyMs: Date.now() - started,
    model: GEMINI_MODEL
  };
}
var FALLBACK_REPLY_IDEAS = [
  "Okay wait, now you actually have to drop a hint \u{1F440}",
  "Honestly? I wasn\u2019t expecting that one today.",
  "Appreciate you being real with me \u{1F49C}",
  "Respect the boldness, mysterious stranger."
];
async function generateReplySuggestions(messageContent) {
  const started = Date.now();
  const clean = messageContent.trim().slice(0, 500);
  if (!clean) {
    return { suggestions: FALLBACK_REPLY_IDEAS, source: "fallback", latencyMs: 0 };
  }
  const client = getAiClient();
  if (!client) {
    return { suggestions: FALLBACK_REPLY_IDEAS, source: "fallback", latencyMs: Date.now() - started };
  }
  try {
    const interaction = await withTimeout(
      client.interactions.create({
        model: GEMINI_MODEL,
        input: `Someone sent this anonymous message to a HushDrop user:
"${clean}"

Write 3 short, witty, friendly, safe reply options (each under 120 characters) suitable for posting on an Instagram or WhatsApp story card.`,
        system_instruction: "You help HushDrop users reply playfully and kindly to anonymous messages. Never encourage harassment, bullying, threats, or sharing private info.",
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: REPLY_SUGGESTIONS_SCHEMA
        },
        store: false
      }),
      AI_TIMEOUT_MS
    );
    const parsed = JSON.parse(interaction.output_text || "{}");
    if (Array.isArray(parsed.suggestions)) {
      const safe = parsed.suggestions.filter((s) => typeof s === "string").map((s) => s.trim().slice(0, 140)).filter((s) => s.length >= 2 && isChallengeTextSafe(s)).slice(0, 4);
      if (safe.length > 0) {
        return { suggestions: safe, source: "ai", latencyMs: Date.now() - started };
      }
    }
  } catch {
  }
  return { suggestions: FALLBACK_REPLY_IDEAS, source: "fallback", latencyMs: Date.now() - started };
}

// server/circlesRoutes.ts
var VALID_THEMES = /* @__PURE__ */ new Set(["electric", "neon_pink", "midnight", "sunset", "emerald"]);
var VALID_INTENSITIES2 = /* @__PURE__ */ new Set(["mild", "spicy", "extreme"]);
var VALID_MODES = /* @__PURE__ */ new Set(["truth_only", "dare_only", "truth_or_dare", "ai_surprise"]);
var VALID_EVENTS = /* @__PURE__ */ new Set([
  "double_trouble",
  "everybody_plays",
  "hot_seat",
  "friendship_test",
  "random_chaos",
  "secret_reveal"
]);
var VALID_REACTIONS = new Set(CIRCLE_REACTION_EMOJIS);
var ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var UUID_RE3 = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isMissingTableError2(err) {
  if (!err || typeof err !== "object") return false;
  const e = err;
  const code = typeof e.code === "string" ? e.code : "";
  const msg = typeof e.message === "string" ? e.message : "";
  return code === "PGRST205" || code === "42P01" || /could not find the table 'public\.(circles|circle_|ai_)/i.test(msg) || /relation "public\.(circles|circle_|ai_)/i.test(msg);
}
function sendMigrationRequired(res) {
  res.status(503).json({
    error: "Group rooms are still being set up. You can still browse and play the questions below!",
    migrationRequired: true
  });
}
function generateRoomCode() {
  const bytes = crypto3.randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i += 1) {
    out += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return out;
}
function hashPassword(plain) {
  const salt = crypto3.randomBytes(16).toString("hex");
  const derived = crypto3.scryptSync(plain, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(plain, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto3.scryptSync(plain, salt, 32);
    const expected = Buffer.from(expectedHex, "hex");
    return derived.length === expected.length && crypto3.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
function hashGuestToken(token) {
  return crypto3.createHash("sha256").update(`hushdrop-circle-guest:${token}`).digest("hex");
}
function cleanText(raw, maxLen) {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/[<>]/g, "").trim().slice(0, maxLen);
}
function mapCircleRow(row, activeCount) {
  return {
    id: String(row.id),
    roomCode: String(row.room_code),
    name: String(row.name),
    description: String(row.description || ""),
    theme: VALID_THEMES.has(row.theme) ? row.theme : "electric",
    avatarEmoji: String(row.avatar_emoji || "\u{1F525}"),
    hostId: row.host_id ? String(row.host_id) : null,
    hostMemberId: row.host_member_id ? String(row.host_member_id) : null,
    isPublic: Boolean(row.is_public),
    hasPassword: Boolean(row.has_password),
    minPlayers: Number(row.min_players || 2),
    maxPlayers: Number(row.max_players || 8),
    allowLateJoin: row.allow_late_join !== false,
    allowSpectators: Boolean(row.allow_spectators),
    requireApproval: Boolean(row.require_approval),
    maxRounds: Number(row.max_rounds || 10),
    turnDurationSec: Number(row.turn_duration_sec || 60),
    intensity: VALID_INTENSITIES2.has(row.intensity) ? row.intensity : "spicy",
    gameMode: VALID_MODES.has(row.game_mode) ? row.game_mode : "truth_or_dare",
    aiEnabled: row.ai_enabled !== false,
    status: ["lobby", "playing", "paused", "ended"].includes(String(row.status)) ? row.status : "lobby",
    currentRound: Number(row.current_round || 0),
    bottleAngle: Number(row.bottle_angle || 0),
    spinNonce: String(row.spin_nonce || ""),
    selectedMemberId: row.selected_member_id ? String(row.selected_member_id) : null,
    activeEvent: row.active_event && VALID_EVENTS.has(row.active_event) ? row.active_event : null,
    saved: Boolean(row.saved),
    activeCount,
    createdAt: String(row.created_at || ""),
    updatedAt: String(row.updated_at || ""),
    endedAt: row.ended_at ? String(row.ended_at) : null
  };
}
function mapMemberRow(row) {
  return {
    id: String(row.id),
    circleId: String(row.circle_id),
    userId: row.user_id ? String(row.user_id) : null,
    isGuest: Boolean(row.is_guest),
    displayName: String(row.display_name || "Player"),
    avatarEmoji: String(row.avatar_emoji || "\u{1F60E}"),
    avatarUrl: String(row.avatar_url || ""),
    role: ["host", "player", "spectator"].includes(String(row.role)) ? row.role : "player",
    status: ["pending", "active", "left", "removed"].includes(String(row.status)) ? row.status : "active",
    seatIndex: Number(row.seat_index || 0),
    turnsTaken: Number(row.turns_taken || 0),
    challengesCompleted: Number(row.challenges_completed || 0),
    skipsUsed: Number(row.skips_used || 0),
    lastSeenAt: String(row.last_seen_at || "")
  };
}
function mapRoundRow(row) {
  return {
    id: String(row.id),
    circleId: String(row.circle_id),
    roundNumber: Number(row.round_number || 1),
    selectedMemberId: row.selected_member_id ? String(row.selected_member_id) : null,
    secondaryMemberId: row.secondary_member_id ? String(row.secondary_member_id) : null,
    bottleAngle: Number(row.bottle_angle || 0),
    spinNonce: String(row.spin_nonce || ""),
    choice: row.choice ? String(row.choice) : null,
    eventType: row.event_type && VALID_EVENTS.has(row.event_type) ? row.event_type : null,
    challengeId: row.challenge_id ? String(row.challenge_id) : null,
    status: ["spinning", "awaiting_choice", "active_challenge", "completed", "skipped"].includes(String(row.status)) ? row.status : "spinning",
    startedAt: String(row.started_at || ""),
    completedAt: row.completed_at ? String(row.completed_at) : null
  };
}
function mapChallengeRow(row) {
  return {
    id: String(row.id),
    circleId: String(row.circle_id),
    roundNumber: Number(row.round_number || 1),
    challengeType: String(row.challenge_type || "truth"),
    category: String(row.category || "Funny"),
    intensity: VALID_INTENSITIES2.has(row.intensity) ? row.intensity : "mild",
    title: String(row.title || "Challenge"),
    challengeText: String(row.challenge_text || ""),
    estimatedDuration: String(row.estimated_duration || "30 sec"),
    targetType: ["single", "pair", "everyone"].includes(String(row.target_type)) ? row.target_type : "single",
    requiresAnswer: Boolean(row.requires_answer),
    source: ["ai", "fallback", "host_custom"].includes(String(row.source)) ? row.source : "ai",
    createdAt: String(row.created_at || "")
  };
}
function registerCirclesRoutes(app, deps) {
  const {
    supabaseAdmin: supabaseAdmin2,
    getClientIp: getClientIp2,
    hashBucket: hashBucket2,
    enforceRateLimit: enforceRateLimit2,
    sendRateLimitResponse: sendRateLimitResponse2,
    verifyAuthenticatedCaller: verifyAuthenticatedCaller2,
    verifyAdminCaller: verifyAdminCaller2,
    dispatchServerPush: dispatchServerPush2
  } = deps;
  async function resolveOptionalUser(req) {
    if (!supabaseAdmin2) return { userId: null };
    const authHeader = req.headers.authorization || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) return { userId: null };
    const { data: userData } = await supabaseAdmin2.auth.getUser(token);
    if (!userData?.user) return { userId: null };
    const { data: prof } = await supabaseAdmin2.from("profiles").select("username, display_name, avatar_url").eq("id", userData.user.id).maybeSingle();
    return {
      userId: userData.user.id,
      username: prof?.username ? String(prof.username) : void 0,
      displayName: prof?.display_name ? String(prof.display_name) : void 0,
      avatarUrl: prof?.avatar_url ? String(prof.avatar_url) : ""
    };
  }
  async function resolveCallerMember(req, circleId) {
    if (!supabaseAdmin2) return { member: null, userId: null };
    const authUser = await resolveOptionalUser(req);
    if (authUser.userId) {
      const { data: row } = await supabaseAdmin2.from("circle_members").select("*").eq("circle_id", circleId).eq("user_id", authUser.userId).in("status", ["active", "pending"]).maybeSingle();
      if (row) return { member: mapMemberRow(row), userId: authUser.userId };
    }
    const guestToken = cleanText(req.headers["x-circle-guest-token"], 128);
    if (guestToken) {
      const tokenHash = hashGuestToken(guestToken);
      const { data: row } = await supabaseAdmin2.from("circle_members").select("*").eq("circle_id", circleId).eq("guest_token_hash", tokenHash).in("status", ["active", "pending"]).maybeSingle();
      if (row) return { member: mapMemberRow(row), userId: null };
    }
    return { member: null, userId: authUser.userId };
  }
  async function loadSnapshot(circleRow, me) {
    if (!supabaseAdmin2) {
      throw new Error("Supabase not configured");
    }
    const circleId = String(circleRow.id);
    const [membersRes, roundsRes, eventsRes, reactionsRes, historyRes] = await Promise.all([
      supabaseAdmin2.from("circle_members").select("*").eq("circle_id", circleId).in("status", ["active", "pending"]).order("seat_index", { ascending: true }),
      supabaseAdmin2.from("circle_rounds").select("*").eq("circle_id", circleId).order("round_number", { ascending: false }).limit(1),
      supabaseAdmin2.from("circle_events").select("id, event_kind, actor_name, summary, created_at").eq("circle_id", circleId).order("created_at", { ascending: false }).limit(20),
      supabaseAdmin2.from("circle_reactions").select("id, round_id, member_id, emoji, created_at").eq("circle_id", circleId).order("created_at", { ascending: false }).limit(24),
      supabaseAdmin2.from("circle_history").select("rounds_played, total_players, challenges_completed, skips_used, events_triggered").eq("circle_id", circleId).order("ended_at", { ascending: false }).limit(1).maybeSingle()
    ]);
    const allMembers = (membersRes.data || []).map((r) => mapMemberRow(r));
    const activeMembers = allMembers.filter((m) => m.status === "active");
    const pendingMembers = allMembers.filter((m) => m.status === "pending");
    const memberNameById = new Map(allMembers.map((m) => [m.id, m.displayName]));
    const latestRoundRow = roundsRes.data?.[0];
    const currentRound = latestRoundRow ? mapRoundRow(latestRoundRow) : null;
    let currentChallenge = null;
    let answers = [];
    if (currentRound) {
      const [chRes, ansRes] = await Promise.all([
        currentRound.challengeId ? supabaseAdmin2.from("circle_challenges").select("*").eq("id", currentRound.challengeId).maybeSingle() : Promise.resolve({ data: null }),
        supabaseAdmin2.from("circle_answers").select("id, round_id, member_id, answer_text, created_at").eq("round_id", currentRound.id).order("created_at", { ascending: true }).limit(30)
      ]);
      if (chRes.data) currentChallenge = mapChallengeRow(chRes.data);
      answers = (ansRes.data || []).map((a) => ({
        id: String(a.id),
        roundId: String(a.round_id),
        challengeId: currentRound.challengeId,
        memberId: a.member_id ? String(a.member_id) : null,
        authorName: a.member_id ? memberNameById.get(String(a.member_id)) || "Player" : "Player",
        answerText: String(a.answer_text || ""),
        createdAt: String(a.created_at || "")
      }));
    }
    const mappedCircle = mapCircleRow(circleRow, activeMembers.length);
    const spinnerResolution = resolveCurrentSpinner(
      activeMembers,
      currentRound,
      mappedCircle.selectedMemberId
    );
    const hist = historyRes.data;
    return {
      circle: mappedCircle,
      members: activeMembers,
      pendingMembers: me?.role === "host" ? pendingMembers : [],
      currentRound,
      currentChallenge,
      currentSpinnerMemberId: spinnerResolution.spinner?.id ?? null,
      answers,
      events: (eventsRes.data || []).map((ev) => ({
        id: String(ev.id),
        eventKind: String(ev.event_kind),
        actorName: String(ev.actor_name || "HushDrop"),
        summary: String(ev.summary || ""),
        createdAt: String(ev.created_at || "")
      })),
      reactions: (reactionsRes.data || []).map((rx) => ({
        id: String(rx.id),
        roundId: rx.round_id ? String(rx.round_id) : null,
        memberId: rx.member_id ? String(rx.member_id) : null,
        emoji: String(rx.emoji),
        createdAt: String(rx.created_at || "")
      })),
      summary: hist ? {
        roundsPlayed: Number(hist.rounds_played || 0),
        totalPlayers: Number(hist.total_players || 0),
        challengesCompleted: Number(hist.challenges_completed || 0),
        skipsUsed: Number(hist.skips_used || 0),
        eventsTriggered: Number(hist.events_triggered || 0)
      } : null,
      me
    };
  }
  async function logEvent(circleId, eventKind, actorName, summary, payload = {}) {
    if (!supabaseAdmin2) return;
    await supabaseAdmin2.from("circle_events").insert({
      circle_id: circleId,
      event_kind: eventKind,
      actor_name: actorName.slice(0, 40),
      summary: summary.slice(0, 240),
      payload
    });
  }
  async function handleMemberDeparture(circleId, departingMemberId, departingName) {
    if (!supabaseAdmin2) return;
    const [{ data: remainingRows }, { data: latestRound }] = await Promise.all([
      supabaseAdmin2.from("circle_members").select("*").eq("circle_id", circleId).eq("status", "active").order("seat_index", { ascending: true }),
      supabaseAdmin2.from("circle_rounds").select("*").eq("circle_id", circleId).order("round_number", { ascending: false }).limit(1).maybeSingle()
    ]);
    const remainingMembers = (remainingRows || []).map((r) => mapMemberRow(r));
    const nextSpinner = getNextSpinnerAfterDeparture(remainingMembers, departingMemberId);
    if (latestRound && latestRound.selected_member_id === departingMemberId && ["spinning", "awaiting_choice", "active_challenge"].includes(String(latestRound.status))) {
      await supabaseAdmin2.from("circle_rounds").update({ status: "skipped", completed_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", latestRound.id).in("status", ["spinning", "awaiting_choice", "active_challenge"]);
      await supabaseAdmin2.from("circles").update({
        active_event: null,
        selected_member_id: nextSpinner ? nextSpinner.id : null
      }).eq("id", circleId);
      if (nextSpinner) {
        await logEvent(
          circleId,
          "turn_skipped",
          departingName,
          `${departingName} left mid-round \u2014 ${nextSpinner.displayName} spins next!`
        );
      }
      return;
    }
    if (latestRound && latestRound.selected_member_id === departingMemberId && nextSpinner) {
      await supabaseAdmin2.from("circles").update({ selected_member_id: nextSpinner.id }).eq("id", circleId);
      await logEvent(
        circleId,
        "turn_passed",
        departingName,
        `${nextSpinner.displayName} takes the next spin.`
      );
    }
  }
  async function logAiUsage(feature, circleId, source, latencyMs) {
    if (!supabaseAdmin2) return;
    try {
      await supabaseAdmin2.from("ai_usage_logs").insert({
        feature,
        circle_id: circleId,
        model: "gemini-helium",
        source,
        latency_ms: Math.max(0, Math.round(latencyMs))
      });
    } catch {
    }
  }
  async function getFallbackPool() {
    if (!supabaseAdmin2) return BUILTIN_FALLBACK_CHALLENGES;
    try {
      const { data } = await supabaseAdmin2.from("ai_fallback_challenges").select("challenge_type, category, intensity, title, challenge_text, estimated_duration, target_type, requires_answer").eq("is_active", true).limit(60);
      if (data && data.length > 0) {
        return data.map((r) => ({
          type: String(r.challenge_type),
          category: String(r.category),
          intensity: String(r.intensity),
          title: String(r.title),
          challenge: String(r.challenge_text),
          estimated_duration: String(r.estimated_duration || "30 sec"),
          target_type: String(r.target_type || "single"),
          requires_answer: Boolean(r.requires_answer)
        }));
      }
    } catch {
    }
    return BUILTIN_FALLBACK_CHALLENGES;
  }
  app.post("/api/ai/reply-suggestions", async (req, res) => {
    const caller = await verifyAuthenticatedCaller2(req);
    if (!caller.ok) {
      res.status(caller.status).json({ error: caller.error });
      return;
    }
    const rate = await enforceRateLimit2(hashBucket2("ai-reply", caller.userId), 15, 60);
    if (!rate.ok) {
      sendRateLimitResponse2(res, rate);
      return;
    }
    const body = req.body;
    const content = cleanText(body?.messageContent, 500);
    if (!content) {
      res.status(400).json({ error: "Message content is required." });
      return;
    }
    const result = await generateReplySuggestions(content);
    void logAiUsage("reply_suggestion", null, result.source, result.latencyMs);
    res.json({ suggestions: result.suggestions, source: result.source });
  });
  app.get("/api/circles", async (req, res) => {
    if (!supabaseAdmin2) {
      sendMigrationRequired(res);
      return;
    }
    const authUser = await resolveOptionalUser(req);
    const { data: publicRows, error: pubErr } = await supabaseAdmin2.from("circles").select("*").eq("is_public", true).in("status", ["lobby", "playing", "paused"]).order("updated_at", { ascending: false }).limit(24);
    if (pubErr) {
      if (isMissingTableError2(pubErr)) {
        sendMigrationRequired(res);
        return;
      }
      res.status(500).json({ error: "Could not load Circles right now." });
      return;
    }
    let myCircles = [];
    if (authUser.userId) {
      const { data: memberRows } = await supabaseAdmin2.from("circle_members").select("circle_id").eq("user_id", authUser.userId).in("status", ["active", "pending", "left"]).order("joined_at", { ascending: false }).limit(20);
      const circleIds = Array.from(new Set((memberRows || []).map((m) => String(m.circle_id))));
      if (circleIds.length > 0) {
        const { data: ownRows } = await supabaseAdmin2.from("circles").select("*").in("id", circleIds).order("updated_at", { ascending: false });
        myCircles = (ownRows || []).map((r) => mapCircleRow(r));
      }
    }
    const publicIds = (publicRows || []).map((r) => String(r.id));
    const countMap = /* @__PURE__ */ new Map();
    if (publicIds.length > 0) {
      const { data: counts } = await supabaseAdmin2.from("circle_members").select("circle_id").in("circle_id", publicIds).eq("status", "active");
      for (const row of counts || []) {
        const cid = String(row.circle_id);
        countMap.set(cid, (countMap.get(cid) || 0) + 1);
      }
    }
    res.json({
      publicCircles: (publicRows || []).map(
        (r) => mapCircleRow(r, countMap.get(String(r.id)) || 0)
      ),
      myCircles
    });
  });
  app.post("/api/circles", async (req, res) => {
    const auth = await verifyAuthenticatedCaller2(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin2) {
      sendMigrationRequired(res);
      return;
    }
    const rate = await enforceRateLimit2(hashBucket2("circle-create", auth.userId), 10, 300);
    if (!rate.ok) {
      sendRateLimitResponse2(res, rate);
      return;
    }
    const body = req.body;
    const name = cleanText(body?.name, 60);
    if (name.length < 2) {
      res.status(400).json({ error: "Give your Circle a name (at least 2 characters)." });
      return;
    }
    const cap = validateCircleCapacity(Number(body?.minPlayers ?? 2), Number(body?.maxPlayers ?? 8));
    if (!cap.ok) {
      res.status(400).json({ error: cap.error });
      return;
    }
    const description = cleanText(body?.description, 220);
    const theme = VALID_THEMES.has(body?.theme) ? body?.theme : "electric";
    const avatarEmoji = cleanText(body?.avatarEmoji, 12) || "\u{1F525}";
    const isPublic = Boolean(body?.isPublic);
    const rawPassword = cleanText(body?.password, 64);
    const hasPassword = rawPassword.length > 0;
    const passwordHash = hasPassword ? hashPassword(rawPassword) : null;
    const intensity = VALID_INTENSITIES2.has(body?.intensity) ? body?.intensity : "spicy";
    const gameMode = VALID_MODES.has(body?.gameMode) ? body?.gameMode : "truth_or_dare";
    const maxRounds = Math.min(50, Math.max(1, Math.floor(Number(body?.maxRounds ?? 10))));
    const turnDurationSec = Math.min(300, Math.max(15, Math.floor(Number(body?.turnDurationSec ?? 60))));
    const { data: hostProfile } = await supabaseAdmin2.from("profiles").select("username, display_name, avatar_url").eq("id", auth.userId).maybeSingle();
    const roomCode = generateRoomCode();
    const { data: created, error: createErr } = await supabaseAdmin2.from("circles").insert({
      room_code: roomCode,
      name,
      description,
      theme,
      avatar_emoji: avatarEmoji,
      host_id: auth.userId,
      is_public: isPublic,
      has_password: hasPassword,
      password_hash: passwordHash,
      min_players: cap.minPlayers,
      max_players: cap.maxPlayers,
      allow_late_join: body?.allowLateJoin !== false,
      allow_spectators: Boolean(body?.allowSpectators),
      require_approval: Boolean(body?.requireApproval),
      max_rounds: maxRounds,
      turn_duration_sec: turnDurationSec,
      intensity,
      game_mode: gameMode,
      ai_enabled: body?.aiEnabled !== false,
      status: "lobby"
    }).select("*").single();
    if (createErr || !created) {
      if (isMissingTableError2(createErr)) {
        sendMigrationRequired(res);
        return;
      }
      res.status(500).json({ error: "Could not create Circle. Please try again." });
      return;
    }
    const hostDisplayName = String(hostProfile?.display_name || hostProfile?.username || "Host").slice(0, 32);
    const { data: memberRow, error: memberErr } = await supabaseAdmin2.from("circle_members").insert({
      circle_id: created.id,
      user_id: auth.userId,
      is_guest: false,
      display_name: hostDisplayName,
      avatar_emoji: avatarEmoji,
      avatar_url: String(hostProfile?.avatar_url || ""),
      role: "host",
      status: "active",
      seat_index: 0
    }).select("*").single();
    if (memberErr || !memberRow) {
      res.status(500).json({ error: "Circle created, but could not add host seat." });
      return;
    }
    await supabaseAdmin2.from("circles").update({ host_member_id: memberRow.id }).eq("id", created.id);
    created.host_member_id = memberRow.id;
    await logEvent(String(created.id), "circle_created", hostDisplayName, `${hostDisplayName} opened the Circle.`);
    const snapshot = await loadSnapshot(created, mapMemberRow(memberRow));
    res.status(201).json(snapshot);
  });
  app.get("/api/circles/:code", async (req, res) => {
    if (!supabaseAdmin2) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ""));
    if (code.length < 4) {
      res.status(400).json({ error: "Invalid room code." });
      return;
    }
    const { data: circleRow, error } = await supabaseAdmin2.from("circles").select("*").eq("room_code", code).maybeSingle();
    if (error) {
      if (isMissingTableError2(error)) {
        sendMigrationRequired(res);
        return;
      }
      res.status(500).json({ error: "Could not load Circle." });
      return;
    }
    if (!circleRow) {
      res.status(404).json({ error: "Circle not found. Check your room code." });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (member) {
      void supabaseAdmin2.from("circle_members").update({ last_seen_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", member.id);
    }
    if (!member && !circleRow.is_public) {
      res.json({
        circle: mapCircleRow(circleRow),
        members: [],
        pendingMembers: [],
        currentRound: null,
        currentChallenge: null,
        answers: [],
        events: [],
        reactions: [],
        summary: null,
        me: null
      });
      return;
    }
    const snapshot = await loadSnapshot(circleRow, member);
    res.json(snapshot);
  });
  app.post("/api/circles/:code/join", async (req, res) => {
    if (!supabaseAdmin2) {
      sendMigrationRequired(res);
      return;
    }
    const ip = getClientIp2(req);
    const rate = await enforceRateLimit2(hashBucket2("circle-join", ip), 20, 60);
    if (!rate.ok) {
      sendRateLimitResponse2(res, rate);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ""));
    const { data: circleRow, error } = await supabaseAdmin2.from("circles").select("*").eq("room_code", code).maybeSingle();
    if (error) {
      if (isMissingTableError2(error)) {
        sendMigrationRequired(res);
        return;
      }
      res.status(500).json({ error: "Could not join Circle." });
      return;
    }
    if (!circleRow) {
      res.status(404).json({ error: "Circle not found." });
      return;
    }
    if (circleRow.status === "ended") {
      res.status(409).json({ error: "This Circle has already ended." });
      return;
    }
    const body = req.body;
    const { member: existingMember } = await resolveCallerMember(req, String(circleRow.id));
    if (existingMember) {
      const snapshot2 = await loadSnapshot(circleRow, existingMember);
      res.json(snapshot2);
      return;
    }
    if (circleRow.has_password) {
      const password = cleanText(body?.password, 64);
      if (!verifyPassword(password, circleRow.password_hash ? String(circleRow.password_hash) : null)) {
        res.status(403).json({ error: "Incorrect Circle password." });
        return;
      }
    }
    const { data: activeMembers } = await supabaseAdmin2.from("circle_members").select("id, seat_index, role").eq("circle_id", circleRow.id).eq("status", "active");
    const activeCount = (activeMembers || []).length;
    const wantsSpectator = Boolean(body?.asSpectator) && Boolean(circleRow.allow_spectators);
    if (!wantsSpectator && activeCount >= Number(circleRow.max_players || 8)) {
      res.status(409).json({ error: "This room is full right now. Ask the host to add more seats." });
      return;
    }
    if (circleRow.status === "playing" && !circleRow.allow_late_join && !wantsSpectator) {
      res.status(409).json({ error: "This Circle is already playing and late joins are paused." });
      return;
    }
    const authUser = await resolveOptionalUser(req);
    const maxSeat = (activeMembers || []).reduce((m, r) => Math.max(m, Number(r.seat_index || 0)), -1);
    const initialStatus = circleRow.require_approval && !wantsSpectator ? "pending" : "active";
    let displayName = "";
    let avatarUrl = "";
    let guestToken;
    let guestTokenHash = null;
    const avatarEmoji = cleanText(body?.avatarEmoji, 12) || "\u{1F60E}";
    if (authUser.userId) {
      displayName = String(authUser.displayName || authUser.username || "Player").slice(0, 32);
      avatarUrl = authUser.avatarUrl || "";
    } else {
      const nickname = cleanText(body?.nickname, 32);
      if (nickname.length < 2) {
        res.status(400).json({ error: "Enter a nickname (at least 2 characters) to join as a guest." });
        return;
      }
      displayName = nickname;
      guestToken = crypto3.randomBytes(24).toString("hex");
      guestTokenHash = hashGuestToken(guestToken);
    }
    const { data: inserted, error: insertErr } = await supabaseAdmin2.from("circle_members").insert({
      circle_id: circleRow.id,
      user_id: authUser.userId,
      is_guest: !authUser.userId,
      guest_token_hash: guestTokenHash,
      display_name: displayName,
      avatar_emoji: avatarEmoji,
      avatar_url: avatarUrl,
      role: wantsSpectator ? "spectator" : "player",
      status: initialStatus,
      seat_index: maxSeat + 1
    }).select("*").single();
    if (insertErr || !inserted) {
      res.status(500).json({ error: "Could not join Circle right now." });
      return;
    }
    await logEvent(
      String(circleRow.id),
      initialStatus === "pending" ? "join_requested" : "member_joined",
      displayName,
      initialStatus === "pending" ? `${displayName} asked to join.` : `${displayName} joined the Circle.`
    );
    const snapshot = await loadSnapshot(circleRow, mapMemberRow(inserted));
    if (guestToken) snapshot.guestToken = guestToken;
    res.status(201).json(snapshot);
  });
  app.post("/api/circles/:code/leave", async (req, res) => {
    if (!supabaseAdmin2) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ""));
    const { data: circleRow } = await supabaseAdmin2.from("circles").select("*").eq("room_code", code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: "Circle not found." });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member) {
      res.json({ ok: true });
      return;
    }
    await supabaseAdmin2.from("circle_members").update({ status: "left" }).eq("id", member.id);
    await logEvent(String(circleRow.id), "member_left", member.displayName, `${member.displayName} stepped out.`);
    if (member.role === "host") {
      const { data: remaining } = await supabaseAdmin2.from("circle_members").select("*").eq("circle_id", circleRow.id).eq("status", "active");
      const nextHost = pickNextHostCandidate(
        (remaining || []).map((r) => mapMemberRow(r)),
        member.id
      );
      if (nextHost) {
        await supabaseAdmin2.from("circle_members").update({ role: "host" }).eq("id", nextHost.id);
        await supabaseAdmin2.from("circles").update({ host_member_id: nextHost.id, host_id: nextHost.userId }).eq("id", circleRow.id);
        await logEvent(String(circleRow.id), "host_transferred", nextHost.displayName, `${nextHost.displayName} is now the host.`);
      } else {
        await supabaseAdmin2.from("circles").update({ status: "ended", ended_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", circleRow.id);
      }
    }
    await handleMemberDeparture(String(circleRow.id), member.id, member.displayName);
    res.json({ ok: true });
  });
  app.post("/api/circles/:code/host-action", async (req, res) => {
    if (!supabaseAdmin2) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ""));
    const { data: circleRow } = await supabaseAdmin2.from("circles").select("*").eq("room_code", code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: "Circle not found." });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member || member.role !== "host") {
      res.status(403).json({ error: "Only the Circle host can do that." });
      return;
    }
    const body = req.body;
    const action = cleanText(body?.action, 40);
    if (action === "start") {
      const { data: activePlayers } = await supabaseAdmin2.from("circle_members").select("*").eq("circle_id", circleRow.id).eq("status", "active").in("role", ["host", "player"]).order("seat_index", { ascending: true });
      const seatedPlayers = getActiveSeatedPlayers(
        (activePlayers || []).map((r) => mapMemberRow(r))
      );
      const required = getRequiredPlayersForMode(String(circleRow.game_mode || "truth_or_dare"), Number(circleRow.min_players || 2));
      if (seatedPlayers.length < required) {
        res.status(400).json({
          error: String(circleRow.game_mode || "truth_or_dare") === "truth_or_dare" ? `Invite at least ${required} players for traditional bottle-spin Truth or Dare.` : `Invite at least ${required} players before starting the Circle.`
        });
        return;
      }
      const firstSpinner = seatedPlayers.find((p) => p.role === "host") || seatedPlayers[0] || member;
      const startPatch = { status: "playing" };
      if (!circleRow.current_round || Number(circleRow.current_round) === 0) {
        startPatch.selected_member_id = firstSpinner.id;
      }
      await supabaseAdmin2.from("circles").update(startPatch).eq("id", circleRow.id);
      await logEvent(
        String(circleRow.id),
        "game_started",
        member.displayName,
        `${member.displayName} started the game \u2014 ${firstSpinner.displayName} spins first!`
      );
    } else if (action === "pause") {
      await supabaseAdmin2.from("circles").update({ status: "paused" }).eq("id", circleRow.id);
      await logEvent(String(circleRow.id), "game_paused", member.displayName, `${member.displayName} paused the game.`);
    } else if (action === "resume") {
      await supabaseAdmin2.from("circles").update({ status: "playing" }).eq("id", circleRow.id);
      await logEvent(String(circleRow.id), "game_resumed", member.displayName, `${member.displayName} resumed the game.`);
    } else if (action === "end") {
      const [roundsRes, membersRes, eventsRes] = await Promise.all([
        supabaseAdmin2.from("circle_rounds").select("status, event_type").eq("circle_id", circleRow.id),
        supabaseAdmin2.from("circle_members").select("id").eq("circle_id", circleRow.id),
        supabaseAdmin2.from("circle_events").select("id").eq("circle_id", circleRow.id).eq("event_kind", "special_event")
      ]);
      const rounds = roundsRes.data || [];
      await supabaseAdmin2.from("circle_history").insert({
        circle_id: circleRow.id,
        circle_name: circleRow.name,
        rounds_played: rounds.length,
        total_players: (membersRes.data || []).length,
        challenges_completed: rounds.filter((r) => r.status === "completed").length,
        skips_used: rounds.filter((r) => r.status === "skipped").length,
        events_triggered: (eventsRes.data || []).length,
        summary_note: "Thanks for playing together in HushDrop Circles."
      });
      await supabaseAdmin2.from("circles").update({ status: "ended", ended_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", circleRow.id);
      await logEvent(String(circleRow.id), "game_ended", member.displayName, `${member.displayName} wrapped up the Circle.`);
    } else if (action === "toggle-save") {
      await supabaseAdmin2.from("circles").update({ saved: !Boolean(circleRow.saved) }).eq("id", circleRow.id);
    } else if (action === "increase-capacity") {
      const nextMax = Math.min(20, Math.max(Number(circleRow.min_players || 2), Number(body?.maxPlayers ?? Number(circleRow.max_players || 8) + 2)));
      await supabaseAdmin2.from("circles").update({ max_players: nextMax }).eq("id", circleRow.id);
      await logEvent(String(circleRow.id), "capacity_updated", member.displayName, `Room now fits up to ${nextMax} players.`);
    } else if (action === "update-settings") {
      const patch = {};
      if (typeof body?.intensity === "string" && VALID_INTENSITIES2.has(body.intensity)) {
        patch.intensity = body.intensity;
      }
      if (typeof body?.maxRounds === "number" && Number.isFinite(body.maxRounds)) {
        patch.max_rounds = Math.min(50, Math.max(1, Math.floor(body.maxRounds)));
      }
      if (Object.keys(patch).length > 0) {
        await supabaseAdmin2.from("circles").update(patch).eq("id", circleRow.id);
        await logEvent(String(circleRow.id), "settings_updated", member.displayName, `${member.displayName} updated game settings.`);
      }
    } else if (action === "approve-member") {
      const targetId = cleanText(body?.memberId, 64);
      if (UUID_RE3.test(targetId)) {
        await supabaseAdmin2.from("circle_members").update({ status: "active" }).eq("id", targetId).eq("circle_id", circleRow.id);
      }
    } else if (action === "remove-member") {
      const targetId = cleanText(body?.memberId, 64);
      if (UUID_RE3.test(targetId) && targetId !== member.id) {
        const { data: removedRow } = await supabaseAdmin2.from("circle_members").update({ status: "removed" }).eq("id", targetId).eq("circle_id", circleRow.id).select("display_name").maybeSingle();
        if (removedRow) {
          await handleMemberDeparture(
            String(circleRow.id),
            targetId,
            String(removedRow.display_name || "Player")
          );
        }
      }
    } else if (action === "transfer-host") {
      const targetId = cleanText(body?.memberId, 64);
      if (UUID_RE3.test(targetId) && targetId !== member.id) {
        const { data: target } = await supabaseAdmin2.from("circle_members").select("*").eq("id", targetId).eq("circle_id", circleRow.id).eq("status", "active").maybeSingle();
        if (target) {
          await supabaseAdmin2.from("circle_members").update({ role: "player" }).eq("id", member.id);
          await supabaseAdmin2.from("circle_members").update({ role: "host" }).eq("id", target.id);
          await supabaseAdmin2.from("circles").update({ host_member_id: target.id, host_id: target.user_id }).eq("id", circleRow.id);
          await logEvent(String(circleRow.id), "host_transferred", member.displayName, `${String(target.display_name)} is now the host.`);
        }
      }
    } else if (action === "trigger-event") {
      const requested = cleanText(body?.eventType, 32);
      const eventType = VALID_EVENTS.has(requested) ? requested : Array.from(VALID_EVENTS)[Math.floor(Math.random() * VALID_EVENTS.size)];
      await supabaseAdmin2.from("circles").update({ active_event: eventType }).eq("id", circleRow.id);
      await logEvent(
        String(circleRow.id),
        "special_event",
        "Truth or Dare",
        `${SPECIAL_EVENT_META[eventType].label}: ${SPECIAL_EVENT_META[eventType].tagline}`,
        { eventType }
      );
    } else if (action === "invite-username") {
      const invitee = cleanText(body?.username, 24).toLowerCase().replace(/^@+/, "");
      if (invitee.length >= 3) {
        const { data: targetProfile } = await supabaseAdmin2.from("profiles").select("id, username").eq("username", invitee).maybeSingle();
        if (targetProfile) {
          await supabaseAdmin2.from("circle_invitations").insert({
            circle_id: circleRow.id,
            inviter_id: member.userId,
            invitee_username: invitee,
            invitee_id: targetProfile.id
          });
          void dispatchServerPush2(String(targetProfile.id), "circle_invite", String(circleRow.id)).catch(() => {
          });
        }
      }
    } else {
      res.status(400).json({ error: "Unsupported host action." });
      return;
    }
    const { data: freshCircle } = await supabaseAdmin2.from("circles").select("*").eq("id", circleRow.id).single();
    const { data: freshMe } = await supabaseAdmin2.from("circle_members").select("*").eq("id", member.id).maybeSingle();
    const snapshot = await loadSnapshot(
      freshCircle || circleRow,
      freshMe ? mapMemberRow(freshMe) : null
    );
    res.json(snapshot);
  });
  app.delete("/api/circles/:code", async (req, res) => {
    if (!supabaseAdmin2) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ""));
    if (code.length < 4) {
      res.status(400).json({ error: "Invalid room code." });
      return;
    }
    const { data: circleRow } = await supabaseAdmin2.from("circles").select("id, host_id").eq("room_code", code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: "Room not found." });
      return;
    }
    const { member, userId } = await resolveCallerMember(req, String(circleRow.id));
    const isHostMember = Boolean(member && member.role === "host");
    const isOwner = Boolean(userId && circleRow.host_id && String(circleRow.host_id) === userId);
    if (!isHostMember && !isOwner) {
      res.status(403).json({ error: "Only the host can delete this room." });
      return;
    }
    const { error: deleteErr } = await supabaseAdmin2.from("circles").delete().eq("id", circleRow.id);
    if (deleteErr) {
      res.status(500).json({ error: "Could not delete this room right now. Please try again." });
      return;
    }
    res.json({ ok: true });
  });
  app.post("/api/circles/:code/spin", async (req, res) => {
    if (!supabaseAdmin2) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ""));
    const { data: circleRow } = await supabaseAdmin2.from("circles").select("*").eq("room_code", code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: "Circle not found." });
      return;
    }
    if (circleRow.status !== "playing") {
      res.status(409).json({ error: "Start the Circle first before spinning the bottle." });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member || member.role === "spectator") {
      res.status(403).json({ error: "Join the Circle as a player to spin the bottle." });
      return;
    }
    const { data: players } = await supabaseAdmin2.from("circle_members").select("*").eq("circle_id", circleRow.id).eq("status", "active").in("role", ["host", "player"]).order("seat_index", { ascending: true });
    const playerList = getActiveSeatedPlayers(
      (players || []).map((r) => mapMemberRow(r))
    );
    const requiredPlayers = getRequiredPlayersForMode(
      String(circleRow.game_mode || "truth_or_dare"),
      Number(circleRow.min_players || 2)
    );
    if (String(circleRow.game_mode || "") === "truth_or_dare" && playerList.length < Math.min(requiredPlayers, 4)) {
      res.status(400).json({ error: "At least 4 players are needed for traditional bottle-spin Truth or Dare." });
      return;
    }
    if (playerList.length < 2) {
      res.status(400).json({ error: "At least 2 players are needed to spin." });
      return;
    }
    const { data: lastRoundRow } = await supabaseAdmin2.from("circle_rounds").select("*").eq("circle_id", circleRow.id).order("round_number", { ascending: false }).limit(1).maybeSingle();
    const lastRound = lastRoundRow ? mapRoundRow(lastRoundRow) : null;
    if (lastRound) {
      if (lastRound.status === "spinning") {
        res.status(409).json({ error: "The bottle is already spinning!" });
        return;
      }
      if (lastRound.status === "awaiting_choice" || lastRound.status === "active_challenge") {
        res.status(409).json({ error: "Finish the current Truth or Dare round before spinning again." });
        return;
      }
    }
    const spinnerResolution = resolveCurrentSpinner(
      playerList,
      lastRound,
      circleRow.selected_member_id ? String(circleRow.selected_member_id) : null
    );
    const expectedSpinner = spinnerResolution.spinner;
    if (!spinnerResolution.canSpin || !expectedSpinner) {
      res.status(409).json({ error: "Wait for the current round to finish before spinning." });
      return;
    }
    if (member.id !== expectedSpinner.id) {
      res.status(403).json({ error: `Waiting for ${expectedSpinner.displayName} to spin the bottle.` });
      return;
    }
    const spinnerIndex = playerList.findIndex((p) => p.id === member.id);
    const targetIndex = pickSpinTargetIndexExcludingSpinner(
      playerList.length,
      spinnerIndex >= 0 ? spinnerIndex : 0,
      (max) => crypto3.randomInt(0, max)
    );
    const chosenPlayer = playerList[targetIndex];
    const nextRoundNumber = Number(lastRound?.roundNumber || circleRow.current_round || 0) + 1;
    const targetAngle = computeBottleTargetAngle(
      Number(circleRow.bottle_angle || 0),
      playerList.length,
      targetIndex,
      4 + crypto3.randomInt(0, 3)
    );
    const spinNonce = crypto3.randomBytes(6).toString("hex");
    let roundEvent = circleRow.active_event ? circleRow.active_event : null;
    if (!roundEvent && circleRow.ai_enabled && nextRoundNumber > 1 && nextRoundNumber % 5 === 0) {
      const eventKeys = Array.from(VALID_EVENTS);
      roundEvent = eventKeys[crypto3.randomInt(0, eventKeys.length)];
    }
    const { error: roundErr } = await supabaseAdmin2.from("circle_rounds").insert({
      circle_id: circleRow.id,
      round_number: nextRoundNumber,
      // Traditional bottle-spin rule:
      // - secondary_member_id = QUESTIONER (the player who SPUN the bottle)
      // - selected_member_id  = SELECTED PLAYER (the player the bottle POINTED to; spins next!)
      selected_member_id: chosenPlayer.id,
      secondary_member_id: member.id,
      bottle_angle: targetAngle,
      spin_nonce: spinNonce,
      event_type: roundEvent,
      status: "awaiting_choice"
    });
    if (roundErr) {
      res.status(409).json({ error: "This turn was already spun. Syncing..." });
      return;
    }
    await supabaseAdmin2.from("circles").update({
      current_round: nextRoundNumber,
      bottle_angle: targetAngle,
      spin_nonce: spinNonce,
      selected_member_id: chosenPlayer.id,
      active_event: roundEvent
    }).eq("id", circleRow.id);
    await supabaseAdmin2.from("circle_members").update({ turns_taken: chosenPlayer.turnsTaken + 1 }).eq("id", chosenPlayer.id);
    await logEvent(
      String(circleRow.id),
      "bottle_spun",
      member.displayName,
      `${member.displayName} spun the bottle \u2192 landed on ${chosenPlayer.displayName}. ${member.displayName} asks: Truth or Dare?`
    );
    const { data: freshCircle } = await supabaseAdmin2.from("circles").select("*").eq("id", circleRow.id).single();
    const snapshot = await loadSnapshot(freshCircle || circleRow, member);
    res.json(snapshot);
  });
  app.post("/api/circles/:code/choose", async (req, res) => {
    if (!supabaseAdmin2) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ""));
    const { data: circleRow } = await supabaseAdmin2.from("circles").select("*").eq("room_code", code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: "Circle not found." });
      return;
    }
    if (circleRow.status !== "playing") {
      res.status(409).json({ error: "The game is not currently active." });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member || member.role === "spectator") {
      res.status(403).json({ error: "Join the Circle as a player first." });
      return;
    }
    const rate = await enforceRateLimit2(hashBucket2("circle-ai", member.id), 12, 60);
    if (!rate.ok) {
      sendRateLimitResponse2(res, rate);
      return;
    }
    const [{ data: currentRoundRow }, { data: activeMembersRows }] = await Promise.all([
      supabaseAdmin2.from("circle_rounds").select("*").eq("circle_id", circleRow.id).order("round_number", { ascending: false }).limit(1).maybeSingle(),
      supabaseAdmin2.from("circle_members").select("*").eq("circle_id", circleRow.id).eq("status", "active")
    ]);
    if (!currentRoundRow) {
      res.status(400).json({ error: "Spin the bottle first." });
      return;
    }
    const currentRound = mapRoundRow(currentRoundRow);
    const activeMembers = (activeMembersRows || []).map((r) => mapMemberRow(r));
    const body = req.body;
    const requestedRoundId = cleanText(body?.roundId, 64);
    if (requestedRoundId && requestedRoundId !== currentRound.id) {
      res.status(409).json({ error: "A new round has started. Syncing..." });
      return;
    }
    const reroll = Boolean(body?.reroll) && member.role === "host";
    if (currentRound.challengeId && !reroll) {
      const snapshot2 = await loadSnapshot(circleRow, member);
      res.json(snapshot2);
      return;
    }
    if (!reroll) {
      if (currentRound.status !== "awaiting_choice") {
        res.status(409).json({ error: "This round is not waiting for a Truth or Dare choice." });
        return;
      }
      if (!canMemberChooseChallenge(member, currentRound, activeMembers)) {
        const selected = activeMembers.find((m) => m.id === currentRound.selectedMemberId);
        res.status(403).json({
          error: selected ? `Waiting for ${selected.displayName} to choose Truth or Dare.` : "Only the selected player can choose Truth or Dare."
        });
        return;
      }
    }
    const rawChoice = cleanText(body?.choice, 24);
    const choice = rawChoice === "truth" || rawChoice === "dare" || rawChoice === "group" ? rawChoice : "ai_surprise";
    const category = cleanText(body?.category, 40) || void 0;
    const customHostPrompt = member.role === "host" ? cleanText(body?.customHostPrompt, 160) : void 0;
    const requestedType = choice === "group" || currentRound.eventType === "everybody_plays" ? "group_challenge" : currentRound.eventType === "hot_seat" ? "hot_seat" : choice === "truth" || choice === "dare" ? choice : Math.random() > 0.5 ? "truth" : "dare";
    const [prevRes, fallbackPool] = await Promise.all([
      supabaseAdmin2.from("circle_challenges").select("challenge_text").eq("circle_id", circleRow.id).order("created_at", { ascending: false }).limit(15),
      getFallbackPool()
    ]);
    const aiRes = await generateSafeCircleChallenge({
      type: requestedType,
      intensity: VALID_INTENSITIES2.has(circleRow.intensity) ? circleRow.intensity : "spicy",
      category,
      customHostPrompt,
      specialEvent: currentRound.eventType,
      playerNames: activeMembers.map((p) => p.displayName),
      previousChallenges: (prevRes.data || []).map((p) => String(p.challenge_text)),
      fallbackPool
    });
    void logAiUsage("circle_challenge", String(circleRow.id), aiRes.source, aiRes.latencyMs);
    const { data: challengeRow, error: chErr } = await supabaseAdmin2.from("circle_challenges").insert({
      circle_id: circleRow.id,
      round_number: currentRound.roundNumber,
      challenge_type: aiRes.challenge.type,
      category: aiRes.challenge.category,
      intensity: aiRes.challenge.intensity,
      title: aiRes.challenge.title,
      challenge_text: aiRes.challenge.challenge,
      estimated_duration: aiRes.challenge.estimated_duration,
      target_type: aiRes.challenge.target_type,
      requires_answer: aiRes.challenge.requires_answer,
      source: aiRes.source,
      custom_prompt: customHostPrompt || null
    }).select("*").single();
    if (chErr || !challengeRow) {
      res.status(500).json({ error: "Could not save challenge. Please try again." });
      return;
    }
    await supabaseAdmin2.from("circle_rounds").update({
      choice,
      challenge_id: challengeRow.id,
      status: "active_challenge"
    }).eq("id", currentRound.id);
    const choiceLabel = aiRes.challenge.type === "dare" ? "Dare" : aiRes.challenge.type === "truth" ? "Truth" : "Challenge";
    await logEvent(
      String(circleRow.id),
      "challenge_ready",
      member.displayName,
      `${member.displayName} chose ${choiceLabel}: ${aiRes.challenge.title}`
    );
    const snapshot = await loadSnapshot(circleRow, member);
    res.json(snapshot);
  });
  app.post("/api/circles/:code/respond", async (req, res) => {
    if (!supabaseAdmin2) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ""));
    const { data: circleRow } = await supabaseAdmin2.from("circles").select("*").eq("room_code", code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: "Circle not found." });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member) {
      res.status(403).json({ error: "Join the Circle first." });
      return;
    }
    const [{ data: currentRoundRow }, { data: activeMembersRows }] = await Promise.all([
      supabaseAdmin2.from("circle_rounds").select("*").eq("circle_id", circleRow.id).order("round_number", { ascending: false }).limit(1).maybeSingle(),
      supabaseAdmin2.from("circle_members").select("*").eq("circle_id", circleRow.id).eq("status", "active")
    ]);
    if (!currentRoundRow) {
      res.status(400).json({ error: "No active round." });
      return;
    }
    const currentRound = mapRoundRow(currentRoundRow);
    const activeMembers = (activeMembersRows || []).map((r) => mapMemberRow(r));
    const body = req.body;
    const action = cleanText(body?.action, 20);
    const answerText = cleanText(body?.answerText, 500);
    const requestedRoundId = cleanText(body?.roundId, 64);
    const requestedChallengeId = cleanText(body?.challengeId, 64);
    const completeTurn = Boolean(body?.completeTurn);
    if (requestedRoundId && requestedRoundId !== currentRound.id) {
      res.status(409).json({ error: "This round has already ended. Syncing..." });
      return;
    }
    if (requestedChallengeId && currentRound.challengeId && requestedChallengeId !== currentRound.challengeId) {
      res.status(409).json({ error: "That question is no longer active. Syncing..." });
      return;
    }
    if (currentRound.status !== "active_challenge") {
      res.status(409).json({ error: "Wait for an active Truth or Dare challenge first." });
      return;
    }
    const saveAnswerIfUnique = async (text) => {
      if (!text) return false;
      const { data: existingRows } = await supabaseAdmin2.from("circle_answers").select("round_id, member_id, answer_text").eq("round_id", currentRound.id).eq("member_id", member.id).limit(20);
      const existing = (existingRows || []).map((r) => ({
        roundId: String(r.round_id),
        memberId: r.member_id ? String(r.member_id) : null,
        answerText: String(r.answer_text || "")
      }));
      if (isDuplicateAnswer(existing, member.id, text, currentRound.id)) {
        return false;
      }
      await supabaseAdmin2.from("circle_answers").insert({
        circle_id: circleRow.id,
        round_id: currentRound.id,
        member_id: member.id,
        answer_text: text
      });
      return true;
    };
    const nextSpinnerAfterTurn = activeMembers.find((m) => m.id === currentRound.selectedMemberId && m.role !== "spectator") || getNextSpinnerAfterDeparture(activeMembers, "");
    if (action === "answer") {
      if (!answerText) {
        res.status(400).json({ error: "Type an answer or reply first." });
        return;
      }
      await saveAnswerIfUnique(answerText);
      if (completeTurn && canMemberCompleteOrSkip(member, currentRound, activeMembers)) {
        const { data: updatedRound } = await supabaseAdmin2.from("circle_rounds").update({ status: "completed", completed_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", currentRound.id).eq("status", "active_challenge").select("id").maybeSingle();
        if (updatedRound) {
          await supabaseAdmin2.from("circles").update({
            active_event: null,
            selected_member_id: nextSpinnerAfterTurn ? nextSpinnerAfterTurn.id : currentRound.selectedMemberId
          }).eq("id", circleRow.id);
          await supabaseAdmin2.from("circle_members").update({ challenges_completed: member.challengesCompleted + 1 }).eq("id", member.id);
          await logEvent(
            String(circleRow.id),
            "turn_completed",
            member.displayName,
            nextSpinnerAfterTurn ? `${member.displayName} answered and completed the round \u2014 ${nextSpinnerAfterTurn.displayName} spins next!` : `${member.displayName} answered and completed the round!`
          );
        }
      }
    } else if (action === "complete") {
      if (!canMemberCompleteOrSkip(member, currentRound, activeMembers)) {
        const selected = activeMembers.find((m) => m.id === currentRound.selectedMemberId);
        res.status(403).json({
          error: selected ? `Only ${selected.displayName} can mark this challenge complete.` : "Only the selected player can complete this challenge."
        });
        return;
      }
      if (answerText) {
        await saveAnswerIfUnique(answerText);
      }
      const { data: updatedRound } = await supabaseAdmin2.from("circle_rounds").update({ status: "completed", completed_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", currentRound.id).eq("status", "active_challenge").select("id").maybeSingle();
      if (!updatedRound) {
        res.status(409).json({ error: "This round was already finished." });
        return;
      }
      await supabaseAdmin2.from("circles").update({
        active_event: null,
        selected_member_id: nextSpinnerAfterTurn ? nextSpinnerAfterTurn.id : currentRound.selectedMemberId
      }).eq("id", circleRow.id);
      await supabaseAdmin2.from("circle_members").update({ challenges_completed: member.challengesCompleted + 1 }).eq("id", member.id);
      await logEvent(
        String(circleRow.id),
        "turn_completed",
        member.displayName,
        nextSpinnerAfterTurn ? `${member.displayName} completed the challenge \u2014 ${nextSpinnerAfterTurn.displayName} spins next!` : `${member.displayName} completed the challenge!`
      );
    } else if (action === "skip") {
      if (!canMemberCompleteOrSkip(member, currentRound, activeMembers)) {
        const selected = activeMembers.find((m) => m.id === currentRound.selectedMemberId);
        res.status(403).json({
          error: selected ? `Only ${selected.displayName} can skip this round.` : "Only the selected player can skip this round."
        });
        return;
      }
      const { data: updatedRound } = await supabaseAdmin2.from("circle_rounds").update({ status: "skipped", completed_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", currentRound.id).eq("status", "active_challenge").select("id").maybeSingle();
      if (!updatedRound) {
        res.status(409).json({ error: "This round was already finished." });
        return;
      }
      await supabaseAdmin2.from("circles").update({
        active_event: null,
        selected_member_id: nextSpinnerAfterTurn ? nextSpinnerAfterTurn.id : currentRound.selectedMemberId
      }).eq("id", circleRow.id);
      await supabaseAdmin2.from("circle_members").update({ skips_used: member.skipsUsed + 1 }).eq("id", member.id);
      await logEvent(
        String(circleRow.id),
        "turn_skipped",
        member.displayName,
        nextSpinnerAfterTurn ? `${member.displayName} passed \u2014 ${nextSpinnerAfterTurn.displayName} spins next!` : `${member.displayName} passed this round.`
      );
    } else {
      res.status(400).json({ error: "Invalid response action." });
      return;
    }
    const { data: freshCircle } = await supabaseAdmin2.from("circles").select("*").eq("id", circleRow.id).single();
    const snapshot = await loadSnapshot(freshCircle || circleRow, member);
    res.json(snapshot);
  });
  app.post("/api/circles/:code/react", async (req, res) => {
    if (!supabaseAdmin2) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ""));
    const { data: circleRow } = await supabaseAdmin2.from("circles").select("id").eq("room_code", code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: "Circle not found." });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    if (!member) {
      res.status(403).json({ error: "Join the Circle first." });
      return;
    }
    const body = req.body;
    const emoji = cleanText(body?.emoji, 8);
    if (!VALID_REACTIONS.has(emoji)) {
      res.status(400).json({ error: "Unsupported reaction." });
      return;
    }
    const roundId = cleanText(body?.roundId, 64);
    await supabaseAdmin2.from("circle_reactions").insert({
      circle_id: circleRow.id,
      round_id: UUID_RE3.test(roundId) ? roundId : null,
      member_id: member.id,
      emoji
    });
    res.json({ ok: true });
  });
  app.post("/api/circles/:code/report", async (req, res) => {
    if (!supabaseAdmin2) {
      sendMigrationRequired(res);
      return;
    }
    const code = normalizeRoomCode(String(req.params.code || ""));
    const { data: circleRow } = await supabaseAdmin2.from("circles").select("id").eq("room_code", code).maybeSingle();
    if (!circleRow) {
      res.status(404).json({ error: "Circle not found." });
      return;
    }
    const { member } = await resolveCallerMember(req, String(circleRow.id));
    const body = req.body;
    const challengeId = cleanText(body?.challengeId, 64);
    const reason = cleanText(body?.reason, 48) || "inappropriate";
    const details = cleanText(body?.details, 280);
    try {
      await supabaseAdmin2.from("game_reports").insert({
        content_type: "circle_challenge",
        content_id: UUID_RE3.test(challengeId) ? challengeId : String(circleRow.id),
        reporter_id: member?.userId || null,
        reason,
        details: `[Circle ${code}] ${details}`.slice(0, 300)
      });
    } catch {
    }
    res.json({ ok: true });
  });
  app.post("/api/admin/circles", async (req, res) => {
    const admin = await verifyAdminCaller2(req);
    if (!admin.ok) {
      res.status(admin.status).json({ error: admin.error });
      return;
    }
    if (!supabaseAdmin2) {
      sendMigrationRequired(res);
      return;
    }
    const body = req.body;
    const action = cleanText(body?.action, 40);
    if (action === "overview") {
      const [circlesRes, aiLogsRes, fallbacksRes] = await Promise.all([
        supabaseAdmin2.from("circles").select("*").order("updated_at", { ascending: false }).limit(50),
        supabaseAdmin2.from("ai_usage_logs").select("feature, source, latency_ms, created_at").order("created_at", { ascending: false }).limit(100),
        supabaseAdmin2.from("ai_fallback_challenges").select("*").order("created_at", { ascending: false }).limit(50)
      ]);
      if (circlesRes.error && isMissingTableError2(circlesRes.error)) {
        sendMigrationRequired(res);
        return;
      }
      const logs = aiLogsRes.data || [];
      res.json({
        circles: (circlesRes.data || []).map((r) => mapCircleRow(r)),
        aiStats: {
          totalRequests: logs.length,
          aiCount: logs.filter((l) => l.source === "ai").length,
          fallbackCount: logs.filter((l) => l.source === "fallback").length,
          avgLatencyMs: logs.length > 0 ? Math.round(logs.reduce((sum, l) => sum + Number(l.latency_ms || 0), 0) / logs.length) : 0
        },
        fallbacks: fallbacksRes.data || []
      });
      return;
    }
    if (action === "close-circle") {
      const circleId = cleanText(body?.circleId, 64);
      if (!UUID_RE3.test(circleId)) {
        res.status(400).json({ error: "Invalid Circle ID." });
        return;
      }
      await supabaseAdmin2.from("circles").update({ status: "ended", ended_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", circleId);
      res.json({ ok: true });
      return;
    }
    if (action === "add-fallback") {
      const title = cleanText(body?.title, 80);
      const text = cleanText(body?.challengeText, 400);
      const type = cleanText(body?.challengeType, 24) || "truth";
      const intensity = cleanText(body?.intensity, 16) || "mild";
      const category = cleanText(body?.category, 40) || "Funny";
      if (title.length < 2 || text.length < 5) {
        res.status(400).json({ error: "Provide both a title and challenge text." });
        return;
      }
      const { data, error } = await supabaseAdmin2.from("ai_fallback_challenges").insert({
        challenge_type: type,
        category,
        intensity,
        title,
        challenge_text: text,
        estimated_duration: "30 sec",
        target_type: type === "group_challenge" ? "everyone" : "single",
        requires_answer: true
      }).select("*").single();
      if (error) {
        res.status(500).json({ error: "Could not save that question. Please try again." });
        return;
      }
      res.json({ ok: true, fallback: data });
      return;
    }
    res.status(400).json({ error: "Unsupported admin Circle action." });
  });
}

// server.ts
dotenv.config();
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var MIN_PASSWORD_LENGTH = 6;
var MAX_PASSWORD_LENGTH = 128;
var MAX_RAW_CONTENT_LENGTH = 2e3;
var UUID_RE4 = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var ALLOWED_CATEGORIES = /* @__PURE__ */ new Set(["question", "compliment", "confession", "general"]);
var ALLOWED_MESSAGE_STATUSES = /* @__PURE__ */ new Set(["active", "flagged", "removed"]);
var ALLOWED_REPORT_STATUSES = /* @__PURE__ */ new Set(["open", "reviewed", "resolved", "dismissed"]);
var ADMIN_MUTATION_ACTIONS = /* @__PURE__ */ new Set(["suspend-user", "update-message-status", "update-report-status"]);
function cleanEnv(value) {
  return (value || "").trim().replace(/^["']|["']$/g, "").trim();
}
function normalizeSupabaseUrl(raw) {
  const trimmed = cleanEnv(raw).replace(/\/+$/, "");
  const dashboardMatch = trimmed.match(
    /^https?:\/\/(?:app\.)?supabase\.(?:com|io)\/(?:dashboard\/)?project\/([a-z0-9]+)/i
  );
  if (dashboardMatch?.[1]) {
    return `https://${dashboardMatch[1].toLowerCase()}.supabase.co`;
  }
  return trimmed.replace(/\/(rest|auth|storage|functions)\/v1$/i, "");
}
function isPlaceholder(value) {
  return /^(YOUR_|MY_|<)/i.test(value) || value.includes("YOUR_SUPABASE") || value.includes("MY_SUPABASE");
}
function isUuid2(value) {
  return UUID_RE4.test(value.trim());
}
var PORT = Number(process.env.PORT || 3e3);
var SUPABASE_URL = normalizeSupabaseUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "");
var SUPABASE_ANON_KEY = cleanEnv(process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "");
var SUPABASE_SERVICE_ROLE_KEY = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY || "");
var INTERNAL_AUTH_DOMAIN = "accounts.hushdrop.internal";
var SALT = process.env.MODERATION_SALT || crypto4.randomBytes(16).toString("hex");
var VAPID_PUBLIC_KEY = cleanEnv(process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || "");
var VAPID_PRIVATE_KEY = cleanEnv(process.env.VAPID_PRIVATE_KEY || "");
var VAPID_SUBJECT = cleanEnv(process.env.VAPID_SUBJECT || "mailto:support@hushdrop.app");
var hasVapidKeys = Boolean(
  VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY && !isPlaceholder(VAPID_PUBLIC_KEY) && !isPlaceholder(VAPID_PRIVATE_KEY)
);
if (hasVapidKeys) {
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  } catch {
  }
}
var hasValidUrl = (() => {
  if (!SUPABASE_URL || isPlaceholder(SUPABASE_URL)) return false;
  try {
    const parsed = new URL(SUPABASE_URL);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
})();
var hasSupabaseAdmin = Boolean(
  hasValidUrl && SUPABASE_SERVICE_ROLE_KEY && !isPlaceholder(SUPABASE_SERVICE_ROLE_KEY) && SUPABASE_ANON_KEY && !isPlaceholder(SUPABASE_ANON_KEY)
);
function isMissingRpcError(err) {
  if (!err || typeof err !== "object") return false;
  const e = err;
  const code = typeof e.code === "string" ? e.code : "";
  const msg = typeof e.message === "string" ? e.message : "";
  return code === "PGRST202" || code === "42883" || /could not find the function public\./i.test(msg);
}
function formatSupabaseError(err, fallback) {
  const msg = err && typeof err === "object" && "message" in err && typeof err.message === "string" ? String(err.message) : "";
  if (/<!doctype html|<html/i.test(msg)) {
    return "We could not reach your account data right now. Please try again in a moment.";
  }
  if (/unexpected end of json input|json parse error|unexpected token/i.test(msg)) {
    return "We received an incomplete reply. Please try again in a moment.";
  }
  if (isMissingRpcError(err)) {
    return "This feature is still being set up. Please try again later.";
  }
  if (/invalid schema:\s*private/i.test(msg)) {
    return "Sign-in is still being set up. Please try again later.";
  }
  if (err && typeof err === "object" && "code" in err && err.code === "42501") {
    return "Access to this feature is still being turned on. Please try again later.";
  }
  if (/could not find the table 'public\.profiles'|relation "public\.profiles" does not exist/i.test(msg)) {
    return "Accounts are still being set up. Please check back soon.";
  }
  if (/could not find the table 'public\.(push_subscriptions|notification_preferences)'|relation "public\.(push_subscriptions|notification_preferences)" does not exist/i.test(
    msg
  )) {
    return "Phone alerts are still being set up. Please check back soon.";
  }
  if (err && typeof err === "object" && "code" in err && err.code === "23503") {
    return "Please sign out, log back in, and try again.";
  }
  return fallback;
}
var supabaseAdmin = hasSupabaseAdmin ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
}) : null;
var supabasePublic = hasSupabaseAdmin ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
}) : null;
var rateBuckets = /* @__PURE__ */ new Map();
function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  return Array.isArray(forwarded) ? forwarded[0] : typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.socket.remoteAddress || "unknown";
}
function hashBucket(scope, key) {
  return crypto4.createHash("sha256").update(`${SALT}:${scope}:${key.toLowerCase()}`).digest("hex");
}
function checkMemoryRateLimit(key, windowMs, maxRequests) {
  const now = Date.now();
  const entry = rateBuckets.get(key) || { timestamps: [] };
  const recent = entry.timestamps.filter((t) => now - t < windowMs);
  if (recent.length >= maxRequests) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1e3));
    rateBuckets.set(key, { timestamps: recent });
    return { allowed: false, retryAfterSec };
  }
  recent.push(now);
  rateBuckets.set(key, { timestamps: recent });
  return { allowed: true, retryAfterSec: 0 };
}
async function enforceRateLimit(bucketKey, maxHits, windowSeconds) {
  if (supabaseAdmin) {
    const { data: rl, error: rlErr } = await supabaseAdmin.rpc("consume_rate_limit", {
      p_bucket_key: bucketKey,
      p_max_hits: maxHits,
      p_window_seconds: windowSeconds
    });
    if (!rlErr && rl?.[0]) {
      if (!rl[0].allowed) {
        return {
          ok: false,
          status: 429,
          error: "Too many requests. Please wait a moment and try again.",
          retryAfterSec: Math.max(1, Number(rl[0].retry_after_sec || 60))
        };
      }
      return { ok: true };
    }
    if (rlErr && !isMissingRpcError(rlErr)) {
      return {
        ok: false,
        status: 503,
        error: formatSupabaseError(rlErr, "Service is temporarily unavailable. Please try again shortly.")
      };
    }
  }
  const mem = checkMemoryRateLimit(bucketKey, windowSeconds * 1e3, maxHits);
  if (!mem.allowed) {
    return {
      ok: false,
      status: 429,
      error: "Too many requests. Please wait a moment and try again.",
      retryAfterSec: mem.retryAfterSec
    };
  }
  return { ok: true };
}
function sendRateLimitResponse(res, limited) {
  if (limited.retryAfterSec) {
    res.setHeader("Retry-After", String(limited.retryAfterSec));
  }
  res.status(limited.status).json({ error: limited.error });
}
function sha256Recovery(code) {
  return crypto4.createHash("sha256").update(`hushdrop-recovery:${normalizeRecoveryCode(code)}`).digest("hex");
}
function timingSafeEqualHex(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto4.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateBuckets.entries()) {
    const active = entry.timestamps.filter((t) => now - t < 15 * 6e4);
    if (active.length === 0) rateBuckets.delete(key);
    else rateBuckets.set(key, { timestamps: active });
  }
}, 5 * 6e4).unref();
async function verifyAdminCaller(req) {
  if (!supabaseAdmin) {
    return { ok: false, status: 503, error: "Supabase is not configured on the server yet." };
  }
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return { ok: false, status: 401, error: "Authentication required." };
  }
  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userData.user) {
    return { ok: false, status: 401, error: "Invalid or expired session." };
  }
  const { data: actor, error: actorErr } = await supabaseAdmin.from("profiles").select("role, is_suspended").eq("id", userData.user.id).maybeSingle();
  if (actorErr || !actor || actor.role !== "admin" || actor.is_suspended) {
    return { ok: false, status: 403, error: "Administrator privileges required." };
  }
  return { ok: true, userId: userData.user.id };
}
async function writeAdminAuditLog(actorId, action, targetType, targetId, details) {
  if (!supabaseAdmin) return;
  try {
    await supabaseAdmin.from("admin_audit_logs").insert({
      actor_id: actorId,
      action,
      target_type: targetType,
      target_id: targetId,
      details
    });
  } catch {
  }
}
async function dispatchServerPush(userId, event, targetId) {
  if (!supabaseAdmin || !hasVapidKeys) {
    return { sent: 0, removed: 0, skipped: "not_configured" };
  }
  if (!isUuid2(userId)) {
    return { sent: 0, removed: 0, skipped: "invalid_user" };
  }
  const rl = await enforceRateLimit(hashBucket("push-deliver", userId), 20, 60);
  if (!rl.ok) {
    return { sent: 0, removed: 0, skipped: "rate_limited" };
  }
  const { data: prefs } = await supabaseAdmin.from("notification_preferences").select("*").eq("user_id", userId).maybeSingle();
  if (prefs) {
    if (prefs.push_enabled === false) {
      return { sent: 0, removed: 0, skipped: "disabled_by_user" };
    }
    if (event === "new_message" && prefs.notify_new_message === false) {
      return { sent: 0, removed: 0, skipped: "disabled_by_user" };
    }
    if (event === "reaction" && prefs.notify_reaction === false) {
      return { sent: 0, removed: 0, skipped: "disabled_by_user" };
    }
    if (event === "response" && prefs.notify_response === false) {
      return { sent: 0, removed: 0, skipped: "disabled_by_user" };
    }
    if (event === "account" && prefs.notify_account === false) {
      return { sent: 0, removed: 0, skipped: "disabled_by_user" };
    }
    if ((event === "quiz_attempt" || event === "hot_seat_answer" || event === "challenge_response") && prefs.notify_game_activity === false) {
      return { sent: 0, removed: 0, skipped: "disabled_by_user" };
    }
    if (event === "daily_drop" && prefs.notify_daily_drop === false) {
      return { sent: 0, removed: 0, skipped: "disabled_by_user" };
    }
    if (event === "achievement" && prefs.notify_achievement === false) {
      return { sent: 0, removed: 0, skipped: "disabled_by_user" };
    }
  }
  const { data: subs, error: subsErr } = await supabaseAdmin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", userId).limit(20);
  if (subsErr || !subs || subs.length === 0) {
    return { sent: 0, removed: 0, skipped: "no_subscriptions" };
  }
  const payload = JSON.stringify(buildPushPayload(event, targetId));
  let sent = 0;
  const expiredIds = [];
  await Promise.all(
    subs.map(async (row) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: String(row.endpoint),
            keys: { p256dh: String(row.p256dh), auth: String(row.auth) }
          },
          payload,
          { TTL: 86400, urgency: event === "new_message" ? "high" : "normal" }
        );
        sent += 1;
      } catch (err) {
        const statusCode = err && typeof err === "object" && "statusCode" in err ? Number(err.statusCode) : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(String(row.id));
        }
      }
    })
  );
  if (expiredIds.length > 0) {
    await supabaseAdmin.from("push_subscriptions").delete().in("id", expiredIds);
  }
  return { sent, removed: expiredIds.length };
}
async function verifyAuthenticatedCaller(req) {
  if (!supabaseAdmin) {
    return { ok: false, status: 503, error: "Supabase is not configured on the server yet." };
  }
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return { ok: false, status: 401, error: "Authentication required." };
  }
  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !userData.user) {
    return { ok: false, status: 401, error: "Invalid or expired session." };
  }
  return { ok: true, userId: userData.user.id };
}
async function bootstrap() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "16kb" }));
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    if (req.path.startsWith("/api/auth") || req.path.startsWith("/api/admin") || req.path.startsWith("/api/push")) {
      res.setHeader("Cache-Control", "no-store");
    }
    next();
  });
  app.use((err, _req, res, next) => {
    if (err instanceof SyntaxError && "body" in err) {
      res.status(400).json({ error: "Invalid JSON request body." });
      return;
    }
    next(err);
  });
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, supabaseConfigured: hasSupabaseAdmin });
  });
  const handleCheckUsername = async (req, res) => {
    const rate = await enforceRateLimit(hashBucket("check", getClientIp(req)), 30, 60);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }
    const body = req.body;
    const raw = typeof req.query.username === "string" ? req.query.username : typeof body?.username === "string" ? body.username : "";
    const check = validateUsername(raw);
    const candidates = generateUsernameSuggestions(raw);
    const taken = /* @__PURE__ */ new Set(["nathan", "maya", "devon"]);
    if (supabaseAdmin && (check.normalized.length >= 3 || candidates.length > 0)) {
      const lookup = Array.from(
        new Set([check.normalized, ...candidates.map((c) => c.handle)].filter((h) => h.length >= 3))
      );
      if (lookup.length > 0) {
        const { data, error: lookupErr } = await supabaseAdmin.from("public_profiles").select("username").in("username", lookup);
        if (lookupErr) {
          console.error("[auth/check-username] lookup failed:", lookupErr.code || "unknown", lookupErr.message || "");
          res.status(503).json({
            error: "Could not check username right now. Please try again."
          });
          return;
        }
        for (const row of data || []) {
          taken.add(String(row.username).toLowerCase());
        }
      }
    }
    const suggestionStatuses = candidates.map((c) => ({
      ...c,
      available: !taken.has(c.handle)
    }));
    const suggestions = suggestionStatuses.filter((c) => c.available);
    if (!check.valid) {
      res.json({
        valid: false,
        available: false,
        normalized: check.normalized,
        error: check.error || null,
        suggestions,
        suggestionStatuses
      });
      return;
    }
    const isTaken = taken.has(check.normalized);
    res.json({
      valid: true,
      available: !isTaken,
      normalized: check.normalized,
      error: isTaken ? `"${raw.trim()}" is already taken. Try one of these:` : null,
      suggestions,
      suggestionStatuses
    });
  };
  app.get("/api/auth/check-username", handleCheckUsername);
  app.post("/api/auth/check-username", handleCheckUsername);
  app.post("/api/auth/signup", async (req, res) => {
    const rate = await enforceRateLimit(hashBucket("signup", getClientIp(req)), 8, 300);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }
    if (!supabaseAdmin || !supabasePublic) {
      res.status(503).json({
        error: "Sign-ups are not ready yet. Please try again in a little while."
      });
      return;
    }
    const body = req.body;
    const rawUsername = typeof body?.username === "string" ? body.username : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const check = validateUsername(rawUsername);
    if (!check.valid) {
      res.status(400).json({ error: check.error || "Choose a valid username." });
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      res.status(400).json({ error: "Choose a password with at least 6 characters." });
      return;
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      res.status(400).json({ error: "Password must be 128 characters or fewer." });
      return;
    }
    const { data: existing, error: existingErr } = await supabaseAdmin.from("profiles").select("id").eq("username", check.normalized).maybeSingle();
    if (existingErr) {
      res.status(502).json({
        error: formatSupabaseError(existingErr, "Account registration is temporarily unavailable.")
      });
      return;
    }
    if (existing) {
      res.status(409).json({ error: "That username is already taken. Try one of the suggestions below." });
      return;
    }
    const internalEmail = `u.${crypto4.randomUUID()}@${INTERNAL_AUTH_DOMAIN}`;
    const recoveryCode = generateRecoveryCode();
    const recoveryCodeHash = sha256Recovery(recoveryCode);
    const displayName = rawUsername.trim().replace(/^@+/, "").slice(0, 50) || check.normalized;
    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email: internalEmail,
      password,
      email_confirm: true,
      user_metadata: { username: check.normalized, display_name: displayName }
    });
    if (createErr || !created.user) {
      res.status(400).json({ error: formatSupabaseError(createErr, "Could not create account. Please try again.") });
      return;
    }
    const { error: profileErr } = await supabaseAdmin.from("profiles").insert({
      id: created.user.id,
      username: check.normalized,
      display_name: displayName,
      avatar_url: "",
      bio: "",
      theme: "violet",
      prompt_text: "Send an anonymous message.",
      accepting_messages: true,
      role: "user",
      is_suspended: false
    });
    if (profileErr) {
      await supabaseAdmin.auth.admin.deleteUser(created.user.id);
      res.status(profileErr.code === "23505" ? 409 : 500).json({
        error: profileErr.code === "23505" ? "That username is already taken." : "Could not create account. Please try again."
      });
      return;
    }
    const { error: mapErr } = await supabaseAdmin.rpc("create_auth_mapping", {
      p_user_id: created.user.id,
      p_username: check.normalized,
      p_internal_email: internalEmail,
      p_recovery_code_hash: recoveryCodeHash
    });
    if (mapErr) {
      await supabaseAdmin.auth.admin.deleteUser(created.user.id);
      res.status(isMissingRpcError(mapErr) ? 503 : 500).json({
        error: formatSupabaseError(mapErr, "Could not create account. Please try again.")
      });
      return;
    }
    let signInResult = await supabasePublic.auth.signInWithPassword({
      email: internalEmail,
      password
    });
    if (signInResult.error || !signInResult.data?.session) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      signInResult = await supabasePublic.auth.signInWithPassword({
        email: internalEmail,
        password
      });
    }
    if (signInResult.error || !signInResult.data?.session) {
      console.error(
        "[auth/signup] post-signup signInWithPassword failed:",
        signInResult.error?.code || "no_session",
        signInResult.error?.message || ""
      );
    }
    const activeSession = signInResult.data?.session || null;
    res.json({
      username: check.normalized,
      recoveryCode,
      sessionReady: Boolean(activeSession),
      session: activeSession ? {
        access_token: activeSession.access_token,
        refresh_token: activeSession.refresh_token
      } : null
    });
  });
  app.post("/api/auth/login", async (req, res) => {
    const ip = getClientIp(req);
    const ipRate = await enforceRateLimit(hashBucket("login", ip), 12, 60);
    if (!ipRate.ok) {
      sendRateLimitResponse(res, ipRate);
      return;
    }
    if (!supabaseAdmin || !supabasePublic) {
      res.status(503).json({
        error: "Log-in is not ready yet. Please try again in a little while."
      });
      return;
    }
    const body = req.body;
    const rawUsername = typeof body?.username === "string" ? body.username : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const normalized = normalizeHandle(rawUsername);
    if (!/^[a-z0-9_]{3,24}$/.test(normalized) || !password || password.length > MAX_PASSWORD_LENGTH) {
      res.status(401).json({ error: "Username or password is incorrect." });
      return;
    }
    const acctRate = await enforceRateLimit(hashBucket("login-acct", `${ip}:${normalized}`), 8, 300);
    if (!acctRate.ok) {
      sendRateLimitResponse(res, acctRate);
      return;
    }
    const { data: mappingRows, error: mapErr } = await supabaseAdmin.rpc(
      "get_auth_mapping_by_username",
      { p_username: normalized }
    );
    if (mapErr) {
      console.error("[auth/login] mapping RPC failed:", mapErr.code || "unknown", mapErr.message || "");
      res.status(isMissingRpcError(mapErr) ? 503 : 502).json({
        error: formatSupabaseError(mapErr, "Authentication service is temporarily unavailable.")
      });
      return;
    }
    const mapping = Array.isArray(mappingRows) ? mappingRows[0] || null : null;
    if (!mapping) {
      res.status(401).json({ error: "Username or password is incorrect." });
      return;
    }
    const { data: signInData, error: signInErr } = await supabasePublic.auth.signInWithPassword({
      email: mapping.internal_email,
      password
    });
    if (signInErr || !signInData.session) {
      res.status(401).json({ error: "Username or password is incorrect." });
      return;
    }
    res.json({
      username: mapping.username,
      session: {
        access_token: signInData.session.access_token,
        refresh_token: signInData.session.refresh_token
      }
    });
  });
  app.post("/api/auth/recovery", async (req, res) => {
    const ip = getClientIp(req);
    const rate = await enforceRateLimit(hashBucket("recovery", ip), 6, 300);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: "Supabase is not configured on the server yet." });
      return;
    }
    const body = req.body;
    const action = typeof body?.action === "string" ? body.action : "";
    if (action === "reset-with-recovery-code") {
      const username = normalizeHandle(typeof body?.username === "string" ? body.username : "");
      const recoveryCode = typeof body?.recoveryCode === "string" ? body.recoveryCode : "";
      const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";
      if (!/^[a-z0-9_]{3,24}$/.test(username) || normalizeRecoveryCode(recoveryCode).length < 8) {
        res.status(401).json({ error: "Username or recovery code is incorrect." });
        return;
      }
      if (newPassword.length < MIN_PASSWORD_LENGTH) {
        res.status(400).json({ error: "New password must be at least 6 characters." });
        return;
      }
      if (newPassword.length > MAX_PASSWORD_LENGTH) {
        res.status(400).json({ error: "Password must be 128 characters or fewer." });
        return;
      }
      const acctRate = await enforceRateLimit(hashBucket("recover-acct", `${ip}:${username}`), 5, 900);
      if (!acctRate.ok) {
        sendRateLimitResponse(res, acctRate);
        return;
      }
      const codeHash = sha256Recovery(recoveryCode);
      const { data: mappingRows, error: mapErr } = await supabaseAdmin.rpc(
        "get_auth_mapping_by_username",
        { p_username: username }
      );
      if (mapErr) {
        res.status(isMissingRpcError(mapErr) ? 503 : 502).json({
          error: formatSupabaseError(mapErr, "Recovery service is temporarily unavailable.")
        });
        return;
      }
      const mapping = Array.isArray(mappingRows) ? mappingRows[0] || null : null;
      const storedHash = typeof mapping?.recovery_code_hash === "string" ? mapping.recovery_code_hash : "";
      if (!mapping || !timingSafeEqualHex(storedHash, codeHash)) {
        res.status(401).json({ error: "Username or recovery code is incorrect." });
        return;
      }
      const nextCode = generateRecoveryCode();
      const nextHash = sha256Recovery(nextCode);
      const { error: pwErr } = await supabaseAdmin.auth.admin.updateUserById(mapping.user_id, {
        password: newPassword
      });
      if (pwErr) {
        res.status(500).json({ error: "Could not update password. Please try again." });
        return;
      }
      const { error: rotErr } = await supabaseAdmin.rpc("update_recovery_code_hash", {
        p_user_id: mapping.user_id,
        p_recovery_code_hash: nextHash
      });
      if (rotErr) {
        res.status(500).json({ error: "Password updated, please rotate your recovery code in settings." });
        return;
      }
      res.json({ ok: true, recoveryCode: nextCode });
      return;
    }
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    const { data: authData, error: userErr } = await supabaseAdmin.auth.getUser(token);
    if (userErr || !authData.user) {
      res.status(401).json({ error: "Invalid or expired session." });
      return;
    }
    const userId = authData.user.id;
    const userRate = await enforceRateLimit(hashBucket("recovery-user", userId), 15, 300);
    if (!userRate.ok) {
      sendRateLimitResponse(res, userRate);
      return;
    }
    if (action === "rotate-recovery-code") {
      const recoveryCode = generateRecoveryCode();
      const { error: rotErr } = await supabaseAdmin.rpc("update_recovery_code_hash", {
        p_user_id: userId,
        p_recovery_code_hash: sha256Recovery(recoveryCode)
      });
      if (rotErr) {
        res.status(500).json({ error: formatSupabaseError(rotErr, "Could not create recovery code.") });
        return;
      }
      void dispatchServerPush(userId, "account").catch(() => {
      });
      res.json({ ok: true, recoveryCode });
      return;
    }
    if (action === "update-backup-email") {
      const email = typeof body?.email === "string" ? body.email.trim().slice(0, 254) : "";
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: "Enter a valid backup email address." });
        return;
      }
      const { error: emailErr } = await supabaseAdmin.rpc("update_backup_email", {
        p_user_id: userId,
        p_backup_email: email || ""
      });
      if (emailErr) {
        res.status(500).json({ error: formatSupabaseError(emailErr, "Could not save backup email.") });
        return;
      }
      void dispatchServerPush(userId, "account").catch(() => {
      });
      res.json({ ok: true, backupEmail: email });
      return;
    }
    if (action === "get-recovery-status") {
      const { data: statusRows, error: statusErr } = await supabaseAdmin.rpc("get_recovery_status", {
        p_user_id: userId
      });
      if (statusErr) {
        res.status(500).json({ error: formatSupabaseError(statusErr, "Could not load recovery status.") });
        return;
      }
      const status = Array.isArray(statusRows) ? statusRows[0] || null : null;
      res.json({
        hasRecoveryCode: Boolean(status?.has_recovery_code),
        backupEmail: status?.backup_email || ""
      });
      return;
    }
    res.status(400).json({ error: "Unsupported recovery action." });
  });
  app.post("/api/validate-message", async (req, res) => {
    const body = req.body;
    const content = typeof body?.content === "string" ? body.content : "";
    const recipientUsername = typeof body?.recipientUsername === "string" ? body.recipientUsername.trim().toLowerCase() : "";
    const honeypot = typeof body?.website === "string" ? body.website.trim() : "";
    if (honeypot.length > 0) {
      res.status(400).json({ allowed: false, code: "spam", reason: "Submission blocked by spam filter." });
      return;
    }
    if (content.length > MAX_RAW_CONTENT_LENGTH) {
      res.status(400).json({ allowed: false, code: "validation", reason: "Message is too long." });
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(recipientUsername)) {
      res.status(400).json({ allowed: false, code: "invalid_recipient", reason: "Invalid recipient handle." });
      return;
    }
    const rate = await enforceRateLimit(hashBucket("msg", `${getClientIp(req)}:${recipientUsername}`), 6, 60);
    if (!rate.ok) {
      if (rate.retryAfterSec) res.setHeader("Retry-After", String(rate.retryAfterSec));
      res.status(rate.status).json({
        allowed: false,
        code: "rate_limited",
        reason: rate.error
      });
      return;
    }
    const result = moderateMessageInput(content);
    if (!result.allowed) {
      res.status(400).json({
        allowed: false,
        code: result.flagged ? "moderation" : "validation",
        reason: result.reason,
        maxLength: MESSAGE_MAX_LENGTH
      });
      return;
    }
    res.json({ allowed: true, sanitized: result.sanitized, flagged: result.flagged });
  });
  app.post("/api/send-message", async (req, res) => {
    const body = req.body;
    const rawRecipient = typeof body?.recipientUsername === "string" ? body.recipientUsername : "";
    const content = typeof body?.content === "string" ? body.content : "";
    const categoryRaw = typeof body?.category === "string" ? body.category : "general";
    const category = ALLOWED_CATEGORIES.has(categoryRaw) ? categoryRaw : "general";
    const honeypot = typeof body?.website === "string" ? body.website.trim() : "";
    if (honeypot.length > 0) {
      res.status(400).json({ error: "Submission blocked by spam filter." });
      return;
    }
    if (content.length > MAX_RAW_CONTENT_LENGTH) {
      res.status(400).json({ error: "Message is too long." });
      return;
    }
    const handleCheck = validateUsername(rawRecipient);
    if (!handleCheck.valid) {
      res.status(400).json({ error: "Invalid recipient handle." });
      return;
    }
    const ip = getClientIp(req);
    const visitorRate = await enforceRateLimit(hashBucket("send", `${ip}:${handleCheck.normalized}`), 6, 60);
    if (!visitorRate.ok) {
      sendRateLimitResponse(res, visitorRate);
      return;
    }
    const recipientRate = await enforceRateLimit(hashBucket("send-recipient", handleCheck.normalized), 30, 60);
    if (!recipientRate.ok) {
      sendRateLimitResponse(res, recipientRate);
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: "Supabase is not configured on the server yet." });
      return;
    }
    const { data: recipient, error: recErr } = await supabaseAdmin.from("profiles").select("id, username, prompt_text, accepting_messages, is_suspended").eq("username", handleCheck.normalized).maybeSingle();
    if (recErr) {
      res.status(503).json({ error: formatSupabaseError(recErr, "Could not deliver message right now.") });
      return;
    }
    if (!recipient || recipient.is_suspended) {
      res.status(404).json({ error: "Recipient not found." });
      return;
    }
    if (!recipient.accepting_messages) {
      res.status(403).json({ error: "This user is temporarily paused from receiving messages." });
      return;
    }
    const { data: blocks } = await supabaseAdmin.from("blocked_users").select("blocked_tag").eq("user_id", recipient.id).not("blocked_tag", "is", null);
    const blockedTags = (blocks || []).map((b) => String(b.blocked_tag || "")).filter(Boolean);
    const mod = moderateMessageInput(content, blockedTags);
    if (!mod.allowed) {
      res.status(400).json({ error: mod.reason || "Message could not be sent." });
      return;
    }
    const { data: inserted, error: insertErr } = await supabaseAdmin.from("messages").insert({
      recipient_id: recipient.id,
      recipient_username: recipient.username,
      content: mod.sanitized,
      category,
      prompt_text: String(recipient.prompt_text || "Send an anonymous message.").slice(0, 140),
      status: "active",
      is_read: false,
      is_favorite: false,
      is_reported: false
    }).select("id").single();
    if (insertErr || !inserted) {
      res.status(500).json({ error: "Could not deliver message right now." });
      return;
    }
    void dispatchServerPush(recipient.id, "new_message").catch(() => {
    });
    res.status(201).json({ ok: true, id: inserted.id });
  });
  app.post("/api/admin/actions", async (req, res) => {
    const authCheck = await verifyAdminCaller(req);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ error: authCheck.error });
      return;
    }
    if (!supabaseAdmin) return;
    const body = req.body;
    const action = typeof body?.action === "string" ? body.action : "";
    const isMutation = ADMIN_MUTATION_ACTIONS.has(action);
    const rate = await enforceRateLimit(
      hashBucket(`admin-${isMutation ? "write" : "read"}`, authCheck.userId),
      isMutation ? 20 : 60,
      60
    );
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }
    if (action === "stats") {
      const [usersRes, msgsRes, reportsRes, suspendedRes] = await Promise.all([
        supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
        supabaseAdmin.from("messages").select("id", { count: "exact", head: true }),
        supabaseAdmin.from("reports").select("id", { count: "exact", head: true }).eq("status", "open"),
        supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }).eq("is_suspended", true)
      ]);
      res.json({
        totalUsers: usersRes.count || 0,
        totalMessages: msgsRes.count || 0,
        openReports: reportsRes.count || 0,
        suspendedAccounts: suspendedRes.count || 0
      });
      return;
    }
    if (action === "list-users") {
      const { data, error } = await supabaseAdmin.from("profiles").select("id, username, display_name, avatar_url, bio, theme, prompt_text, accepting_messages, role, is_suspended, created_at, updated_at").order("created_at", { ascending: false }).limit(100);
      if (error) {
        res.status(500).json({ error: "Failed to load users." });
        return;
      }
      res.json({ users: data || [] });
      return;
    }
    if (action === "suspend-user") {
      const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
      if (!isUuid2(userId) || typeof body?.isSuspended !== "boolean") {
        res.status(400).json({ error: "Invalid suspension request." });
        return;
      }
      if (userId === authCheck.userId && body.isSuspended) {
        res.status(400).json({ error: "You cannot suspend your own admin account." });
        return;
      }
      const { data: updated, error } = await supabaseAdmin.from("profiles").update({ is_suspended: body.isSuspended }).eq("id", userId).select("id, is_suspended").maybeSingle();
      if (error) {
        res.status(500).json({ error: "Failed to update account status." });
        return;
      }
      if (!updated) {
        res.status(404).json({ error: "User not found." });
        return;
      }
      await writeAdminAuditLog(
        authCheck.userId,
        body.isSuspended ? "suspend_user" : "reinstate_user",
        "user",
        userId,
        { is_suspended: body.isSuspended }
      );
      void dispatchServerPush(userId, "account").catch(() => {
      });
      res.json({ ok: true });
      return;
    }
    if (action === "list-messages") {
      const { data, error } = await supabaseAdmin.from("messages").select("id, recipient_id, recipient_username, content, category, prompt_text, status, is_read, is_favorite, is_reported, response_text, response_theme, created_at, updated_at").order("created_at", { ascending: false }).limit(100);
      if (error) {
        res.status(500).json({ error: "Failed to load messages." });
        return;
      }
      res.json({ messages: data || [] });
      return;
    }
    if (action === "update-message-status") {
      const messageId = typeof body?.messageId === "string" ? body.messageId.trim() : "";
      const status = typeof body?.status === "string" ? body.status : "";
      if (!isUuid2(messageId) || !ALLOWED_MESSAGE_STATUSES.has(status)) {
        res.status(400).json({ error: "Invalid message status." });
        return;
      }
      const { data: updated, error } = await supabaseAdmin.from("messages").update({ status }).eq("id", messageId).select("id, status").maybeSingle();
      if (error) {
        res.status(500).json({ error: "Failed to update message status." });
        return;
      }
      if (!updated) {
        res.status(404).json({ error: "Message not found." });
        return;
      }
      await writeAdminAuditLog(authCheck.userId, "update_message_status", "message", messageId, { status });
      res.json({ ok: true });
      return;
    }
    if (action === "list-reports") {
      const { data, error } = await supabaseAdmin.from("reports").select("id, message_id, reporter_id, reported_username, reason, details, status, created_at, updated_at").order("created_at", { ascending: false }).limit(100);
      if (error) {
        res.status(500).json({ error: "Failed to load reports." });
        return;
      }
      res.json({ reports: data || [] });
      return;
    }
    if (action === "update-report-status") {
      const reportId = typeof body?.reportId === "string" ? body.reportId.trim() : "";
      const status = typeof body?.status === "string" ? body.status : "";
      if (!isUuid2(reportId) || !ALLOWED_REPORT_STATUSES.has(status)) {
        res.status(400).json({ error: "Invalid report status." });
        return;
      }
      const { data: updated, error } = await supabaseAdmin.from("reports").update({ status }).eq("id", reportId).select("id, status").maybeSingle();
      if (error) {
        res.status(500).json({ error: "Failed to update report." });
        return;
      }
      if (!updated) {
        res.status(404).json({ error: "Report not found." });
        return;
      }
      await writeAdminAuditLog(authCheck.userId, "update_report_status", "report", reportId, { status });
      res.json({ ok: true });
      return;
    }
    res.status(400).json({ error: "Unsupported admin action." });
  });
  app.post("/api/push", async (req, res) => {
    const body = req.body;
    const action = typeof body?.action === "string" ? body.action : "";
    if (action === "config") {
      res.json({ configured: hasVapidKeys, publicKey: hasVapidKeys ? VAPID_PUBLIC_KEY : "" });
      return;
    }
    const auth = await verifyAuthenticatedCaller(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }
    if (!supabaseAdmin) return;
    const rate = await enforceRateLimit(hashBucket("push-api", auth.userId), 30, 60);
    if (!rate.ok) {
      sendRateLimitResponse(res, rate);
      return;
    }
    if (action === "subscribe") {
      const subObj = body?.subscription && typeof body.subscription === "object" ? body.subscription : {};
      const valid = validatePushSubscriptionInput({
        ...subObj,
        deviceLabel: body?.deviceLabel,
        userAgent: body?.userAgent
      });
      if (!valid.ok) {
        res.status(400).json({ error: valid.error });
        return;
      }
      const { error: deleteErr } = await supabaseAdmin.from("push_subscriptions").delete().eq("endpoint", valid.endpoint).neq("user_id", auth.userId);
      if (deleteErr) {
        console.error("[push/subscribe-cleanup]", deleteErr.code, deleteErr.message);
        res.status(500).json({ error: formatSupabaseError(deleteErr, "Could not save notification subscription.") });
        return;
      }
      const { data, error } = await supabaseAdmin.from("push_subscriptions").upsert(
        {
          user_id: auth.userId,
          endpoint: valid.endpoint,
          p256dh: valid.p256dh,
          auth: valid.auth,
          device_label: valid.deviceLabel,
          user_agent: valid.userAgent
        },
        { onConflict: "endpoint" }
      ).select("id, user_id, endpoint, device_label, created_at, updated_at").single();
      if (error || !data) {
        if (error) console.error("[push/subscribe]", error.code, error.message);
        res.status(500).json({ error: formatSupabaseError(error, "Could not save notification subscription.") });
        return;
      }
      res.json({ ok: true, subscription: data });
      return;
    }
    if (action === "unsubscribe") {
      const subscriptionId = typeof body?.subscriptionId === "string" ? body.subscriptionId.trim() : "";
      const endpoint = typeof body?.endpoint === "string" ? body.endpoint.trim() : "";
      if (subscriptionId && isUuid2(subscriptionId)) {
        await supabaseAdmin.from("push_subscriptions").delete().eq("id", subscriptionId).eq("user_id", auth.userId);
        res.json({ ok: true });
        return;
      }
      if (endpoint && endpoint.startsWith("https://") && endpoint.length <= 2048) {
        await supabaseAdmin.from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", auth.userId);
        res.json({ ok: true });
        return;
      }
      res.status(400).json({ error: "Provide a valid subscription ID or endpoint." });
      return;
    }
    if (action === "list-devices") {
      const { data, error } = await supabaseAdmin.from("push_subscriptions").select("id, user_id, endpoint, device_label, created_at, updated_at").eq("user_id", auth.userId).order("updated_at", { ascending: false }).limit(20);
      if (error) {
        res.status(500).json({ error: formatSupabaseError(error, "Could not load registered devices.") });
        return;
      }
      res.json({ devices: data || [] });
      return;
    }
    if (action === "get-preferences") {
      const { data } = await supabaseAdmin.from("notification_preferences").select("push_enabled, notify_new_message, notify_reaction, notify_response, notify_account").eq("user_id", auth.userId).maybeSingle();
      res.json({
        preferences: data || {
          push_enabled: true,
          notify_new_message: true,
          notify_reaction: true,
          notify_response: true,
          notify_account: true
        }
      });
      return;
    }
    if (action === "update-preferences") {
      const { data, error } = await supabaseAdmin.from("notification_preferences").upsert(
        {
          user_id: auth.userId,
          push_enabled: typeof body?.pushEnabled === "boolean" ? body.pushEnabled : true,
          notify_new_message: typeof body?.notifyNewMessage === "boolean" ? body.notifyNewMessage : true,
          notify_reaction: typeof body?.notifyReaction === "boolean" ? body.notifyReaction : true,
          notify_response: typeof body?.notifyResponse === "boolean" ? body.notifyResponse : true,
          notify_account: typeof body?.notifyAccount === "boolean" ? body.notifyAccount : true
        },
        { onConflict: "user_id" }
      ).select("push_enabled, notify_new_message, notify_reaction, notify_response, notify_account").single();
      if (error || !data) {
        if (error) console.error("[push/update-preferences]", error.code, error.message);
        res.status(500).json({ error: formatSupabaseError(error, "Could not save notification preferences.") });
        return;
      }
      res.json({ ok: true, preferences: data });
      return;
    }
    if (action === "notify") {
      const event = typeof body?.event === "string" ? body.event : "test";
      const targetId = typeof body?.targetId === "string" ? body.targetId.trim() : void 0;
      if (!(/* @__PURE__ */ new Set(["reaction", "response", "account", "test"])).has(event)) {
        res.status(400).json({ error: "Unsupported notification event." });
        return;
      }
      if (targetId && (event === "reaction" || event === "response")) {
        if (!isUuid2(targetId)) {
          res.status(400).json({ error: "Invalid target message ID." });
          return;
        }
        const { data: msg } = await supabaseAdmin.from("messages").select("id, recipient_id").eq("id", targetId).maybeSingle();
        if (!msg || msg.recipient_id !== auth.userId) {
          res.status(403).json({ error: "Forbidden." });
          return;
        }
      }
      if (event === "test") {
        const testRate = await enforceRateLimit(hashBucket("push-test", auth.userId), 5, 300);
        if (!testRate.ok) {
          sendRateLimitResponse(res, testRate);
          return;
        }
      }
      const result = await dispatchServerPush(auth.userId, event, targetId);
      res.json({ ok: true, ...result });
      return;
    }
    res.status(400).json({ error: "Unsupported push action." });
  });
  registerSocialRoutes(app, {
    supabaseAdmin,
    getClientIp,
    hashBucket,
    enforceRateLimit,
    sendRateLimitResponse,
    verifyAuthenticatedCaller,
    verifyAdminCaller,
    dispatchServerPush
  });
  registerCirclesRoutes(app, {
    supabaseAdmin,
    getClientIp,
    hashBucket,
    enforceRateLimit,
    sendRateLimitResponse,
    verifyAuthenticatedCaller,
    verifyAdminCaller,
    dispatchServerPush
  });
  if (process.env.NODE_ENV === "production") {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Hushdrop server running at http://localhost:${PORT}`);
  });
}
bootstrap().catch((err) => {
  console.error("Failed to start Hushdrop server:", err);
  process.exit(1);
});
