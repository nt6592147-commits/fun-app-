// server.ts
import crypto2 from "crypto";
import dotenv from "dotenv";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createClient } from "@supabase/supabase-js";
import { createServer as createViteServer } from "vite";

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
  "dashboard",
  "explore",
  "faq",
  "help",
  "home",
  "inbox",
  "login",
  "messages",
  "moderation",
  "notifications",
  "onboarding",
  "privacy",
  "profile",
  "register",
  "responses",
  "safety",
  "settings",
  "signup",
  "support",
  "terms",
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
  const normalized = raw.trim().toLowerCase().replace(/^@+/, "");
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
      error: "Use only lowercase letters, numbers, and underscores."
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

// server.ts
dotenv.config();
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var MIN_PASSWORD_LENGTH = 6;
var MAX_PASSWORD_LENGTH = 128;
var MAX_RAW_CONTENT_LENGTH = 2e3;
var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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
function isUuid(value) {
  return UUID_RE.test(value.trim());
}
var PORT = Number(process.env.PORT || 3e3);
var SUPABASE_URL = normalizeSupabaseUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "");
var SUPABASE_ANON_KEY = cleanEnv(process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "");
var SUPABASE_SERVICE_ROLE_KEY = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY || "");
var INTERNAL_AUTH_DOMAIN = "accounts.hushdrop.internal";
var SALT = process.env.MODERATION_SALT || crypto2.randomBytes(16).toString("hex");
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
    return "Supabase returned an HTML page instead of API data. Check that SUPABASE_URL / VITE_SUPABASE_URL is your Project API URL (https://<project-ref>.supabase.co).";
  }
  if (/unexpected end of json input|json parse error|unexpected token/i.test(msg)) {
    return "Supabase returned an empty or invalid response. Check your Project API URL and confirm your project is active.";
  }
  if (isMissingRpcError(err)) {
    return "Database setup is missing required server functions. Please apply the SQL migrations in Supabase.";
  }
  if (/invalid schema:\s*private/i.test(msg)) {
    return "Database setup needs the latest migration. Please apply supabase/migrations/0002_auth_mapping_rpcs.sql.";
  }
  if (err && typeof err === "object" && "code" in err && err.code === "42501") {
    return "Database setup is missing table permissions. Apply supabase/migrations/0005_grant_table_privileges.sql in your Supabase SQL Editor and try again.";
  }
  if (/could not find the table 'public\.profiles'|relation "public\.profiles" does not exist/i.test(msg)) {
    return "Your Supabase database tables have not been created yet. Run supabase/migrations/0001_initial_schema.sql in your Supabase SQL Editor.";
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
  return crypto2.createHash("sha256").update(`${SALT}:${scope}:${key.toLowerCase()}`).digest("hex");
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
  return crypto2.createHash("sha256").update(`hushdrop-recovery:${normalizeRecoveryCode(code)}`).digest("hex");
}
function timingSafeEqualHex(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto2.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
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
async function bootstrap() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "16kb" }));
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    if (req.path.startsWith("/api/auth") || req.path.startsWith("/api/admin")) {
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
        const { data } = await supabaseAdmin.from("public_profiles").select("username").in("username", lookup);
        for (const row of data || []) {
          taken.add(String(row.username).toLowerCase());
        }
      }
    }
    const suggestions = candidates.filter((c) => !taken.has(c.handle));
    if (!check.valid) {
      res.json({
        valid: false,
        available: false,
        normalized: check.normalized,
        error: check.error || null,
        suggestions
      });
      return;
    }
    const isTaken = taken.has(check.normalized);
    res.json({
      valid: true,
      available: !isTaken,
      normalized: check.normalized,
      error: isTaken ? `"${raw.trim()}" is already taken. Try one of these:` : null,
      suggestions: isTaken ? suggestions : []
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
        error: "Supabase is not configured yet. Add VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY to enable live accounts."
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
    const internalEmail = `u.${crypto2.randomUUID()}@${INTERNAL_AUTH_DOMAIN}`;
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
    const { data: signInData } = await supabasePublic.auth.signInWithPassword({
      email: internalEmail,
      password
    });
    res.json({
      username: check.normalized,
      recoveryCode,
      session: signInData?.session ? {
        access_token: signInData.session.access_token,
        refresh_token: signInData.session.refresh_token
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
        error: "Supabase is not configured yet. Add VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY to enable live login."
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
      if (!isUuid(userId) || typeof body?.isSuspended !== "boolean") {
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
      if (!isUuid(messageId) || !ALLOWED_MESSAGE_STATUSES.has(status)) {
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
      if (!isUuid(reportId) || !ALLOWED_REPORT_STATUSES.has(status)) {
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
