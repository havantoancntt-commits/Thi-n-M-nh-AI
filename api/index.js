// server/createApp.ts
import express from "express";
import fs2 from "fs";
import path2 from "path";
import zlib from "zlib";
import { z as z5 } from "zod";

// server/presenceTracker.ts
import crypto from "crypto";
var ONLINE_TTL_MS = 9e4;
var VISIT_SESSION_TIMEOUT_MS = 30 * 60 * 1e3;
var VISIT_DEDUPE_WINDOW_MS = 3e3;
var VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1e3;
var CRAWLER_UA_PATTERN = /googlebot|bingbot|bingpreview|gptbot|claudebot|oai-searchbot|chatgpt-user|anthropic-ai|yandexbot|duckduckbot|baiduspider|ahrefsbot|semrushbot|applebot|bytespider|petalbot|facebookexternalhit|meta-externalagent|meta-externalfetcher|twitterbot|discordbot|slackbot|slurp|mj12bot|dotbot|perplexitybot|ccbot|amazonbot|linkedinbot|embedly|whatsapp|telegrambot|zalobot|skypeuripreview|diffbot|omgili|scrapy|archive\.org_bot|ia_archiver|sogou|exabot|headlesschrome|chrome-lighthouse|lighthouse|pagespeed|uptimerobot|pingdom|statuscake|betteruptime|datadog|newrelic|curl\/|wget\/|python-requests|python-urllib|httpx|aiohttp|node-fetch|undici|axios\/|go-http-client|okhttp|java\/|playwright|puppeteer|selenium|phantomjs/i;
var SESSION_ID_PATTERN = /^[a-zA-Z0-9_-]{12,128}$/;
function isValidSessionId(raw) {
  return typeof raw === "string" && SESSION_ID_PATTERN.test(raw);
}
function hashSessionId(sessionId) {
  return crypto.createHash("sha256").update(sessionId.slice(0, 128)).digest("hex").slice(0, 16);
}
function getVietnamDateKey(nowMs = Date.now()) {
  return new Date(nowMs + VIETNAM_OFFSET_MS).toISOString().slice(0, 10);
}
function isKnownCrawlerUserAgent(userAgent) {
  if (!userAgent) return true;
  const trimmed = userAgent.trim();
  if (trimmed.length < 12) return true;
  return CRAWLER_UA_PATTERN.test(trimmed);
}
function recomputeCanonicalDailyVisits(events) {
  const parsed = events.map((e) => ({
    sessionHash: e.sessionHash,
    ts: Date.parse(e.timestamp)
  })).filter((e) => Boolean(e.sessionHash) && Number.isFinite(e.ts)).sort((a, b) => a.ts - b.ts);
  const lastVisitByHash = /* @__PURE__ */ new Map();
  const dailyVisitCounts = {};
  let totalVisits = 0;
  for (const item of parsed) {
    const prev = lastVisitByHash.get(item.sessionHash);
    if (typeof prev !== "number" || item.ts - prev >= VISIT_SESSION_TIMEOUT_MS) {
      lastVisitByHash.set(item.sessionHash, item.ts);
      const dayKey = getVietnamDateKey(item.ts);
      dailyVisitCounts[dayKey] = (dailyVisitCounts[dayKey] ?? 0) + 1;
      totalVisits += 1;
    }
  }
  return { dailyVisitCounts, totalVisits };
}
var NewVisitIpLimiter = class {
  constructor(maxPerWindow = 10, windowMs = 10 * 60 * 1e3) {
    this.buckets = /* @__PURE__ */ new Map();
    this.maxPerWindow = maxPerWindow;
    this.windowMs = windowMs;
  }
  hashKey(rawIp) {
    return crypto.createHash("sha256").update(`tm-visit-ip-v1:${rawIp.slice(0, 80)}`).digest("hex").slice(0, 14);
  }
  allow(rawIp, nowMs = Date.now()) {
    const key = this.hashKey(rawIp || "unknown");
    const cutoff = nowMs - this.windowMs;
    const prev = this.buckets.get(key) ?? [];
    const active = prev.filter((ts) => ts > cutoff);
    if (active.length >= this.maxPerWindow) {
      this.buckets.set(key, active);
      return false;
    }
    active.push(nowMs);
    this.buckets.set(key, active);
    if (this.buckets.size > 5e3) {
      for (const [k, arr] of this.buckets.entries()) {
        if (arr.every((ts) => ts <= cutoff)) {
          this.buckets.delete(k);
        }
      }
    }
    return true;
  }
};
function reconcileMonotonicTotal(params) {
  const safeLifetime = Math.max(0, Math.floor(Number.isFinite(params.storedLifetime) ? params.storedLifetime : 0));
  const safeArchived = Math.max(
    0,
    Math.floor(Number.isFinite(params.archivedBeforeWindow ?? 0) ? params.archivedBeforeWindow ?? 0 : 0)
  );
  let dailySum = 0;
  if (params.dailyVisitCounts && typeof params.dailyVisitCounts === "object") {
    for (const val of Object.values(params.dailyVisitCounts)) {
      if (typeof val === "number" && Number.isFinite(val) && val > 0) {
        dailySum += Math.floor(val);
      }
    }
  }
  const safeFloor = Math.max(0, Math.floor(Number.isFinite(params.minFloor ?? 0) ? params.minFloor ?? 0 : 0));
  return Math.max(safeLifetime, safeArchived + dailySum, safeFloor);
}
function pruneDailyCountsWithArchive(params) {
  const maxDays = params.maxDays ?? 400;
  const nextCounts = { ...params.dailyVisitCounts };
  let archived = Math.max(0, Math.floor(params.archivedBeforeWindow));
  const keys = Object.keys(nextCounts).sort();
  if (keys.length > maxDays) {
    for (const oldKey of keys.slice(0, keys.length - maxDays)) {
      const val = nextCounts[oldKey];
      if (typeof val === "number" && Number.isFinite(val) && val > 0) {
        archived += Math.floor(val);
      }
      delete nextCounts[oldKey];
    }
  }
  return { dailyVisitCounts: nextCounts, archivedBeforeWindow: archived };
}
var PresenceTracker = class {
  constructor() {
    this.sessions = /* @__PURE__ */ new Map();
    this.recentVisits = /* @__PURE__ */ new Map();
    // sessionHash -> lastCountedMs (30m window)
    this.recentScreenViews = /* @__PURE__ */ new Map();
  }
  // sessionHash:screen -> lastViewMs (3s window)
  prune(nowMs = Date.now()) {
    let removed = 0;
    for (const [hash, entry] of this.sessions.entries()) {
      if (nowMs - entry.lastSeenMs > ONLINE_TTL_MS) {
        this.sessions.delete(hash);
        removed += 1;
      }
    }
    for (const [key, ts] of this.recentVisits.entries()) {
      if (nowMs - ts > VISIT_SESSION_TIMEOUT_MS) {
        this.recentVisits.delete(key);
      }
    }
    for (const [key, ts] of this.recentScreenViews.entries()) {
      if (nowMs - ts > VISIT_DEDUPE_WINDOW_MS * 2) {
        this.recentScreenViews.delete(key);
      }
    }
    if (this.sessions.size > 1e4) {
      const sorted = Array.from(this.sessions.values()).sort((a, b) => b.lastSeenMs - a.lastSeenMs);
      this.sessions = new Map(sorted.slice(0, 1e4).map((e) => [e.sessionHash, e]));
    }
    if (this.recentVisits.size > 1e4) {
      const sorted = Array.from(this.recentVisits.entries()).sort((a, b) => b[1] - a[1]);
      this.recentVisits = new Map(sorted.slice(0, 1e4));
    }
    return removed;
  }
  touch(params) {
    const nowMs = params.nowMs ?? Date.now();
    this.prune(nowMs);
    this.sessions.set(params.sessionHash, {
      sessionHash: params.sessionHash,
      screen: params.screen.slice(0, 40),
      device: params.device,
      lang: params.lang,
      authenticated: params.authenticated,
      lastSeenMs: nowMs
    });
    return this.sessions.size;
  }
  leave(sessionHash, nowMs = Date.now()) {
    this.sessions.delete(sessionHash);
    this.prune(nowMs);
    return this.sessions.size;
  }
  /**
   * Returns true if this constitutes a NEW real visit session (no counted visit for this
   * anonymous browser ID in the last 30 minutes). Switching tabs or refreshing does NOT double-count.
   */
  shouldCountVisit(params) {
    const nowMs = params.nowMs ?? Date.now();
    this.prune(nowMs);
    const prev = this.recentVisits.get(params.sessionHash);
    if (typeof prev === "number" && nowMs - prev < VISIT_SESSION_TIMEOUT_MS) {
      return false;
    }
    this.recentVisits.set(params.sessionHash, nowMs);
    return true;
  }
  /**
   * Returns true if this screen view should be logged in analytics events (3s StrictMode dedupe).
   */
  shouldCountScreenView(params) {
    const nowMs = params.nowMs ?? Date.now();
    this.prune(nowMs);
    const key = `${params.sessionHash}:${params.screen.slice(0, 40)}`;
    const prev = this.recentScreenViews.get(key);
    if (typeof prev === "number" && nowMs - prev < VISIT_DEDUPE_WINDOW_MS) {
      return false;
    }
    this.recentScreenViews.set(key, nowMs);
    return true;
  }
  exportVisitDedupe(nowMs = Date.now()) {
    this.prune(nowMs);
    const out = {};
    for (const [hash, ts] of this.recentVisits.entries()) {
      out[hash] = ts;
    }
    return out;
  }
  hydrateVisitDedupe(map, nowMs = Date.now()) {
    if (!map || typeof map !== "object") return;
    for (const [hash, ts] of Object.entries(map)) {
      if (typeof hash === "string" && typeof ts === "number" && nowMs - ts < VISIT_SESSION_TIMEOUT_MS) {
        const existing = this.recentVisits.get(hash);
        this.recentVisits.set(hash, typeof existing === "number" ? Math.max(existing, ts) : ts);
      }
    }
  }
  exportEntries(nowMs = Date.now()) {
    this.prune(nowMs);
    return Array.from(this.sessions.values());
  }
  hydrateEntries(entries, nowMs = Date.now()) {
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (entry && typeof entry.sessionHash === "string" && typeof entry.lastSeenMs === "number" && nowMs - entry.lastSeenMs <= ONLINE_TTL_MS) {
        this.sessions.set(entry.sessionHash, entry);
      }
    }
  }
  getOnlineBreakdown(nowMs = Date.now()) {
    this.prune(nowMs);
    const onlineDevices = { mobile: 0, desktop: 0, tablet: 0 };
    const screenMap = /* @__PURE__ */ new Map();
    let onlineAuthenticated = 0;
    for (const entry of this.sessions.values()) {
      onlineDevices[entry.device] = (onlineDevices[entry.device] ?? 0) + 1;
      if (entry.authenticated) onlineAuthenticated += 1;
      screenMap.set(entry.screen, (screenMap.get(entry.screen) ?? 0) + 1);
    }
    const onlineScreens = Array.from(screenMap.entries()).map(([screen, count]) => ({ screen, count })).sort((a, b) => b.count - a.count).slice(0, 6);
    return {
      onlineNow: this.sessions.size,
      onlineAuthenticated,
      onlineDevices,
      onlineScreens
    };
  }
};

// server/persistentCounter.ts
var KEY_LIFETIME = "tm:visits:lifetime";
var KEY_DAILY_PREFIX = "tm:visits:daily:";
var KEY_VIEWS_LIFETIME = "tm:views:lifetime";
var KEY_VIEWS_DAILY_PREFIX = "tm:views:daily:";
var KEY_UNIQUE_PREFIX = "tm:visits:unique:";
var KEY_PEAK_PREFIX = "tm:presence:peak:";
var KEY_ONLINE_ZSET = "tm:presence:online";
var KEY_SESSION_LOCK_PREFIX = "tm:visits:lock:";
var KEY_SEEDED = "tm:visits:seeded_v1";
var LUA_UPDATE_MAX = "local cur = tonumber(redis.call('GET', KEYS[1]) or '0') local nextVal = tonumber(ARGV[1]) if nextVal > cur then redis.call('SET', KEYS[1], nextVal, 'EX', ARGV[2]) return nextVal end return cur";
var SESSION_LOCK_SEC = Math.floor(VISIT_SESSION_TIMEOUT_MS / 1e3);
var DAILY_RETENTION_SEC = 400 * 86400;
function getPersistentKvConfig(env = process.env) {
  const url = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || "").trim().replace(/\/+$/, "");
  const token = (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || "").trim();
  if (!url || !token || !url.startsWith("https://")) {
    return null;
  }
  return { url, token };
}
async function execPipeline(config, commands, fetchFn = fetch) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetchFn(`${config.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(commands),
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}
function asNonNegativeInt(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}
async function ensureSeededFromRealBaseline(config, seedLifetime, fetchFn = fetch) {
  if (seedLifetime <= 0) return;
  const check = await execPipeline(
    config,
    [["SET", KEY_SEEDED, "1", "NX"], ["GET", KEY_LIFETIME]],
    fetchFn
  );
  if (!check) return;
  const acquired = check[0]?.result === "OK";
  const current = asNonNegativeInt(check[1]?.result);
  if (acquired && current < seedLifetime) {
    await execPipeline(config, [["SET", KEY_LIFETIME, Math.floor(seedLifetime)]], fetchFn);
  }
}
async function recordKvVisit(params) {
  const config = params.config === void 0 ? getPersistentKvConfig() : params.config;
  if (!config) return null;
  const fetchFn = params.fetchFn ?? fetch;
  const nowMs = params.nowMs ?? Date.now();
  const dateKey = getVietnamDateKey(nowMs);
  const sessionHash = hashSessionId(params.sessionId);
  if (params.seedLifetime && params.seedLifetime > 0) {
    await ensureSeededFromRealBaseline(config, params.seedLifetime, fetchFn);
  }
  const step1 = await execPipeline(
    config,
    [
      ["SET", `${KEY_SESSION_LOCK_PREFIX}${sessionHash}`, "1", "NX", "EX", SESSION_LOCK_SEC],
      ["ZADD", KEY_ONLINE_ZSET, nowMs, sessionHash],
      ["ZREMRANGEBYSCORE", KEY_ONLINE_ZSET, "-inf", nowMs - ONLINE_TTL_MS],
      ["ZCARD", KEY_ONLINE_ZSET],
      ["GET", `${KEY_PEAK_PREFIX}${dateKey}`]
    ],
    fetchFn
  );
  if (!step1) return null;
  const counted = step1[0]?.result === "OK";
  const onlineNow = asNonNegativeInt(step1[3]?.result);
  const prevPeak = asNonNegativeInt(step1[4]?.result);
  let peakOnlineToday = Math.max(onlineNow, prevPeak);
  const cmds = [];
  if (counted) {
    cmds.push(["INCR", KEY_LIFETIME]);
    cmds.push(["INCR", `${KEY_DAILY_PREFIX}${dateKey}`]);
    cmds.push(["EXPIRE", `${KEY_DAILY_PREFIX}${dateKey}`, DAILY_RETENTION_SEC]);
    cmds.push(["SADD", `${KEY_UNIQUE_PREFIX}${dateKey}`, sessionHash]);
    cmds.push(["EXPIRE", `${KEY_UNIQUE_PREFIX}${dateKey}`, DAILY_RETENTION_SEC]);
  } else {
    cmds.push(["GET", KEY_LIFETIME]);
    cmds.push(["GET", `${KEY_DAILY_PREFIX}${dateKey}`]);
  }
  const uniqueIdx = cmds.length;
  cmds.push(["SCARD", `${KEY_UNIQUE_PREFIX}${dateKey}`]);
  const viewsLifetimeIdx = cmds.length;
  if (params.isScreenView) {
    cmds.push(["INCR", KEY_VIEWS_LIFETIME]);
    cmds.push(["INCR", `${KEY_VIEWS_DAILY_PREFIX}${dateKey}`]);
    cmds.push(["EXPIRE", `${KEY_VIEWS_DAILY_PREFIX}${dateKey}`, DAILY_RETENTION_SEC]);
  } else {
    cmds.push(["GET", KEY_VIEWS_LIFETIME]);
    cmds.push(["GET", `${KEY_VIEWS_DAILY_PREFIX}${dateKey}`]);
  }
  const viewsDailyIdx = viewsLifetimeIdx + 1;
  const peakEvalIdx = onlineNow > prevPeak ? cmds.length : -1;
  if (peakEvalIdx >= 0) {
    cmds.push(["EVAL", LUA_UPDATE_MAX, 1, `${KEY_PEAK_PREFIX}${dateKey}`, onlineNow, DAILY_RETENTION_SEC]);
  }
  const step2 = await execPipeline(config, cmds, fetchFn);
  if (!step2) return null;
  const totalVisits = asNonNegativeInt(step2[0]?.result);
  const todayVisits = asNonNegativeInt(step2[1]?.result);
  const uniqueSessionsToday = asNonNegativeInt(step2[uniqueIdx]?.result);
  const totalScreenViews = asNonNegativeInt(step2[viewsLifetimeIdx]?.result);
  const screenViewsToday = asNonNegativeInt(step2[viewsDailyIdx]?.result);
  if (peakEvalIdx >= 0) {
    const evalPeak = asNonNegativeInt(step2[peakEvalIdx]?.result);
    if (evalPeak > 0) peakOnlineToday = Math.max(peakOnlineToday, evalPeak);
  }
  return {
    counted,
    stats: {
      onlineNow,
      peakOnlineToday,
      todayVisits,
      uniqueSessionsToday,
      totalVisits,
      screenViewsToday,
      totalScreenViews,
      dateKey,
      storageScope: "GLOBAL_PERSISTENT_KV",
      updatedAt: new Date(nowMs).toISOString()
    }
  };
}
async function touchKvPresence(params) {
  const config = params.config === void 0 ? getPersistentKvConfig() : params.config;
  if (!config) return null;
  const fetchFn = params.fetchFn ?? fetch;
  const nowMs = params.nowMs ?? Date.now();
  const dateKey = getVietnamDateKey(nowMs);
  const sessionHash = hashSessionId(params.sessionId);
  const res = await execPipeline(
    config,
    [
      ["ZADD", KEY_ONLINE_ZSET, nowMs, sessionHash],
      ["ZREMRANGEBYSCORE", KEY_ONLINE_ZSET, "-inf", nowMs - ONLINE_TTL_MS],
      ["ZCARD", KEY_ONLINE_ZSET],
      ["GET", `${KEY_PEAK_PREFIX}${dateKey}`],
      ["GET", KEY_LIFETIME],
      ["GET", `${KEY_DAILY_PREFIX}${dateKey}`],
      ["SCARD", `${KEY_UNIQUE_PREFIX}${dateKey}`],
      ["GET", KEY_VIEWS_DAILY_PREFIX + dateKey],
      ["GET", KEY_VIEWS_LIFETIME]
    ],
    fetchFn
  );
  if (!res) return null;
  const onlineNow = asNonNegativeInt(res[2]?.result);
  const prevPeak = asNonNegativeInt(res[3]?.result);
  let peakOnlineToday = Math.max(onlineNow, prevPeak);
  if (onlineNow > prevPeak) {
    const peakRes = await execPipeline(
      config,
      [["EVAL", LUA_UPDATE_MAX, 1, `${KEY_PEAK_PREFIX}${dateKey}`, onlineNow, DAILY_RETENTION_SEC]],
      fetchFn
    );
    const evalPeak = asNonNegativeInt(peakRes?.[0]?.result);
    if (evalPeak > 0) peakOnlineToday = Math.max(peakOnlineToday, evalPeak);
  }
  return {
    onlineNow,
    peakOnlineToday,
    todayVisits: asNonNegativeInt(res[5]?.result),
    uniqueSessionsToday: asNonNegativeInt(res[6]?.result),
    totalVisits: asNonNegativeInt(res[4]?.result),
    screenViewsToday: asNonNegativeInt(res[7]?.result),
    totalScreenViews: asNonNegativeInt(res[8]?.result),
    dateKey,
    storageScope: "GLOBAL_PERSISTENT_KV",
    updatedAt: new Date(nowMs).toISOString()
  };
}
async function leaveKvPresence(params) {
  const config = params.config === void 0 ? getPersistentKvConfig() : params.config;
  if (!config) return;
  const sessionHash = hashSessionId(params.sessionId);
  await execPipeline(config, [["ZREM", KEY_ONLINE_ZSET, sessionHash]], params.fetchFn ?? fetch);
}
async function readKvLiveStats(params) {
  const config = params?.config === void 0 ? getPersistentKvConfig() : params.config;
  if (!config) return null;
  const fetchFn = params?.fetchFn ?? fetch;
  const nowMs = params?.nowMs ?? Date.now();
  const dateKey = getVietnamDateKey(nowMs);
  const res = await execPipeline(
    config,
    [
      ["ZREMRANGEBYSCORE", KEY_ONLINE_ZSET, "-inf", nowMs - ONLINE_TTL_MS],
      ["ZCARD", KEY_ONLINE_ZSET],
      ["GET", `${KEY_PEAK_PREFIX}${dateKey}`],
      ["GET", KEY_LIFETIME],
      ["GET", `${KEY_DAILY_PREFIX}${dateKey}`],
      ["SCARD", `${KEY_UNIQUE_PREFIX}${dateKey}`],
      ["GET", KEY_VIEWS_DAILY_PREFIX + dateKey],
      ["GET", KEY_VIEWS_LIFETIME]
    ],
    fetchFn
  );
  if (!res) return null;
  const onlineNow = asNonNegativeInt(res[1]?.result);
  const peakOnlineToday = Math.max(onlineNow, asNonNegativeInt(res[2]?.result));
  return {
    onlineNow,
    peakOnlineToday,
    todayVisits: asNonNegativeInt(res[4]?.result),
    uniqueSessionsToday: asNonNegativeInt(res[5]?.result),
    totalVisits: asNonNegativeInt(res[3]?.result),
    screenViewsToday: asNonNegativeInt(res[6]?.result),
    totalScreenViews: asNonNegativeInt(res[7]?.result),
    dateKey,
    storageScope: "GLOBAL_PERSISTENT_KV",
    updatedAt: new Date(nowMs).toISOString()
  };
}

// server/db.ts
import crypto3 from "crypto";
import fs from "fs";
import path from "path";

// src/lib/calculations/calendar.ts
var HEAVENLY_STEMS = [
  "Gi\xE1p",
  "\u1EA4t",
  "B\xEDnh",
  "\u0110inh",
  "M\u1EADu",
  "K\u1EF7",
  "Canh",
  "T\xE2n",
  "Nh\xE2m",
  "Qu\xFD"
];
var HEAVENLY_STEMS_EN = [
  "Jia (Yang Wood)",
  "Yi (Yin Wood)",
  "Bing (Yang Fire)",
  "Ding (Yin Fire)",
  "Wu (Yang Earth)",
  "Ji (Yin Earth)",
  "Geng (Yang Metal)",
  "Xin (Yin Metal)",
  "Ren (Yang Water)",
  "Gui (Yin Water)"
];
var EARTHLY_BRANCHES = [
  "T\xFD",
  "S\u1EEDu",
  "D\u1EA7n",
  "M\xE3o",
  "Th\xECn",
  "T\u1EF5",
  "Ng\u1ECD",
  "M\xF9i",
  "Th\xE2n",
  "D\u1EADu",
  "Tu\u1EA5t",
  "H\u1EE3i"
];
var EARTHLY_BRANCHES_EN = [
  "Rat (Zi)",
  "Ox (Chou)",
  "Tiger (Yin)",
  "Rabbit (Mao)",
  "Dragon (Chen)",
  "Snake (Si)",
  "Horse (Wu)",
  "Goat (Wei)",
  "Monkey (Shen)",
  "Rooster (You)",
  "Dog (Xu)",
  "Pig (Hai)"
];
var STEM_ELEMENT = {
  0: "M\u1ED9c",
  1: "M\u1ED9c",
  2: "H\u1ECFa",
  3: "H\u1ECFa",
  4: "Th\u1ED5",
  5: "Th\u1ED5",
  6: "Kim",
  7: "Kim",
  8: "Th\u1EE7y",
  9: "Th\u1EE7y"
};
var STEM_POLARITY = {
  0: "D\u01B0\u01A1ng",
  1: "\xC2m",
  2: "D\u01B0\u01A1ng",
  3: "\xC2m",
  4: "D\u01B0\u01A1ng",
  5: "\xC2m",
  6: "D\u01B0\u01A1ng",
  7: "\xC2m",
  8: "D\u01B0\u01A1ng",
  9: "\xC2m"
};
var BRANCH_ELEMENT = {
  0: "Th\u1EE7y",
  1: "Th\u1ED5",
  2: "M\u1ED9c",
  3: "M\u1ED9c",
  4: "Th\u1ED5",
  5: "H\u1ECFa",
  6: "H\u1ECFa",
  7: "Th\u1ED5",
  8: "Kim",
  9: "Kim",
  10: "Th\u1ED5",
  11: "Th\u1EE7y"
};
var BRANCH_HIDDEN_STEMS = {
  0: [9],
  // Tý: Quý
  1: [5, 9, 7],
  // Sửu: Kỷ, Quý, Tân
  2: [0, 2, 4],
  // Dần: Giáp, Bính, Mậu
  3: [1],
  // Mão: Ất
  4: [4, 1, 9],
  // Thìn: Mậu, Ất, Quý
  5: [2, 6, 4],
  // Tỵ: Bính, Canh, Mậu
  6: [3, 5],
  // Ngọ: Đinh, Kỷ
  7: [5, 3, 1],
  // Mùi: Kỷ, Đinh, Ất
  8: [6, 8, 4],
  // Thân: Canh, Nhâm, Mậu
  9: [7],
  // Dậu: Tân
  10: [4, 7, 3],
  // Tuất: Mậu, Tân, Đinh
  11: [8, 0]
  // Hợi: Nhâm, Giáp
};
var NAP_AM_60 = [
  "H\u1EA3i Trung Kim",
  "L\u01B0 Trung H\u1ECFa",
  "\u0110\u1EA1i L\xE2m M\u1ED9c",
  "L\u1ED9 B\xE0ng Th\u1ED5",
  "Ki\u1EBFm Phong Kim",
  "S\u01A1n \u0110\u1EA7u H\u1ECFa",
  "Gi\u1EA3n H\u1EA1 Th\u1EE7y",
  "Th\xE0nh \u0110\u1EA7u Th\u1ED5",
  "B\u1EA1ch L\u1EA1p Kim",
  "D\u01B0\u01A1ng Li\u1EC5u M\u1ED9c",
  "Tuy\u1EC1n Trung Th\u1EE7y",
  "\u1ED0c Th\u01B0\u1EE3ng Th\u1ED5",
  "T\xEDch L\u1ECBch H\u1ECFa",
  "T\xF9ng B\xE1ch M\u1ED9c",
  "Tr\u01B0\u1EDDng L\u01B0u Th\u1EE7y",
  "Sa Trung Kim",
  "S\u01A1n H\u1EA1 H\u1ECFa",
  "B\xECnh \u0110\u1ECBa M\u1ED9c",
  "B\xEDch Th\u01B0\u1EE3ng Th\u1ED5",
  "Kim B\u1EA1ch Kim",
  "Ph\xFA \u0110\u0103ng H\u1ECFa",
  "Thi\xEAn H\xE0 Th\u1EE7y",
  "\u0110\u1EA1i Tr\u1EA1ch Th\u1ED5",
  "Thoa Xuy\u1EBFn Kim",
  "Tang \u0110\u1ED1 M\u1ED9c",
  "\u0110\u1EA1i Kh\xEA Th\u1EE7y",
  "Sa Trung Th\u1ED5",
  "Thi\xEAn Th\u01B0\u1EE3ng H\u1ECFa",
  "Th\u1EA1ch L\u1EF1u M\u1ED9c",
  "\u0110\u1EA1i H\u1EA3i Th\u1EE7y"
];
var PI = Math.PI;
function jdFromDate(dd, mm, yy) {
  const a = Math.floor((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  if (jd < 2299161) {
    jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
  }
  return jd;
}
function jdToDate(jd) {
  let a;
  let b;
  let c;
  if (jd > 2299160) {
    a = jd + 32044;
    b = Math.floor((4 * a + 3) / 146097);
    c = a - Math.floor(b * 146097 / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor(1461 * d / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = b * 100 + d - 4800 + Math.floor(m / 10);
  return { day, month, year };
}
function getNewMoonDay(k, timeZone) {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 241502075933e-5 + 29.53058868 * k + 1178e-7 * T2 - 155e-9 * T3;
  Jd1 += 33e-5 * Math.sin((166.56 + 132.87 * T - 9173e-6 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 333e-7 * T2 - 347e-8 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 1236e-8 * T3;
  const F = 21.2964 + 390.67050646 * k - 16528e-7 * T2 - 239e-8 * T3;
  let C1 = (0.1734 - 393e-6 * T) * Math.sin(M * dr) + 21e-4 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 = C1 - 4e-4 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 51e-4 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 74e-4 * Math.sin(dr * (M - Mpr)) + 4e-4 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 4e-4 * Math.sin(dr * (2 * F - M)) - 6e-4 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 1e-3 * Math.sin(dr * (2 * F - Mpr)) + 5e-4 * Math.sin(dr * (2 * Mpr + M));
  const deltat = T < -11 ? 1e-3 + 839e-6 * T + 2261e-7 * T2 - 845e-8 * T3 - 81e-9 * T * T3 : -278e-6 + 265e-6 * T + 262e-6 * T2;
  const JdNew = Jd1 + C1 - deltat;
  return Math.floor(JdNew + 0.5 + timeZone / 24);
}
function getSunLongitudeDeg(jdn, timeZone) {
  const T = (jdn - 24515455e-1 - timeZone / 24) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 1559e-7 * T2 - 48e-8 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 3032e-7 * T2;
  let DL = (1.9146 - 4817e-6 * T - 14e-6 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 101e-6 * T) * Math.sin(dr * 2 * M) + 29e-5 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) % 360;
  if (L < 0) L += 360;
  return L;
}
function getSunLongitudeSector(dayNumber, timeZone) {
  return Math.floor(getSunLongitudeDeg(dayNumber, timeZone) / 360 * 12);
}
function getLunarMonth11(yy, timeZone) {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = Math.floor(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitudeSector(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}
function getLeapMonthOffset(a11, timeZone) {
  const k = Math.floor((a11 - 2415021076998695e-9) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitudeSector(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i += 1;
    arc = getSunLongitudeSector(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}
function convertSolarToLunar(dd, mm, yy, timeZone = 7) {
  const dayNumber = jdFromDate(dd, mm, yy);
  const k = Math.floor((dayNumber - 2415021076998695e-9) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, timeZone);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, timeZone);
  }
  let a11 = getLunarMonth11(yy, timeZone);
  let b11 = a11;
  let lunarYear;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, timeZone);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, timeZone);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = Math.floor((monthStart - a11) / 29);
  let lunarLeap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, timeZone);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        lunarLeap = true;
      }
    }
  }
  if (lunarMonth > 12) {
    lunarMonth -= 12;
  }
  if (lunarMonth >= 11 && diff < 4) {
    lunarYear -= 1;
  }
  return {
    day: lunarDay,
    month: lunarMonth,
    year: lunarYear,
    isLeap: lunarLeap,
    jd: dayNumber
  };
}
function convertLunarToSolar(lunarDay, lunarMonth, lunarYear, lunarLeap, timeZone = 7) {
  let a11;
  let b11;
  if (lunarMonth < 11) {
    a11 = getLunarMonth11(lunarYear - 1, timeZone);
    b11 = getLunarMonth11(lunarYear, timeZone);
  } else {
    a11 = getLunarMonth11(lunarYear, timeZone);
    b11 = getLunarMonth11(lunarYear + 1, timeZone);
  }
  const k = Math.floor(0.5 + (a11 - 2415021076998695e-9) / 29.530588853);
  let off = lunarMonth - 11;
  if (off < 0) off += 12;
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, timeZone);
    let leapMonth = leapOff - 2;
    if (leapMonth <= 0) leapMonth += 12;
    if (lunarLeap && lunarMonth !== leapMonth) {
      throw new Error(`Th\xE1ng ${lunarMonth} n\u0103m ${lunarYear} kh\xF4ng ph\u1EA3i th\xE1ng nhu\u1EADn.`);
    } else if (lunarLeap || off >= leapOff) {
      off += 1;
    }
  } else if (lunarLeap) {
    throw new Error(`N\u0103m ${lunarYear} kh\xF4ng c\xF3 th\xE1ng nhu\u1EADn.`);
  }
  const monthStart = getNewMoonDay(k + off, timeZone);
  return jdToDate(monthStart + lunarDay - 1);
}
function getStemBranchLabel(stemIdx, branchIdx) {
  const s = (stemIdx % 10 + 10) % 10;
  const b = (branchIdx % 12 + 12) % 12;
  return `${HEAVENLY_STEMS[s]} ${EARTHLY_BRANCHES[b]}`;
}
function getNapAm(stemIdx, branchIdx) {
  const s = (stemIdx % 10 + 10) % 10;
  const b = (branchIdx % 12 + 12) % 12;
  for (let i = 0; i < 60; i++) {
    if (i % 10 === s && i % 12 === b) {
      return NAP_AM_60[Math.floor(i / 2)];
    }
  }
  return NAP_AM_60[0];
}
function getHourBranchIndex(hour) {
  const h = (hour % 24 + 24) % 24;
  return Math.floor((h + 1) / 2) % 12;
}
function getSolarTermIndex(jd, timeZone = 7) {
  const deg = getSunLongitudeDeg(jd, timeZone);
  return Math.floor(deg / 15) % 24;
}
var SOLAR_TERM_NAMES = [
  "Xu\xE2n Ph\xE2n",
  "Thanh Minh",
  "C\u1ED1c V\u0169",
  "L\u1EADp H\u1EA1",
  "Ti\u1EC3u M\xE3n",
  "Mang Ch\u1EE7ng",
  "H\u1EA1 Ch\xED",
  "Ti\u1EC3u Th\u1EED",
  "\u0110\u1EA1i Th\u1EED",
  "L\u1EADp Thu",
  "X\u1EED Th\u1EED",
  "B\u1EA1ch L\u1ED9",
  "Thu Ph\xE2n",
  "H\xE0n L\u1ED9",
  "S\u01B0\u01A1ng Gi\xE1ng",
  "L\u1EADp \u0110\xF4ng",
  "Ti\u1EC3u Tuy\u1EBFt",
  "\u0110\u1EA1i Tuy\u1EBFt",
  "\u0110\xF4ng Ch\xED",
  "Ti\u1EC3u H\xE0n",
  "\u0110\u1EA1i H\xE0n",
  "L\u1EADp Xu\xE2n",
  "V\u0169 Th\u1EE7y",
  "Kinh Tr\u1EADp"
];
function getDayStemBranch(jd) {
  const stem = ((jd + 9) % 10 + 10) % 10;
  const branch = ((jd + 1) % 12 + 12) % 12;
  return { stem, branch };
}
function getYearStemBranchByLunar(lunarYear) {
  const stem = ((lunarYear + 6) % 10 + 10) % 10;
  const branch = ((lunarYear + 8) % 12 + 12) % 12;
  return { stem, branch };
}
function getMonthStemBranchFromLunar(yearStem, lunarMonth) {
  const branch = (lunarMonth + 1) % 12;
  const firstMonthStem = (yearStem % 5 * 2 + 2) % 10;
  const stem = (firstMonthStem + (lunarMonth - 1)) % 10;
  return { stem, branch };
}
function getHourStemBranch(dayStem, hour) {
  const branch = getHourBranchIndex(hour);
  const firstHourStem = dayStem % 5 * 2 % 10;
  const stem = (firstHourStem + branch) % 10;
  return { stem, branch };
}

// src/lib/calculations/battu.ts
var ELEMENT_ORDER = ["M\u1ED9c", "H\u1ECFa", "Th\u1ED5", "Kim", "Th\u1EE7y"];
function elementRelation(dayEl, targetEl) {
  const di = ELEMENT_ORDER.indexOf(dayEl);
  const ti = ELEMENT_ORDER.indexOf(targetEl);
  const diff = (ti - di + 5) % 5;
  if (diff === 0) return "same";
  if (diff === 1) return "produces";
  if (diff === 2) return "controls";
  if (diff === 3) return "controlledBy";
  return "producedBy";
}
function getTenGod(dayStemIdx, targetStemIdx) {
  if (dayStemIdx === targetStemIdx) return "T\u1EF7 Ki\xEAn";
  const dayEl = STEM_ELEMENT[dayStemIdx];
  const targetEl = STEM_ELEMENT[targetStemIdx];
  const samePol = STEM_POLARITY[dayStemIdx] === STEM_POLARITY[targetStemIdx];
  const rel = elementRelation(dayEl, targetEl);
  switch (rel) {
    case "same":
      return samePol ? "T\u1EF7 Ki\xEAn" : "Ki\u1EBFp T\xE0i";
    case "produces":
      return samePol ? "Th\u1EF1c Th\u1EA7n" : "Th\u01B0\u01A1ng Quan";
    case "controls":
      return samePol ? "Thi\xEAn T\xE0i" : "Ch\xEDnh T\xE0i";
    case "controlledBy":
      return samePol ? "Th\u1EA5t S\xE1t" : "Ch\xEDnh Quan";
    case "producedBy":
      return samePol ? "Thi\xEAn \u1EA4n" : "Ch\xEDnh \u1EA4n";
  }
}
function getSolarBatTuYear(day, month, year, tz, hour = 12, minute = 0) {
  const jdExact = jdFromDate(day, month, year) + (hour + minute / 60) / 24;
  const sunLon = getSunLongitudeDeg(jdExact, tz);
  if (month === 1 || month === 2 && sunLon < 315 && sunLon > 270) {
    return year - 1;
  }
  return year;
}
function getSolarMonthBranch(sunLon) {
  const shifted = (sunLon - 315 + 360) % 360;
  const monthOffset = Math.floor(shifted / 30);
  return (2 + monthOffset) % 12;
}
function calculateBatTu(profile, referenceYear = (/* @__PURE__ */ new Date()).getFullYear()) {
  const tz = profile.timezoneOffsetHours ?? 7;
  const solar = profile.inputType === "lunar" ? convertLunarToSolar(
    profile.day,
    profile.month,
    profile.year,
    Boolean(profile.isLunarLeapMonth),
    tz
  ) : { day: profile.day, month: profile.month, year: profile.year };
  const baseSolarJd = jdFromDate(solar.day, solar.month, solar.year);
  const jdSolarExact = baseSolarJd + (profile.hour + profile.minute / 60) / 24;
  let jd = baseSolarJd;
  const adjustedSolar = { ...solar };
  if (profile.hour >= 23) {
    jd += 1;
  }
  const btYear = getSolarBatTuYear(solar.day, solar.month, solar.year, tz, profile.hour, profile.minute);
  const yearStem = ((btYear + 6) % 10 + 10) % 10;
  const yearBranch = ((btYear + 8) % 12 + 12) % 12;
  const sunLon = getSunLongitudeDeg(jdSolarExact, tz);
  const monthBranch = getSolarMonthBranch(sunLon);
  const monthOrder = (monthBranch - 2 + 12) % 12;
  const firstMonthStem = (yearStem % 5 * 2 + 2) % 10;
  const monthStem = (firstMonthStem + monthOrder) % 10;
  const daySB = getDayStemBranch(jd);
  const hourSB = getHourStemBranch(daySB.stem, profile.hour);
  const dayMasterStem = daySB.stem;
  const dayMasterEl = STEM_ELEMENT[dayMasterStem];
  const makePillar = (key, labelVi, labelEn, stemIdx, branchIdx, isDay = false) => ({
    key,
    labelVi,
    labelEn,
    stemIdx,
    branchIdx,
    stemName: HEAVENLY_STEMS[stemIdx],
    branchName: EARTHLY_BRANCHES[branchIdx],
    canChi: getStemBranchLabel(stemIdx, branchIdx),
    stemElement: STEM_ELEMENT[stemIdx],
    branchElement: BRANCH_ELEMENT[branchIdx],
    polarity: STEM_POLARITY[stemIdx],
    napAm: getNapAm(stemIdx, branchIdx),
    hiddenStems: BRANCH_HIDDEN_STEMS[branchIdx].map((s) => HEAVENLY_STEMS[s]),
    tenGodVi: isDay ? "Nh\u1EADt Ch\u1EE7" : getTenGod(dayMasterStem, stemIdx)
  });
  const pillars = [
    makePillar("year", "Tr\u1EE5 N\u0103m", "Year Pillar", yearStem, yearBranch),
    makePillar("month", "Tr\u1EE5 Th\xE1ng", "Month Pillar", monthStem, monthBranch),
    makePillar("day", "Tr\u1EE5 Ng\xE0y", "Day Pillar", daySB.stem, daySB.branch, true),
    makePillar("hour", "Tr\u1EE5 Gi\u1EDD", "Hour Pillar", hourSB.stem, hourSB.branch)
  ];
  const HIDDEN_WEIGHTS = {
    1: [0.65],
    2: [0.5, 0.2],
    3: [0.45, 0.2, 0.1]
  };
  const dist = {
    M\u1ED9c: 0,
    H\u1ECFa: 0,
    Th\u1ED5: 0,
    Kim: 0,
    Th\u1EE7y: 0
  };
  pillars.forEach((p, idx) => {
    dist[p.stemElement] += 1;
    dist[p.branchElement] += idx === 1 ? 1.6 : 1;
    const hsList = BRANCH_HIDDEN_STEMS[p.branchIdx];
    const ws = HIDDEN_WEIGHTS[hsList.length] ?? [0.25];
    hsList.forEach((hs, hi) => {
      dist[STEM_ELEMENT[hs]] += ws[hi] ?? 0.15;
    });
  });
  Object.keys(dist).forEach((k) => {
    dist[k] = Number(dist[k].toFixed(2));
  });
  const interactions = [];
  const STEM_COMBINE = [
    [0, 5, "h\u1EE3p h\xF3a Th\u1ED5"],
    [1, 6, "h\u1EE3p h\xF3a Kim"],
    [2, 7, "h\u1EE3p h\xF3a Th\u1EE7y"],
    [3, 8, "h\u1EE3p h\xF3a M\u1ED9c"],
    [4, 9, "h\u1EE3p h\xF3a H\u1ECFa"]
  ];
  for (let i = 0; i < pillars.length; i++) {
    for (let j = i + 1; j < pillars.length; j++) {
      const a = pillars[i];
      const b = pillars[j];
      for (const [s1, s2, res] of STEM_COMBINE) {
        if (a.stemIdx === s1 && b.stemIdx === s2 || a.stemIdx === s2 && b.stemIdx === s1) {
          interactions.push({
            kind: "Thi\xEAn Can Ng\u0169 H\u1EE3p",
            pair: `${a.stemName} (${a.labelVi}) \u2013 ${b.stemName} (${b.labelVi})`,
            nature: "H\xE0i h\xF2a",
            note: `${a.stemName}\u2013${b.stemName} ${res}, g\u1EE3i \xFD s\u1EF1 ph\u1ED1i h\u1EE3p b\u1ED5 tr\u1EE3 gi\u1EEFa hai tr\u1EE5.`
          });
        }
      }
      const LUC_HOP = [
        [0, 1, "Th\u1ED5"],
        [2, 11, "M\u1ED9c"],
        [3, 10, "H\u1ECFa"],
        [4, 9, "Kim"],
        [5, 8, "Th\u1EE7y"],
        [6, 7, "Th\u1ED5/H\u1ECFa"]
      ];
      for (const [b1, b2, el] of LUC_HOP) {
        if (a.branchIdx === b1 && b.branchIdx === b2 || a.branchIdx === b2 && b.branchIdx === b1) {
          interactions.push({
            kind: "\u0110\u1ECBa Chi L\u1EE5c H\u1EE3p",
            pair: `${a.branchName} (${a.labelVi}) \u2013 ${b.branchName} (${b.labelVi})`,
            nature: "H\xE0i h\xF2a",
            note: `T\u01B0\u01A1ng h\u1EE3p \u0111\u1ECBa chi xu h\u01B0\u1EDBng ${el}, h\u1ED7 tr\u1EE3 k\u1EBFt n\u1ED1i v\xE0 \u1ED5n \u0111\u1ECBnh.`
          });
        }
      }
      if (Math.abs(a.branchIdx - b.branchIdx) === 6) {
        interactions.push({
          kind: "\u0110\u1ECBa Chi L\u1EE5c Xung",
          pair: `${a.branchName} (${a.labelVi}) \u2694 ${b.branchName} (${b.labelVi})`,
          nature: "C\u1EA7n l\u01B0u \xFD",
          note: "Tr\u1EE5c \u0111\u1ED1i xung bi\u1EC3u th\u1ECB \u0111\u1ED9ng l\u1EF1c chuy\u1EC3n d\u1ECBch, thay \u0111\u1ED5i v\xE0 c\u1EA7n \u0111i\u1EC1u ti\u1EBFt nh\u1ECBp \u0111\u1ED9."
        });
      }
      const LUC_HAI = [
        [0, 7],
        [1, 6],
        [2, 5],
        [3, 4],
        [8, 11],
        [9, 10]
      ];
      for (const [b1, b2] of LUC_HAI) {
        if (a.branchIdx === b1 && b.branchIdx === b2 || a.branchIdx === b2 && b.branchIdx === b1) {
          interactions.push({
            kind: "\u0110\u1ECBa Chi L\u1EE5c H\u1EA1i",
            pair: `${a.branchName} (${a.labelVi}) \u2013 ${b.branchName} (${b.labelVi})`,
            nature: "C\u1EA7n l\u01B0u \xFD",
            note: "L\u01B0u \xFD s\u1EF1 l\u1EC7ch nh\u1ECBp k\u1EF3 v\u1ECDng ho\u1EB7c hi\u1EC3u nh\u1EA7m nh\u1ECF gi\u1EEFa hai b\u1ED1i c\u1EA3nh."
          });
        }
      }
    }
  }
  const branchSet = new Set(pillars.map((p) => p.branchIdx));
  const TAM_HOP = [
    { members: [8, 0, 4], name: "Th\xE2n\u2013T\xFD\u2013Th\xECn (Th\u1EE7y c\u1EE5c)" },
    { members: [11, 3, 7], name: "H\u1EE3i\u2013M\xE3o\u2013M\xF9i (M\u1ED9c c\u1EE5c)" },
    { members: [2, 6, 10], name: "D\u1EA7n\u2013Ng\u1ECD\u2013Tu\u1EA5t (H\u1ECFa c\u1EE5c)" },
    { members: [5, 9, 1], name: "T\u1EF5\u2013D\u1EADu\u2013S\u1EEDu (Kim c\u1EE5c)" }
  ];
  for (const th of TAM_HOP) {
    if (th.members.every((m) => branchSet.has(m))) {
      interactions.push({
        kind: "\u0110\u1ECBa Chi Tam H\u1EE3p",
        pair: th.name,
        nature: "Chuy\u1EC3n h\xF3a",
        note: "H\u1ED9i \u0111\u1EE7 Tam H\u1EE3p c\u1EE5c \u2014 n\u1ED9i l\u1EF1c h\u1ED9i t\u1EE5 m\u1EA1nh theo h\xE0nh t\u01B0\u01A1ng \u1EE9ng."
      });
    }
  }
  const decadeStartBranch = ((daySB.branch - daySB.stem) % 12 + 12) % 12;
  const kv1 = (decadeStartBranch + 10) % 12;
  const kv2 = (decadeStartBranch + 11) % 12;
  const khongVongBranches = [EARTHLY_BRANCHES[kv1], EARTHLY_BRANCHES[kv2]];
  const thanSat = [];
  const QUY_NHAN_MAP = {
    0: [1, 7],
    4: [1, 7],
    6: [1, 7],
    // Giáp, Mậu, Canh -> Sửu, Mùi
    1: [0, 8],
    5: [0, 8],
    // Ất, Kỷ -> Tý, Thân
    2: [11, 9],
    3: [11, 9],
    // Bính, Đinh -> Hợi, Dậu
    7: [2, 6],
    // Tân -> Dần, Ngọ
    8: [3, 5],
    9: [3, 5]
    // Nhâm, Quý -> Mão, Tỵ
  };
  const VAN_XUONG_MAP = {
    0: 5,
    1: 6,
    2: 8,
    3: 9,
    4: 8,
    5: 9,
    6: 11,
    7: 0,
    8: 2,
    9: 3
  };
  const dichMaForBranch = (b) => {
    if ([2, 6, 10].includes(b)) return 8;
    if ([8, 0, 4].includes(b)) return 2;
    if ([5, 9, 1].includes(b)) return 11;
    return 5;
  };
  const daoHoaForBranch = (b) => {
    if ([2, 6, 10].includes(b)) return 3;
    if ([8, 0, 4].includes(b)) return 9;
    if ([5, 9, 1].includes(b)) return 6;
    return 0;
  };
  const matchPillars = (targets) => pillars.filter((p) => targets.includes(p.branchIdx)).map((p) => p.labelVi);
  const qnTargets = QUY_NHAN_MAP[dayMasterStem] ?? [];
  const qnHits = matchPillars(qnTargets);
  if (qnHits.length) {
    thanSat.push({
      name: "Thi\xEAn \u1EA4t Qu\xFD Nh\xE2n",
      pillarLabels: qnHits,
      branches: qnTargets.map((b) => EARTHLY_BRANCHES[b]),
      note: "T\u01B0\u1EE3ng tr\u01B0ng cho s\u1EF1 h\u1ED7 tr\u1EE3 k\u1ECBp th\u1EDDi, c\u1ED1 v\u1EA5n v\xE0 n\u0103ng l\u1EF1c h\xF3a gi\u1EA3i t\xECnh hu\u1ED1ng kh\xF3."
    });
  }
  const vxTarget = VAN_XUONG_MAP[dayMasterStem];
  const vxHits = matchPillars([vxTarget]);
  if (vxHits.length) {
    thanSat.push({
      name: "V\u0103n X\u01B0\u01A1ng Qu\xFD Nh\xE2n",
      pillarLabels: vxHits,
      branches: [EARTHLY_BRANCHES[vxTarget]],
      note: "T\u01B0\u1EE3ng tr\u01B0ng cho t\u01B0 duy h\u1ECDc thu\u1EADt, di\u1EC5n \u0111\u1EA1t m\u1EA1ch l\u1EA1c v\xE0 kh\u1EA3 n\u0103ng t\u1EF1 h\u1ECDc s\xE2u."
    });
  }
  const dmTargets = Array.from(/* @__PURE__ */ new Set([dichMaForBranch(yearBranch), dichMaForBranch(daySB.branch)]));
  const dmHits = matchPillars(dmTargets);
  if (dmHits.length) {
    thanSat.push({
      name: "D\u1ECBch M\xE3",
      pillarLabels: dmHits,
      branches: dmTargets.map((b) => EARTHLY_BRANCHES[b]),
      note: "G\u1EE3i \xFD c\u01A1 h\u1ED9i \u0111\u1EBFn t\u1EEB s\u1EF1 d\u1ECBch chuy\u1EC3n, \u0111\u1ED5i m\u1EDBi m\xF4i tr\u01B0\u1EDDng ho\u1EB7c h\u1EE3p t\xE1c \u0111a \u0111\u1ECBa ph\u01B0\u01A1ng."
    });
  }
  const dhTargets = Array.from(/* @__PURE__ */ new Set([daoHoaForBranch(yearBranch), daoHoaForBranch(daySB.branch)]));
  const dhHits = matchPillars(dhTargets);
  if (dhHits.length) {
    thanSat.push({
      name: "\u0110\xE0o Hoa (H\xE0m Tr\xEC)",
      pillarLabels: dhHits,
      branches: dhTargets.map((b) => EARTHLY_BRANCHES[b]),
      note: "T\u01B0\u1EE3ng tr\u01B0ng cho s\u1EE9c h\xFAt giao ti\u1EBFp, th\u1EA9m m\u1EF9 v\xE0 duy\xEAn t\u01B0\u01A1ng t\xE1c x\xE3 h\u1ED9i."
    });
  }
  const totalEl = Object.values(dist).reduce((a, b) => a + b, 0) || 1;
  const di = ELEMENT_ORDER.indexOf(dayMasterEl);
  const resourceEl = ELEMENT_ORDER[(di + 4) % 5];
  const selfEl = dayMasterEl;
  const supportRatio = (dist[selfEl] + dist[resourceEl]) / totalEl * 100;
  const strengthScore = Math.round(Math.min(100, Math.max(0, supportRatio)));
  const strengthEstimate = strengthScore >= 48 ? "V\u01B0\u1EE3ng" : strengthScore >= 34 ? "C\xE2n b\u1EB1ng" : "Nh\u01B0\u1EE3c";
  const outputEl = ELEMENT_ORDER[(di + 1) % 5];
  const wealthEl = ELEMENT_ORDER[(di + 2) % 5];
  const officerEl = ELEMENT_ORDER[(di + 3) % 5];
  const favorableElements = strengthEstimate === "V\u01B0\u1EE3ng" ? [outputEl, wealthEl, officerEl] : [resourceEl, selfEl];
  const cautionElements = strengthEstimate === "V\u01B0\u1EE3ng" ? [resourceEl, selfEl] : [outputEl, officerEl];
  const isYangYear = yearStem % 2 === 0;
  const isForward = profile.genderConvention === "male" && isYangYear || profile.genderConvention === "female" && !isYangYear;
  const step = isForward ? 1 : -1;
  const degInTerm = (sunLon - 315 + 360) % 30;
  const distDeg = isForward ? 30 - degInTerm : degInTerm;
  const startAge = Math.max(1, Math.min(10, Math.round(distDeg / 3)));
  const luckPillars = Array.from({ length: 8 }, (_, idx) => {
    const offset = (idx + 1) * step;
    const s = ((monthStem + offset) % 10 + 10) % 10;
    const b = ((monthBranch + offset) % 12 + 12) % 12;
    const age = startAge + idx * 10;
    return {
      index: idx + 1,
      startAge: age,
      endAge: age + 9,
      startYear: btYear + age,
      canChi: getStemBranchLabel(s, b),
      stemElement: STEM_ELEMENT[s],
      branchElement: BRANCH_ELEMENT[b],
      tenGodVi: getTenGod(dayMasterStem, s)
    };
  });
  const now = /* @__PURE__ */ new Date();
  const tzNow = new Date(now.getTime() + tz * 3600 * 1e3);
  const nowDay = tzNow.getUTCDate();
  const nowMonth = tzNow.getUTCMonth() + 1;
  const nowYear = tzNow.getUTCFullYear();
  const nowHour = tzNow.getUTCHours();
  const nowMin = tzNow.getUTCMinutes();
  const todayJdExact = jdFromDate(nowDay, nowMonth, nowYear) + (nowHour + nowMin / 60) / 24;
  const todaySunLon = getSunLongitudeDeg(todayJdExact, tz);
  const curBtYear = getSolarBatTuYear(nowDay, nowMonth, nowYear, tz, nowHour, nowMin);
  const activeRefYear = referenceYear === nowYear ? curBtYear : referenceYear;
  const curYearStem = ((activeRefYear + 6) % 10 + 10) % 10;
  const curYearBranch = ((activeRefYear + 8) % 12 + 12) % 12;
  const curMonthBranch = getSolarMonthBranch(todaySunLon);
  const curMonthOrder = (curMonthBranch - 2 + 12) % 12;
  const curMonth = curMonthOrder + 1;
  const curMonthStem = (curYearStem % 5 * 2 + 2 + curMonthOrder) % 10;
  const termIdx = getSolarTermIndex(jdSolarExact, tz);
  const notes = [
    `Tr\u1EE5 th\xE1ng x\xE1c \u0111\u1ECBnh theo ti\u1EBFt kh\xED (kinh \u0111\u1ED9 M\u1EB7t Tr\u1EDDi ${sunLon.toFixed(2)}\xB0 \u2014 ${SOLAR_TERM_NAMES[termIdx]}).`,
    `\u0110\u1EA1i v\u1EADn kh\u1EDFi theo chi\u1EC1u ${isForward ? "Thu\u1EADn" : "Ngh\u1ECBch"} d\u1EF1a tr\xEAn n\u0103m ${isYangYear ? "D\u01B0\u01A1ng" : "\xC2m"} v\xE0 quy \u01B0\u1EDBc gi\u1EDBi t\xEDnh tr\u01B0\u1EDDng ph\xE1i T\u1EED B\xECnh.`,
    "Ph\xE2n t\xEDch c\xE2n b\u1EB1ng Ng\u0169 H\xE0nh \xE1p d\u1EE5ng tr\u1ECDng s\u1ED1 c\u1ED5 \u0111i\u1EC3n (Can 1.0 \xB7 Chi 1.0 \xB7 Nguy\u1EC7t L\u1EC7nh 1.6 \xB7 T\xE0ng Can B\u1EA3n/Trung/D\u01B0 kh\xED) v\xE0 ch\u1EC9 mang t\xEDnh chi\xEAm nghi\u1EC7m bi\u1EC3u t\u01B0\u1EE3ng."
  ];
  if (profile.timeCertainty !== "exact") {
    notes.push("C\u1EA3nh b\xE1o: Gi\u1EDD sinh ch\u01B0a ch\u1EAFc ch\u1EAFn ch\xEDnh x\xE1c \u2014 Tr\u1EE5 Gi\u1EDD v\xE0 c\xE1c lu\u1EADn \u0111i\u1EC3m li\xEAn quan c\xF3 \u0111\u1ED9 b\u1EA5t \u0111\u1ECBnh cao.");
  }
  if (profile.hour >= 23) {
    notes.push("\xC1p d\u1EE5ng quy \u01B0\u1EDBc chuy\u1EC3n ng\xE0y t\u1EEB 23:00 (gi\u1EDD T\xFD mu\u1ED9n / D\u1EA1 T\xFD) cho Tr\u1EE5 Ng\xE0y.");
  }
  return {
    school: "T\u1EED B\xECnh C\u1ED5 \u0110i\u1EC3n (Ti\u1EBFt Kh\xED Thi\xEAn V\u0103n)",
    epistemicClass: "SYMBOLIC",
    solarDateLabel: `${String(adjustedSolar.day).padStart(2, "0")}/${String(adjustedSolar.month).padStart(2, "0")}/${adjustedSolar.year} ${String(profile.hour).padStart(2, "0")}:${String(profile.minute).padStart(2, "0")} (UTC${tz >= 0 ? "+" : ""}${tz})`,
    solarTermAtBirth: SOLAR_TERM_NAMES[termIdx],
    pillars,
    dayMaster: {
      stemIdx: dayMasterStem,
      stemName: HEAVENLY_STEMS[dayMasterStem],
      element: dayMasterEl,
      polarity: STEM_POLARITY[dayMasterStem],
      strengthEstimate,
      strengthScore,
      favorableElements,
      cautionElements
    },
    elementDistribution: dist,
    luckPillars,
    currentYearPillar: {
      year: activeRefYear,
      canChi: getStemBranchLabel(curYearStem, curYearBranch),
      tenGodVi: getTenGod(dayMasterStem, curYearStem)
    },
    currentMonthPillar: {
      month: curMonth,
      canChi: getStemBranchLabel(curMonthStem, curMonthBranch),
      tenGodVi: getTenGod(dayMasterStem, curMonthStem)
    },
    interactions,
    khongVongBranches,
    thanSat,
    notes,
    ruleSource: "Quy \u01B0\u1EDBc T\u1EED B\xECnh chu\u1EA9n (Tam M\u1EC7nh Th\xF4ng H\u1ED9i / Tr\xEDch Thi\xEAn T\u1EE7y) \xB7 Ti\u1EBFt Kh\xED Jean Meeus"
  };
}

// src/lib/calculations/astrology.ts
var ZODIAC_SIGNS = [
  { index: 0, nameVi: "B\u1EA1ch D\u01B0\u01A1ng", nameEn: "Aries", symbol: "\u2648", element: "Fire", elementVi: "H\u1ECFa" },
  { index: 1, nameVi: "Kim Ng\u01B0u", nameEn: "Taurus", symbol: "\u2649", element: "Earth", elementVi: "Th\u1ED5" },
  { index: 2, nameVi: "Song T\u1EED", nameEn: "Gemini", symbol: "\u264A", element: "Air", elementVi: "Kh\xED" },
  { index: 3, nameVi: "C\u1EF1 Gi\u1EA3i", nameEn: "Cancer", symbol: "\u264B", element: "Water", elementVi: "Th\u1EE7y" },
  { index: 4, nameVi: "S\u01B0 T\u1EED", nameEn: "Leo", symbol: "\u264C", element: "Fire", elementVi: "H\u1ECFa" },
  { index: 5, nameVi: "X\u1EED N\u1EEF", nameEn: "Virgo", symbol: "\u264D", element: "Earth", elementVi: "Th\u1ED5" },
  { index: 6, nameVi: "Thi\xEAn B\xECnh", nameEn: "Libra", symbol: "\u264E", element: "Air", elementVi: "Kh\xED" },
  { index: 7, nameVi: "B\u1ECD C\u1EA1p", nameEn: "Scorpio", symbol: "\u264F", element: "Water", elementVi: "Th\u1EE7y" },
  { index: 8, nameVi: "Nh\xE2n M\xE3", nameEn: "Sagittarius", symbol: "\u2650", element: "Fire", elementVi: "H\u1ECFa" },
  { index: 9, nameVi: "Ma K\u1EBFt", nameEn: "Capricorn", symbol: "\u2651", element: "Earth", elementVi: "Th\u1ED5" },
  { index: 10, nameVi: "B\u1EA3o B\xECnh", nameEn: "Aquarius", symbol: "\u2652", element: "Air", elementVi: "Kh\xED" },
  { index: 11, nameVi: "Song Ng\u01B0", nameEn: "Pisces", symbol: "\u2653", element: "Water", elementVi: "Th\u1EE7y" }
];
var DEG = Math.PI / 180;
var RAD = 180 / Math.PI;
function norm360(x) {
  let r = x % 360;
  if (r < 0) r += 360;
  return r;
}
function getJulianDayUT(year, month, day, utcHourDecimal) {
  const baseJD = jdFromDate(day, month, year) - 0.5;
  return baseJD + utcHourDecimal / 24;
}
function computeSunLongitude(d) {
  const L = norm360(280.46 + 0.9856474 * d);
  const g = norm360(357.528 + 0.9856003 * d) * DEG;
  return norm360(L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g));
}
function computeMoonLongitude(d) {
  const L = norm360(218.316 + 13.176396 * d);
  const M = norm360(134.963 + 13.064993 * d) * DEG;
  const F = norm360(93.272 + 13.22935 * d) * DEG;
  const D = norm360(297.85 + 12.190749 * d) * DEG;
  const Ms = norm360(357.529 + 0.9856 * d) * DEG;
  return norm360(
    L + 6.289 * Math.sin(M) + 1.274 * Math.sin(2 * D - M) + 0.658 * Math.sin(2 * D) + 0.214 * Math.sin(2 * M) - 0.186 * Math.sin(Ms) - 0.114 * Math.sin(2 * F)
  );
}
function helioXY(el, d) {
  const N = norm360(el.N0 + el.Nd * d) * DEG;
  const inc = (el.i0 + el.id * d) * DEG;
  const w = norm360(el.w0 + el.wd * d) * DEG;
  const a = el.a;
  const e = el.e0 + el.ed * d;
  const M = norm360(el.M0 + el.Md * d) * DEG;
  let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
  for (let iter = 0; iter < 4; iter++) {
    const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= dE;
  }
  const xv = a * (Math.cos(E) - e);
  const yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const v = Math.atan2(yv, xv);
  const r = Math.hypot(xv, yv);
  const xh = r * (Math.cos(N) * Math.cos(v + w) - Math.sin(N) * Math.sin(v + w) * Math.cos(inc));
  const yh = r * (Math.sin(N) * Math.cos(v + w) + Math.cos(N) * Math.sin(v + w) * Math.cos(inc));
  return { x: xh, y: yh };
}
function earthHelioXY(d) {
  const sunLon = computeSunLongitude(d) * DEG;
  const M = norm360(357.528 + 0.9856003 * d) * DEG;
  const r = 1.00014 - 0.01671 * Math.cos(M) - 14e-5 * Math.cos(2 * M);
  return { x: -r * Math.cos(sunLon), y: -r * Math.sin(sunLon) };
}
var PLANET_ELEMS = {
  mercury: { N0: 48.3313, Nd: 324587e-10, i0: 7.0047, id: 5e-8, w0: 29.1241, wd: 101444e-10, a: 0.387098, e0: 0.205635, ed: 559e-12, M0: 168.6562, Md: 4.0923344368 },
  venus: { N0: 76.6799, Nd: 24659e-9, i0: 3.3946, id: 275e-10, w0: 54.891, wd: 138374e-10, a: 0.72333, e0: 6773e-6, ed: -1302e-12, M0: 48.0052, Md: 1.6021302244 },
  mars: { N0: 49.5574, Nd: 211081e-10, i0: 1.8497, id: -178e-10, w0: 286.5016, wd: 292961e-10, a: 1.523688, e0: 0.093405, ed: 2516e-12, M0: 18.6021, Md: 0.5240207766 },
  jupiter: { N0: 100.4542, Nd: 276854e-10, i0: 1.303, id: -1557e-10, w0: 273.8777, wd: 164505e-10, a: 5.20256, e0: 0.048498, ed: 4469e-12, M0: 19.895, Md: 0.0830853001 },
  saturn: { N0: 113.6634, Nd: 23898e-9, i0: 2.4886, id: -1081e-10, w0: 339.3939, wd: 297661e-10, a: 9.55475, e0: 0.055546, ed: -9499e-12, M0: 316.967, Md: 0.0334442282 },
  uranus: { N0: 74.0005, Nd: 13978e-9, i0: 0.7733, id: 19e-9, w0: 96.6612, wd: 30565e-9, a: 19.18171, e0: 0.047318, ed: 745e-11, M0: 142.5905, Md: 0.011725806 },
  neptune: { N0: 131.7806, Nd: 30173e-9, i0: 1.77, id: -255e-9, w0: 272.8461, wd: -6027e-9, a: 30.05826, e0: 8606e-6, ed: 215e-11, M0: 260.2471, Md: 5995147e-9 },
  pluto: { N0: 110.299, Nd: 0, i0: 17.141, id: 0, w0: 113.834, wd: 0, a: 39.482, e0: 0.2488, ed: 0, M0: 14.53, Md: 3977e-6 }
};
function computeGeocentricLon(planetKey, d) {
  if (planetKey === "sun") return computeSunLongitude(d);
  if (planetKey === "moon") return computeMoonLongitude(d);
  const el = PLANET_ELEMS[planetKey];
  const dElem = planetKey === "pluto" ? d : d + 1.5;
  const p = helioXY(el, dElem);
  const e = earthHelioXY(d);
  return norm360(Math.atan2(p.y - e.y, p.x - e.x) * RAD);
}
function computeAscAndMC(jdUT, latitudeDeg, longitudeDeg) {
  const T = (jdUT - 2451545) / 36525;
  const gmst = norm360(
    280.46061837 + 360.98564736629 * (jdUT - 2451545) + 387933e-9 * T * T
  );
  const lst = norm360(gmst + longitudeDeg) * DEG;
  const eps = (23.4392911 - 0.0130042 * T) * DEG;
  const lat = latitudeDeg * DEG;
  const mcLon = norm360(Math.atan2(Math.sin(lst), Math.cos(lst) * Math.cos(eps)) * RAD);
  const ascLon = norm360(
    Math.atan2(
      Math.cos(lst),
      -(Math.sin(eps) * Math.tan(lat) + Math.cos(eps) * Math.sin(lst))
    ) * RAD
  );
  return { ascLon, mcLon };
}
function signFromLon(lon) {
  const normalized = norm360(lon);
  const signIdx = Math.floor(normalized / 30) % 12;
  return {
    sign: ZODIAC_SIGNS[signIdx],
    degreeInSign: Number((normalized % 30).toFixed(1))
  };
}
var PLANET_META = [
  { id: "sun", nameVi: "M\u1EB7t Tr\u1EDDi", nameEn: "Sun", symbol: "\u2609", meaning: "B\u1EA3n s\u1EAFc c\u1ED1t l\xF5i, \u0111\u1ED9ng l\u1EF1c s\xE1ng t\u1EA1o v\xE0 \xFD ch\xED bi\u1EC3u \u0111\u1EA1t." },
  { id: "moon", nameVi: "M\u1EB7t Tr\u0103ng", nameEn: "Moon", symbol: "\u263D", meaning: "\u0110\u1EDDi s\u1ED1ng c\u1EA3m x\xFAc, nhu c\u1EA7u an to\xE0n v\xE0 ph\u1EA3n x\u1EA1 tr\u1EF1c gi\xE1c." },
  { id: "mercury", nameVi: "Sao Th\u1EE7y", nameEn: "Mercury", symbol: "\u263F", meaning: "Phong c\xE1ch t\u01B0 duy, h\u1ECDc h\u1ECFi v\xE0 truy\u1EC1n \u0111\u1EA1t th\xF4ng tin." },
  { id: "venus", nameVi: "Sao Kim", nameEn: "Venus", symbol: "\u2640", meaning: "Gi\xE1 tr\u1ECB c\xE1 nh\xE2n, th\u1EA9m m\u1EF9 v\xE0 c\xE1ch x\xE2y d\u1EF1ng g\u1EAFn k\u1EBFt." },
  { id: "mars", nameVi: "Sao H\u1ECFa", nameEn: "Mars", symbol: "\u2642", meaning: "N\u0103ng l\u01B0\u1EE3ng h\xE0nh \u0111\u1ED9ng, quy\u1EBFt \u0111o\xE1n v\xE0 c\xE1ch x\u1EED l\xFD xung \u0111\u1ED9t." },
  { id: "jupiter", nameVi: "Sao M\u1ED9c", nameEn: "Jupiter", symbol: "\u2643", meaning: "T\u1EA7m nh\xECn m\u1EDF r\u1ED9ng, ni\u1EC1m tin v\xE0 khuynh h\u01B0\u1EDBng h\u1ECDc thu\u1EADt." },
  { id: "saturn", nameVi: "Sao Th\u1ED5", nameEn: "Saturn", symbol: "\u2644", meaning: "K\u1EF7 lu\u1EADt, tr\xE1ch nhi\u1EC7m d\xE0i h\u1EA1n v\xE0 b\xE0i h\u1ECDc tr\u01B0\u1EDFng th\xE0nh." },
  { id: "uranus", nameVi: "Sao Thi\xEAn V\u01B0\u01A1ng", nameEn: "Uranus", symbol: "\u2645", meaning: "Tinh th\u1EA7n \u0111\u1ED5i m\u1EDBi, \u0111\u1ED9c l\u1EADp v\xE0 \u0111\u1ED9t ph\xE1 t\u01B0 duy." },
  { id: "neptune", nameVi: "Sao H\u1EA3i V\u01B0\u01A1ng", nameEn: "Neptune", symbol: "\u2646", meaning: "Tr\xED t\u01B0\u1EDFng t\u01B0\u1EE3ng, l\xFD t\u01B0\u1EDFng v\xE0 c\u1EA3m nh\u1EADn tinh t\u1EBF." },
  { id: "pluto", nameVi: "Sao Di\xEAm V\u01B0\u01A1ng", nameEn: "Pluto", symbol: "\u2647", meaning: "Qu\xE1 tr\xECnh chuy\u1EC3n h\xF3a s\xE2u s\u1EAFc v\xE0 t\xE1i thi\u1EBFt n\u1ED9i l\u1EF1c." }
];
var ASPECT_DEFS = [
  { type: "Conjunction", typeVi: "Tr\xF9ng t\u1EE5", angle: 0, orb: 7, nature: "T\u1EADp trung" },
  { type: "Sextile", typeVi: "L\u1EE5c h\u1EE3p", angle: 60, orb: 5, nature: "H\xE0i h\xF2a" },
  { type: "Square", typeVi: "Vu\xF4ng g\xF3c", angle: 90, orb: 6, nature: "Th\u1EED th\xE1ch" },
  { type: "Trine", typeVi: "Tam h\u1EE3p", angle: 120, orb: 7, nature: "H\xE0i h\xF2a" },
  { type: "Opposition", typeVi: "\u0110\u1ED1i \u0111\u1EC9nh", angle: 180, orb: 7, nature: "Th\u1EED th\xE1ch" }
];
var SIGN_MODALITY = [
  "Cardinal",
  "Fixed",
  "Mutable",
  // Aries, Taurus, Gemini
  "Cardinal",
  "Fixed",
  "Mutable",
  // Cancer, Leo, Virgo
  "Cardinal",
  "Fixed",
  "Mutable",
  // Libra, Scorpio, Sagittarius
  "Cardinal",
  "Fixed",
  "Mutable"
  // Capricorn, Aquarius, Pisces
];
var SIGN_RULER_ID = [
  "mars",
  "venus",
  "mercury",
  "moon",
  "sun",
  "mercury",
  "venus",
  "pluto",
  "jupiter",
  "saturn",
  "uranus",
  "neptune"
];
function computeMeanLunarNode(d) {
  const T = d / 36525;
  return norm360(
    125.04452 - 1934.136261 * T + 20708e-7 * T * T + T * T * T / 45e4
  );
}
function isPlanetRetrogradeAt(planetId, d) {
  if (planetId === "sun" || planetId === "moon") return false;
  const lonBefore = computeGeocentricLon(planetId, d - 0.5);
  const lonAfter = computeGeocentricLon(planetId, d + 0.5);
  let delta = lonAfter - lonBefore;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return delta < 0;
}
function computeLunarPhase(sunLon, moonLon) {
  const angle = norm360(moonLon - sunLon);
  const illuminationPct = Math.round((1 - Math.cos(angle * DEG)) / 2 * 100);
  if (angle < 22.5 || angle >= 337.5) {
    return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: "Tr\u0103ng Non (S\xF3c)", phaseEn: "New Moon", archetypeVi: "Kh\u1EDFi ph\xE1t b\u1EA3n n\u0103ng, gieo \xFD ni\u1EC7m m\u1EDBi." };
  }
  if (angle < 67.5) {
    return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: "Tr\u0103ng L\u01B0\u1EE1i Li\u1EC1m \u0110\u1EA7u Th\xE1ng", phaseEn: "Waxing Crescent", archetypeVi: "V\u01B0\u01A1n l\xEAn t\u1EEB th\u1EED th\xE1ch, b\u1ED3i \u0111\u1EAFp quy\u1EBFt t\xE2m." };
  }
  if (angle < 112.5) {
    return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: "Tr\u0103ng Th\u01B0\u1EE3ng Huy\u1EC1n", phaseEn: "First Quarter", archetypeVi: "H\xE0nh \u0111\u1ED9ng d\u1EE9t kho\xE1t, v\u01B0\u1EE3t qua ng\xE3 r\u1EBD." };
  }
  if (angle < 157.5) {
    return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: "Tr\u0103ng Tr\u01B0\u01A1ng Khuy\u1EBFt", phaseEn: "Waxing Gibbous", archetypeVi: "Tinh ch\u1EC9nh k\u1EF9 n\u0103ng, ho\xE0n thi\u1EC7n chi ti\u1EBFt." };
  }
  if (angle < 202.5) {
    return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: "Tr\u0103ng Tr\xF2n (V\u1ECDng)", phaseEn: "Full Moon", archetypeVi: "S\xE1ng t\u1ECF nh\u1EADn th\u1EE9c, c\xE2n b\u1EB1ng \u0111\u1ED1i c\u1EF1c." };
  }
  if (angle < 247.5) {
    return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: "Tr\u0103ng Sau R\u1EB1m", phaseEn: "Waning Gibbous", archetypeVi: "Chia s\u1EBB tri th\u1EE9c, truy\u1EC1n \u0111\u1EA1t kinh nghi\u1EC7m." };
  }
  if (angle < 292.5) {
    return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: "Tr\u0103ng H\u1EA1 Huy\u1EC1n", phaseEn: "Last Quarter", archetypeVi: "Ph\u1EA3n t\u01B0, bu\xF4ng b\u1ECF khu\xF4n m\u1EABu c\u0169." };
  }
  return { angleDeg: Number(angle.toFixed(1)), illuminationPct, phaseVi: "Tr\u0103ng T\xE0n (Balsamic)", phaseEn: "Waning Crescent", archetypeVi: "Chi\u1EC1u s\xE2u tr\u1EF1c gi\xE1c, chu\u1EA9n b\u1ECB chu k\u1EF3 m\u1EDBi." };
}
function calculateNatalChart(profile, referenceDate = /* @__PURE__ */ new Date()) {
  const tz = profile.timezoneOffsetHours ?? 7;
  const solar = profile.inputType === "lunar" ? convertLunarToSolar(profile.day, profile.month, profile.year, Boolean(profile.isLunarLeapMonth), tz) : { day: profile.day, month: profile.month, year: profile.year };
  const localHourDec = profile.hour + profile.minute / 60;
  const utcHourDec = localHourDec - tz;
  const jdUT = getJulianDayUT(solar.year, solar.month, solar.day, utcHourDec);
  const d = jdUT - 2451545;
  const { ascLon, mcLon } = computeAscAndMC(jdUT, profile.latitude ?? 10.7769, profile.longitude ?? 106.7009);
  const ascInfo = signFromLon(ascLon);
  const mcInfo = signFromLon(mcLon);
  const planets = PLANET_META.map((pm) => {
    const lon = computeGeocentricLon(pm.id, d);
    const { sign, degreeInSign } = signFromLon(lon);
    const house = (sign.index - ascInfo.sign.index + 12) % 12 + 1;
    const isRetrograde = isPlanetRetrogradeAt(pm.id, d);
    return {
      id: pm.id,
      nameVi: pm.nameVi,
      nameEn: pm.nameEn,
      symbol: pm.symbol,
      longitude: Number(lon.toFixed(2)),
      sign,
      degreeInSign,
      house,
      isRetrograde,
      meaning: pm.meaning
    };
  });
  const nnLon = computeMeanLunarNode(d);
  const snLon = norm360(nnLon + 180);
  const nnInfo = signFromLon(nnLon);
  const snInfo = signFromLon(snLon);
  const nnHouse = (nnInfo.sign.index - ascInfo.sign.index + 12) % 12 + 1;
  const snHouse = (snInfo.sign.index - ascInfo.sign.index + 12) % 12 + 1;
  const rulerId = SIGN_RULER_ID[ascInfo.sign.index] ?? "sun";
  const rulerPlanet = planets.find((p) => p.id === rulerId) ?? planets[0];
  const chartRuler = {
    planetId: rulerPlanet.id,
    nameVi: rulerPlanet.nameVi,
    nameEn: rulerPlanet.nameEn,
    symbol: rulerPlanet.symbol,
    sign: rulerPlanet.sign,
    house: rulerPlanet.house,
    isRetrograde: Boolean(rulerPlanet.isRetrograde)
  };
  const lunarPhase = computeLunarPhase(planets[0].longitude, planets[1].longitude);
  const aspects = [];
  for (let i = 0; i < planets.length; i++) {
    for (let j = i + 1; j < planets.length; j++) {
      let diff = Math.abs(planets[i].longitude - planets[j].longitude);
      if (diff > 180) diff = 360 - diff;
      for (const ad of ASPECT_DEFS) {
        const orb = Math.abs(diff - ad.angle);
        if (orb <= ad.orb) {
          aspects.push({
            planetA: planets[i].nameVi,
            planetB: planets[j].nameVi,
            type: ad.type,
            typeVi: ad.typeVi,
            exactAngle: ad.angle,
            actualAngle: Number(diff.toFixed(1)),
            orb: Number(orb.toFixed(1)),
            nature: ad.nature
          });
          break;
        }
      }
    }
  }
  aspects.sort((a, b) => a.orb - b.orb);
  const refJD = getJulianDayUT(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth() + 1,
    referenceDate.getUTCDate(),
    referenceDate.getUTCHours()
  );
  const dRef = refJD - 2451545;
  const transitPlanets = ["sun", "mercury", "mars", "jupiter", "saturn"];
  const transitsNow = transitPlanets.map((pid) => {
    const meta = PLANET_META.find((p) => p.id === pid);
    const lon = computeGeocentricLon(pid, dRef);
    const rx = isPlanetRetrogradeAt(pid, dRef);
    const { sign } = signFromLon(lon);
    const natalHouse = (sign.index - ascInfo.sign.index + 12) % 12 + 1;
    return {
      planet: meta.nameVi,
      currentSign: sign,
      natalHouse,
      isRetrograde: rx,
      note: `Qu\xE1 c\u1EA3nh t\u1EA1i cung ${sign.nameVi}${rx ? " (Ngh\u1ECBch h\xE0nh Rx)" : ""}, nh\xE0 s\u1ED1 ${natalHouse} (Whole Sign).`
    };
  });
  const elementBalance = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
  const modalityBalance = { Cardinal: 0, Fixed: 0, Mutable: 0 };
  planets.forEach((p) => {
    elementBalance[p.sign.element] += 1;
    modalityBalance[SIGN_MODALITY[p.sign.index]] += 1;
  });
  const sunSign = planets[0].sign;
  const moonSign = planets[1].sign;
  return {
    epistemicClass: "SYMBOLIC",
    zodiacSystem: "Tropical Zodiac (Ho\xE0ng \u0111\u1EA1o Nhi\u1EC7t \u0111\u1EDBi)",
    houseSystem: "Whole Sign Houses (H\u1EC7 nh\xE0 To\xE0n cung)",
    julianDayUT: Number(jdUT.toFixed(4)),
    sunSign,
    moonSign,
    ascendant: { longitude: Number(ascLon.toFixed(2)), sign: ascInfo.sign, degreeInSign: ascInfo.degreeInSign },
    midheaven: { longitude: Number(mcLon.toFixed(2)), sign: mcInfo.sign, degreeInSign: mcInfo.degreeInSign },
    northNode: { longitude: Number(nnLon.toFixed(2)), sign: nnInfo.sign, degreeInSign: nnInfo.degreeInSign, house: nnHouse },
    southNode: { longitude: Number(snLon.toFixed(2)), sign: snInfo.sign, degreeInSign: snInfo.degreeInSign, house: snHouse },
    chartRuler,
    lunarPhase,
    planets,
    aspects: aspects.slice(0, 14),
    transitsNow,
    elementBalance,
    modalityBalance,
    ephemerisNote: "T\xEDnh to\xE1n theo ph\u01B0\u01A1ng tr\xECnh qu\u1EF9 \u0111\u1EA1o Kepler J2000.0 (Jean Meeus / Schlyter), t\xEDch h\u1EE3p ph\xE1t hi\u1EC7n Ngh\u1ECBch h\xE0nh (Rx), B\u1EAFc/Nam Giao (La H\u1EA7u/K\u1EBF \u0110\xF4) v\xE0 Pha Tr\u0103ng l\xFAc sinh. Mang \xFD ngh\u0129a bi\u1EC3u t\u01B0\u1EE3ng v\u0103n h\xF3a, kh\xF4ng thay th\u1EBF kh\u1EB3ng \u0111\u1ECBnh khoa h\u1ECDc."
  };
}

// src/lib/calculations/timingRadar.ts
var TIMING_MODE_META = {
  expand: {
    vi: "M\u1EDF r\u1ED9ng",
    en: "Expand",
    descVi: "Thu\u1EADn l\u1EE3i v\u1EC1 m\u1EB7t bi\u1EC3u t\u01B0\u1EE3ng \u0111\u1EC3 kh\u1EDFi x\u01B0\u1EDBng k\u1EBF ho\u1EA1ch m\u1EDBi, h\u1ECDc h\u1ECFi v\xE0 k\u1EBFt n\u1ED1i.",
    descEn: "Symbolic alignment favoring new initiatives, outreach, and learning.",
    color: "#E5C76B",
    badgeClass: "border-[#D4AF37]/45 bg-[#D4AF37]/15 text-[#F8E8B0]"
  },
  focus: {
    vi: "T\u1EADp trung",
    en: "Focus",
    descVi: "Nh\u1ECBp \u0111\u1ED9 c\xE2n b\u1EB1ng \u0111\u1EC3 \u0111\xE0o s\xE2u chuy\xEAn m\xF4n, ho\xE0n thi\u1EC7n c\xF4ng vi\u1EC7c tr\u1ECDng t\xE2m.",
    descEn: "Balanced rhythm for deep execution and focused skill building.",
    color: "#7DD3FC",
    badgeClass: "border-sky-400/35 bg-sky-400/10 text-sky-200"
  },
  consolidate: {
    vi: "C\u1EE7ng c\u1ED1",
    en: "Consolidate",
    descVi: "\u01AFu ti\xEAn r\xE0 so\xE1t ng\xE2n s\xE1ch, t\u1ED1i \u01B0u quy tr\xECnh, gi\u1EEF nh\u1ECBp \u1ED5n \u0111\u1ECBnh v\xE0 ki\u1EC3m tra gi\u1EA3 \u0111\u1ECBnh.",
    descEn: "Ideal for reviewing budgets, tightening processes, and testing assumptions.",
    color: "#C4B5FD",
    badgeClass: "border-violet-400/35 bg-violet-400/10 text-violet-200"
  },
  rest: {
    vi: "Ngh\u1EC9 ng\u01A1i",
    en: "Rest",
    descVi: "Nh\u1ECBp ch\u1EADm ph\xF9 h\u1EE3p \u0111\u1EC3 chi\xEAm nghi\u1EC7m, n\u1EA1p l\u1EA1i n\u0103ng l\u01B0\u1EE3ng v\xE0 \u0111i\u1EC1u ch\u1EC9nh m\u1EE5c ti\xEAu.",
    descEn: "Gentler pacing suited for reflection, recovery, and recalibrating goals.",
    color: "#94A3B8",
    badgeClass: "border-slate-400/35 bg-slate-400/10 text-slate-200"
  }
};
var PERSONAL_MONTH_THEMES = {
  1: {
    score: 82,
    vi: "Kh\u1EDFi \u0111\u1EA7u & Ch\u1EE7 \u0111\u1ED9ng",
    en: "Initiation & Ownership",
    promptVi: "Ch\u1ECDn m\u1ED9t \u01B0u ti\xEAn duy nh\u1EA5t \u0111\u1EC3 kh\u1EDFi \u0111\u1ED9ng r\xF5 r\xE0ng k\xE8m m\u1ED1c ki\u1EC3m ch\u1EE9ng.",
    promptEn: "Choose one clear initiative to launch with a measurable checkpoint."
  },
  2: {
    score: 52,
    vi: "H\u1EE3p t\xE1c & L\u1EAFng nghe",
    en: "Cooperation & Listening",
    promptVi: "D\xE0nh th\u1EDDi gian \u0111\u1ED3ng b\u1ED9 k\u1EF3 v\u1ECDng v\u1EDBi \u0111\u1ED1i t\xE1c v\xE0 ki\xEAn nh\u1EABn quan s\xE1t.",
    promptEn: "Align expectations with collaborators and practice patient observation."
  },
  3: {
    score: 78,
    vi: "Di\u1EC5n \u0111\u1EA1t & S\xE1ng t\u1EA1o",
    en: "Expression & Creativity",
    promptVi: "Chia s\u1EBB \xFD t\u01B0\u1EDFng, tr\xECnh b\xE0y k\u1EBFt qu\u1EA3 h\u1ECDc t\u1EADp ho\u1EB7c l\xE0m m\u1EDBi c\xE1ch giao ti\u1EBFp.",
    promptEn: "Share ideas, present learnings, or refresh how you communicate."
  },
  4: {
    score: 56,
    vi: "N\u1EC1n t\u1EA3ng & K\u1EF7 lu\u1EADt",
    en: "Structure & Discipline",
    promptVi: "H\u1EC7 th\u1ED1ng h\xF3a l\u1ECBch l\xE0m vi\u1EC7c, r\xE0 so\xE1t t\xE0i ch\xEDnh c\xE1 nh\xE2n v\xE0 quy tr\xECnh l\xF5i.",
    promptEn: "Systemize workflows, review personal finances, and reinforce core habits."
  },
  5: {
    score: 74,
    vi: "Linh ho\u1EA1t & \u0110\u1ED5i m\u1EDBi",
    en: "Agility & Adaptation",
    promptVi: "Th\u1EED nghi\u1EC7m nh\u1ECF c\xF3 ki\u1EC3m so\xE1t v\xE0 s\u1EB5n s\xE0ng \u0111i\u1EC1u ch\u1EC9nh khi b\u1ED1i c\u1EA3nh thay \u0111\u1ED5i.",
    promptEn: "Run small controlled experiments and adapt thoughtfully to change."
  },
  6: {
    score: 64,
    vi: "Tr\xE1ch nhi\u1EC7m & H\xE0i h\xF2a",
    en: "Responsibility & Harmony",
    promptVi: "Ch\u0103m ch\xFAt ch\u1EA5t l\u01B0\u1EE3ng cam k\u1EBFt, gia \u0111\xECnh v\xE0 m\xF4i tr\u01B0\u1EDDng l\xE0m vi\u1EC7c b\u1EC1n v\u1EEFng.",
    promptEn: "Nurture key commitments, family ties, and a sustainable environment."
  },
  7: {
    score: 42,
    vi: "Chi\xEAm nghi\u1EC7m & Ph\xE2n t\xEDch",
    en: "Reflection & Analysis",
    promptVi: "T\u1EA1m ch\u1EADm l\u1EA1i \u0111\u1EC3 \u0111\u1ECDc s\xE2u, ki\u1EC3m ch\u1EE9ng l\u1EA1i gi\u1EA3 \u0111\u1ECBnh v\xE0 gi\u1EEF kh\xF4ng gian y\xEAn t\u0129nh.",
    promptEn: "Slow down to study deeply, audit assumptions, and protect quiet focus."
  },
  8: {
    score: 80,
    vi: "\u0110i\u1EC1u ph\u1ED1i & Gi\xE1 tr\u1ECB th\u1EF1c",
    en: "Execution & Real Value",
    promptVi: "T\u1EADp trung v\xE0o ch\u1EC9 s\u1ED1 hi\u1EC7u qu\u1EA3 th\u1EF1c t\u1EBF, qu\u1EA3n tr\u1ECB ngu\u1ED3n l\u1EF1c v\xE0 ra quy\u1EBFt \u0111\u1ECBnh r\xF5 r\xE0ng.",
    promptEn: "Prioritize measurable outcomes, resource allocation, and crisp decisions."
  },
  9: {
    score: 48,
    vi: "Kh\xE9p l\u1EA1i & Tinh g\u1ECDn",
    en: "Completion & Simplifying",
    promptVi: "Ho\xE0n t\u1EA5t vi\u1EC7c t\u1ED3n \u0111\u1ECDng, bu\xF4ng b\u1EDBt cam k\u1EBFt k\xE9m hi\u1EC7u qu\u1EA3 tr\u01B0\u1EDBc chu k\u1EF3 m\u1EDBi.",
    promptEn: "Close open loops and prune low-value commitments before the next cycle."
  }
};
function sumDigits(n) {
  return String(Math.abs(Math.trunc(n))).split("").reduce((acc, ch) => acc + Number(ch), 0);
}
function reduceTo1to9(n) {
  let v = Math.abs(Math.trunc(n));
  if (v === 0) return 9;
  while (v > 9) v = sumDigits(v);
  return v;
}
function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(v)));
}
function isSixHarmony(a, b) {
  const pairs = [
    [0, 1],
    [2, 11],
    [3, 10],
    [4, 9],
    [5, 8],
    [6, 7]
  ];
  return pairs.some(([x, y]) => a === x && b === y || a === y && b === x);
}
function getAspectScore(diffSigns) {
  const d = Math.min(diffSigns, 12 - diffSigns);
  switch (d) {
    case 0:
      return { score: 70, vi: "Tr\xF9ng t\u1EE5 (0\xB0)", en: "Conjunction (0\xB0)" };
    case 2:
      return { score: 78, vi: "L\u1EE5c h\u1EE3p (60\xB0)", en: "Sextile (60\xB0)" };
    case 3:
      return { score: 42, vi: "Vu\xF4ng g\xF3c (90\xB0)", en: "Square (90\xB0)" };
    case 4:
      return { score: 86, vi: "Tam h\u1EE3p (120\xB0)", en: "Trine (120\xB0)" };
    case 6:
      return { score: 46, vi: "\u0110\u1ED1i \u0111\u1EC9nh (180\xB0)", en: "Opposition (180\xB0)" };
    default:
      return { score: 58, vi: "G\xF3c chuy\u1EC3n ti\u1EBFp", en: "Transitional" };
  }
}
function computeTimingRadar12Months(params) {
  const { birth, batTu, natal, startYear, startMonth = 1 } = params;
  const tz = birth.timezoneOffsetHours ?? 7;
  const solarBirth = birth.inputType === "lunar" ? convertLunarToSolar(birth.day, birth.month, birth.year, Boolean(birth.isLunarLeapMonth), tz) : { day: birth.day, month: birth.month, year: birth.year };
  const dayBranch = batTu.pillars.find((p) => p.key === "day")?.branchIdx ?? 0;
  const favorableSet = new Set(batTu.dayMaster.favorableElements);
  const cautionSet = new Set(batTu.dayMaster.cautionElements);
  const months = [];
  const modeCounts = {
    expand: 0,
    focus: 0,
    consolidate: 0,
    rest: 0
  };
  const enMonthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  for (let i = 0; i < 12; i += 1) {
    const absMonth = startMonth - 1 + i;
    const year = startYear + Math.floor(absMonth / 12);
    const month = absMonth % 12 + 1;
    const jdMid = jdFromDate(15, month, year);
    const sunLon = getSunLongitudeDeg(jdMid, tz);
    const termIdx = getSolarTermIndex(jdMid, tz);
    const solarTermVi = SOLAR_TERM_NAMES[termIdx] ?? "";
    const solarMonth = Math.floor((sunLon - 315 + 360) % 360 / 30) + 1;
    const solarYear = month <= 2 && sunLon >= 270 && sunLon < 315 ? year - 1 : year;
    const yearStemIdx = ((solarYear - 4) % 10 + 10) % 10;
    const monthSB = getMonthStemBranchFromLunar(yearStemIdx, solarMonth);
    const monthPillarCanChi = getStemBranchLabel(monthSB.stem, monthSB.branch);
    const monthStemElement = STEM_ELEMENT[monthSB.stem];
    const monthBranchElement = BRANCH_ELEMENT[monthSB.branch];
    let eScore = 58;
    const eNotesVi = [];
    const eNotesEn = [];
    if (favorableSet.has(monthStemElement)) {
      eScore += 15;
      eNotesVi.push(`Thi\xEAn can ${monthStemElement} thu\u1EADn D\u1EE5ng th\u1EA7n`);
      eNotesEn.push(`Stem ${monthStemElement} supports favorable balance`);
    } else if (cautionSet.has(monthStemElement)) {
      eScore -= 13;
      eNotesVi.push(`Thi\xEAn can ${monthStemElement} c\u1EA7n \u0111i\u1EC1u ti\u1EBFt`);
      eNotesEn.push(`Stem ${monthStemElement} invites mindful pacing`);
    }
    if (favorableSet.has(monthBranchElement)) {
      eScore += 10;
      eNotesVi.push(`\u0110\u1ECBa chi ${monthBranchElement} b\u1ED5 tr\u1EE3`);
      eNotesEn.push(`Branch ${monthBranchElement} adds support`);
    } else if (cautionSet.has(monthBranchElement)) {
      eScore -= 8;
      eNotesVi.push(`\u0110\u1ECBa chi ${monthBranchElement} n\xEAn th\u1EADn tr\u1ECDng`);
      eNotesEn.push(`Branch ${monthBranchElement} invites caution`);
    }
    if (isSixHarmony(monthSB.branch, dayBranch)) {
      eScore += 10;
      eNotesVi.push("L\u1EE5c h\u1EE3p v\u1EDBi chi ng\xE0y sinh");
      eNotesEn.push("Six-Harmony with natal day branch");
    } else if (Math.abs(monthSB.branch - dayBranch) === 6) {
      eScore -= 10;
      eNotesVi.push("L\u1EE5c xung v\u1EDBi chi ng\xE0y (\u01B0u ti\xEAn linh ho\u1EA1t)");
      eNotesEn.push("Branch opposition (favor flexibility)");
    }
    const easternScore = clamp(eScore);
    const transitSignIdx = Math.floor((sunLon % 360 + 360) % 360 / 30);
    const transitSign = ZODIAC_SIGNS[transitSignIdx] ?? ZODIAC_SIGNS[0];
    const sunDiff = (transitSignIdx - natal.sunSign.index + 12) % 12;
    const ascDiff = (transitSignIdx - natal.ascendant.sign.index + 12) % 12;
    const sunAspect = getAspectScore(sunDiff);
    const ascAspect = getAspectScore(ascDiff);
    const westernScore = clamp(sunAspect.score * 0.7 + ascAspect.score * 0.3);
    const personalYear = reduceTo1to9(
      sumDigits(solarBirth.day) + sumDigits(solarBirth.month) + sumDigits(year)
    );
    const personalMonth = reduceTo1to9(personalYear + month);
    const nTheme = PERSONAL_MONTH_THEMES[personalMonth] ?? PERSONAL_MONTH_THEMES[1];
    const numerologyScore = clamp(nTheme.score);
    const compositeScore = clamp(
      easternScore * 0.4 + westernScore * 0.35 + numerologyScore * 0.25
    );
    const mode = compositeScore >= 72 ? "expand" : compositeScore >= 58 ? "focus" : compositeScore >= 45 ? "consolidate" : "rest";
    modeCounts[mode] += 1;
    const spread = Math.max(easternScore, westernScore, numerologyScore) - Math.min(easternScore, westernScore, numerologyScore);
    const agreement = spread <= 18 ? "high" : spread <= 32 ? "moderate" : "divergent";
    months.push({
      index: i,
      year,
      month,
      labelVi: `Th${month}/${String(year).slice(-2)}`,
      labelEn: `${enMonthNames[month - 1]} ${String(year).slice(-2)}`,
      solarTermVi,
      monthPillarCanChi,
      monthStemElement,
      monthBranchElement,
      easternScore,
      easternNoteVi: eNotesVi.length > 0 ? eNotesVi.join(" \xB7 ") : "T\u01B0\u01A1ng t\xE1c ng\u0169 h\xE0nh trung h\xF2a",
      easternNoteEn: eNotesEn.length > 0 ? eNotesEn.join(" \xB7 ") : "Neutral elemental balance",
      transitSignVi: transitSign.nameVi,
      transitSignEn: transitSign.nameEn,
      transitSymbol: transitSign.symbol,
      transitAspectVi: sunAspect.vi,
      transitAspectEn: sunAspect.en,
      westernScore,
      personalYear,
      personalMonth,
      numerologyScore,
      numerologyThemeVi: nTheme.vi,
      numerologyThemeEn: nTheme.en,
      compositeScore,
      mode,
      agreement,
      promptVi: nTheme.promptVi,
      promptEn: nTheme.promptEn
    });
  }
  const peakMonth = months.reduce(
    (best, cur) => cur.compositeScore > best.compositeScore ? cur : best
  );
  const restMonth = months.reduce(
    (low, cur) => cur.compositeScore < low.compositeScore ? cur : low
  );
  return {
    epistemicClass: "SYMBOLIC",
    startYear,
    startMonth,
    months,
    peakMonth,
    restMonth,
    modeCounts
  };
}

// src/lib/forecast/metrics.ts
function clampProb(p) {
  return Math.min(1 - 1e-6, Math.max(1e-6, p));
}
function wilsonCI95(successes, total) {
  if (total <= 0) return null;
  const z6 = 1.959964;
  const p = successes / total;
  const z22 = z6 * z6;
  const denom = 1 + z22 / total;
  const center = (p + z22 / (2 * total)) / denom;
  const margin = z6 * Math.sqrt((p * (1 - p) + z22 / (4 * total)) / total) / denom;
  return [
    Number(Math.max(0, center - margin).toFixed(4)),
    Number(Math.min(1, center + margin).toFixed(4))
  ];
}
function evaluatePredictions(records) {
  const totalPredictions = records.length;
  let pendingCount = 0;
  let insufficientDataCount = 0;
  const verified = [];
  for (const r of records) {
    if (!r.outcome) {
      pendingCount += 1;
      continue;
    }
    if (r.outcome.status === "INSUFFICIENT_DATA") {
      insufficientDataCount += 1;
      continue;
    }
    if (r.outcome.status === "SUCCEEDED" || r.outcome.status === "FAILED") {
      verified.push({
        p: Math.min(1, Math.max(0, r.predictionProbability)),
        baseP: Math.min(1, Math.max(0, r.baselineProbability ?? 0.5)),
        y: r.outcome.status === "SUCCEEDED" ? 1 : 0
      });
    }
  }
  const verifiedCount = verified.length;
  const succeededCount = verified.filter((v) => v.y === 1).length;
  const failedCount = verifiedCount - succeededCount;
  const warnings = [];
  if (verifiedCount === 0) {
    warnings.push("Ch\u01B0a c\xF3 d\u1EF1 b\xE1o n\xE0o \u0111\u1EBFn h\u1EA1n v\xE0 \u0111\u01B0\u1EE3c x\xE1c minh th\u1EF1c t\u1EBF \u0111\u1EC3 t\xEDnh \u0111i\u1EC3m ch\xEDnh x\xE1c.");
  } else if (verifiedCount < 10) {
    warnings.push(
      `K\xEDch th\u01B0\u1EDBc m\u1EABu nh\u1ECF (n = ${verifiedCount}). C\xE1c ch\u1EC9 s\u1ED1 Brier Score, Log Loss v\xE0 Calibration ch\u1EC9 mang t\xEDnh tham kh\u1EA3o s\u01A1 b\u1ED9.`
    );
  }
  if (verifiedCount === 0) {
    return {
      totalPredictions,
      pendingCount,
      insufficientDataCount,
      verifiedCount: 0,
      succeededCount: 0,
      failedCount: 0,
      brierScore: null,
      baselineBrierScore: null,
      brierSkillScore: null,
      logLoss: null,
      expectedCalibrationError: null,
      precisionAt50: null,
      recallAt50: null,
      accuracyAt50: null,
      accuracyCI95: null,
      calibrationBins: buildEmptyBins(),
      warnings
    };
  }
  let brierSum = 0;
  let baselineBrierSum = 0;
  let logLossSum = 0;
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (const item of verified) {
    brierSum += (item.p - item.y) ** 2;
    baselineBrierSum += (item.baseP - item.y) ** 2;
    const pc = clampProb(item.p);
    logLossSum += -(item.y * Math.log(pc) + (1 - item.y) * Math.log(1 - pc));
    const predPos = item.p >= 0.5 ? 1 : 0;
    if (predPos === 1 && item.y === 1) tp += 1;
    else if (predPos === 1 && item.y === 0) fp += 1;
    else if (predPos === 0 && item.y === 1) fn += 1;
    else tn += 1;
  }
  const brierScore = Number((brierSum / verifiedCount).toFixed(4));
  const baselineBrierScore = Number((baselineBrierSum / verifiedCount).toFixed(4));
  const brierSkillScore = baselineBrierScore > 0 ? Number((1 - brierScore / baselineBrierScore).toFixed(4)) : null;
  const logLoss = Number((logLossSum / verifiedCount).toFixed(4));
  const precisionAt50 = tp + fp > 0 ? Number((tp / (tp + fp)).toFixed(4)) : null;
  const recallAt50 = tp + fn > 0 ? Number((tp / (tp + fn)).toFixed(4)) : null;
  const accuracyAt50 = Number(((tp + tn) / verifiedCount).toFixed(4));
  const accuracyCI95 = wilsonCI95(tp + tn, verifiedCount);
  const calibrationBins = buildEmptyBins();
  for (const item of verified) {
    const idx = Math.min(4, Math.floor(item.p * 5));
    const bin = calibrationBins[idx];
    bin.count += 1;
    bin.meanPredicted += item.p;
    bin.observedFrequency += item.y;
  }
  let ece = 0;
  for (const bin of calibrationBins) {
    if (bin.count > 0) {
      bin.meanPredicted = Number((bin.meanPredicted / bin.count).toFixed(4));
      bin.observedFrequency = Number((bin.observedFrequency / bin.count).toFixed(4));
      ece += bin.count / verifiedCount * Math.abs(bin.meanPredicted - bin.observedFrequency);
    }
  }
  return {
    totalPredictions,
    pendingCount,
    insufficientDataCount,
    verifiedCount,
    succeededCount,
    failedCount,
    brierScore,
    baselineBrierScore,
    brierSkillScore,
    logLoss,
    expectedCalibrationError: Number(ece.toFixed(4)),
    precisionAt50,
    recallAt50,
    accuracyAt50,
    accuracyCI95,
    calibrationBins,
    warnings
  };
}
function buildEmptyBins() {
  return [
    { binLabel: "0\u201320%", rangeStart: 0, rangeEnd: 0.2, count: 0, meanPredicted: 0, observedFrequency: 0 },
    { binLabel: "20\u201340%", rangeStart: 0.2, rangeEnd: 0.4, count: 0, meanPredicted: 0, observedFrequency: 0 },
    { binLabel: "40\u201360%", rangeStart: 0.4, rangeEnd: 0.6, count: 0, meanPredicted: 0, observedFrequency: 0 },
    { binLabel: "60\u201380%", rangeStart: 0.6, rangeEnd: 0.8, count: 0, meanPredicted: 0, observedFrequency: 0 },
    { binLabel: "80\u2013100%", rangeStart: 0.8, rangeEnd: 1, count: 0, meanPredicted: 0, observedFrequency: 0 }
  ];
}
var CATEGORY_LABELS_VI = {
  career: "S\u1EF1 nghi\u1EC7p",
  finance: "T\xE0i ch\xEDnh c\xE1 nh\xE2n",
  learning: "H\u1ECDc t\u1EADp & K\u1EF9 n\u0103ng",
  habit: "Th\xF3i quen & K\u1EF7 lu\u1EADt",
  relationship: "M\u1ED1i quan h\u1EC7",
  project: "D\u1EF1 \xE1n m\u1EE5c ti\xEAu",
  other: "Kh\xE1c"
};

// src/lib/forecast/calibration.ts
var CATEGORY_LABELS_EN = {
  career: "Career",
  finance: "Personal Finance",
  learning: "Learning & Skills",
  habit: "Habits & Discipline",
  relationship: "Relationships",
  project: "Project Goals",
  other: "Other"
};
function classifyBias(verifiedCount, bias) {
  if (verifiedCount < 2 || bias === null) return "insufficient_data";
  if (bias > 0.08) return "overconfident";
  if (bias < -0.08) return "underconfident";
  return "calibrated";
}
function getTier(verifiedCount) {
  if (verifiedCount >= 20) {
    return {
      tier: "master",
      vi: "Nh\xE0 d\u1EF1 b\xE1o k\u1EF7 lu\u1EADt",
      en: "Disciplined Forecaster",
      next: null
    };
  }
  if (verifiedCount >= 5) {
    return {
      tier: "calibrator",
      vi: "Ng\u01B0\u1EDDi hi\u1EC7u chu\u1EA9n",
      en: "Active Calibrator",
      next: 20
    };
  }
  if (verifiedCount >= 1) {
    return {
      tier: "observer",
      vi: "Ng\u01B0\u1EDDi quan s\xE1t",
      en: "Observer",
      next: 5
    };
  }
  return {
    tier: "init",
    vi: "Kh\u1EDFi t\u1EA1o",
    en: "Initializing",
    next: 1
  };
}
function computeCalibrationPassport(records) {
  const summary = evaluatePredictions(records);
  const validSha256Count = records.filter((r) => /^[a-f0-9]{64}$/i.test(r.integrityHash || "")).length;
  const tierInfo = getTier(summary.verifiedCount);
  const verifiedItems = records.filter((r) => r.outcome && (r.outcome.status === "SUCCEEDED" || r.outcome.status === "FAILED")).map((r) => ({
    p: Math.min(1, Math.max(0, r.predictionProbability)),
    y: r.outcome.status === "SUCCEEDED" ? 1 : 0
  }));
  let meanPredictedVerified = null;
  let observedBaseRate = null;
  let bias = null;
  let sharpness = null;
  let resolution = null;
  if (verifiedItems.length > 0) {
    const n = verifiedItems.length;
    const sumP = verifiedItems.reduce((a, x) => a + x.p, 0);
    const sumY = verifiedItems.reduce((a, x) => a + x.y, 0);
    meanPredictedVerified = Number((sumP / n).toFixed(4));
    observedBaseRate = Number((sumY / n).toFixed(4));
    bias = Number((meanPredictedVerified - observedBaseRate).toFixed(4));
    const sharpSum = verifiedItems.reduce(
      (a, x) => a + (x.p - observedBaseRate) ** 2,
      0
    );
    sharpness = Number((sharpSum / n).toFixed(4));
    let resSum = 0;
    for (const bin of summary.calibrationBins) {
      if (bin.count > 0) {
        resSum += bin.count / n * (bin.observedFrequency - observedBaseRate) ** 2;
      }
    }
    resolution = Number(resSum.toFixed(4));
  }
  const byCat = /* @__PURE__ */ new Map();
  for (const r of records) {
    const list = byCat.get(r.predictionCategory) ?? [];
    list.push(r);
    byCat.set(r.predictionCategory, list);
  }
  const domains = [];
  for (const [category, list] of byCat.entries()) {
    const evalCat = evaluatePredictions(list);
    const vItems = list.filter(
      (r) => r.outcome && (r.outcome.status === "SUCCEEDED" || r.outcome.status === "FAILED")
    );
    const catMeanP = vItems.length > 0 ? Number(
      (vItems.reduce((a, r) => a + r.predictionProbability, 0) / vItems.length).toFixed(4)
    ) : null;
    const catObs = evalCat.verifiedCount > 0 ? Number((evalCat.succeededCount / evalCat.verifiedCount).toFixed(4)) : null;
    const catBias = catMeanP !== null && catObs !== null ? Number((catMeanP - catObs).toFixed(4)) : null;
    domains.push({
      category,
      labelVi: CATEGORY_LABELS_VI[category] ?? category,
      labelEn: CATEGORY_LABELS_EN[category] ?? category,
      total: list.length,
      verified: evalCat.verifiedCount,
      pending: evalCat.pendingCount,
      brierScore: evalCat.brierScore,
      baselineBrierScore: evalCat.baselineBrierScore,
      brierSkillScore: evalCat.brierSkillScore,
      meanPredicted: catMeanP,
      observedRate: catObs,
      bias: catBias,
      status: classifyBias(evalCat.verifiedCount, catBias)
    });
  }
  domains.sort((a, b) => b.verified - a.verified || b.total - a.total);
  const eligibleDomains = domains.filter((d) => d.verified >= 2 && d.bias !== null);
  const mostOverconfidentDomain = eligibleDomains.filter((d) => (d.bias ?? 0) > 0.08).sort((a, b) => (b.bias ?? 0) - (a.bias ?? 0))[0] ?? null;
  const bestCalibratedDomain = eligibleDomains.filter((d) => d.brierScore !== null).sort((a, b) => (a.brierScore ?? 1) - (b.brierScore ?? 1))[0] ?? null;
  return {
    summary,
    meanPredictedVerified,
    observedBaseRate,
    bias,
    biasStatus: classifyBias(summary.verifiedCount, bias),
    sharpness,
    resolution,
    passportTier: tierInfo.tier,
    tierLabelVi: tierInfo.vi,
    tierLabelEn: tierInfo.en,
    nextTierTarget: tierInfo.next,
    validSha256Count,
    domains,
    mostOverconfidentDomain,
    bestCalibratedDomain
  };
}

// src/lib/calculations/numerology.ts
var LETTER_MAP = {
  A: 1,
  J: 1,
  S: 1,
  B: 2,
  K: 2,
  T: 2,
  C: 3,
  L: 3,
  U: 3,
  D: 4,
  M: 4,
  V: 4,
  E: 5,
  N: 5,
  W: 5,
  F: 6,
  O: 6,
  X: 6,
  G: 7,
  P: 7,
  Y: 7,
  H: 8,
  Q: 8,
  Z: 8,
  I: 9,
  R: 9
};
var VOWELS = /* @__PURE__ */ new Set(["A", "E", "I", "O", "U"]);
function stripVietnamese(input) {
  return input.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toUpperCase().replace(/[^A-Z]/g, "");
}
function reduceNumerology(n, preserveMaster = true) {
  let val = Math.abs(Math.floor(n));
  while (val > 9) {
    if (preserveMaster && (val === 11 || val === 22 || val === 33)) return val;
    val = String(val).split("").reduce((acc, ch) => acc + Number(ch), 0);
  }
  return val;
}
function sumDigits2(n) {
  return String(Math.abs(Math.floor(n))).split("").reduce((acc, ch) => acc + Number(ch), 0);
}
var NUMBER_MEANINGS = {
  1: { title: "Kh\u1EDFi x\u01B0\u1EDBng & T\u1EF1 ch\u1EE7", summary: "Thi\xEAn v\u1EC1 ch\u1EE7 \u0111\u1ED9ng d\u1EABn d\u1EAFt, \u0111\u1ED9c l\u1EADp v\xE0 kh\u1EDFi t\u1EA1o h\u01B0\u1EDBng \u0111i m\u1EDBi." },
  2: { title: "H\u1EE3p t\xE1c & L\u1EAFng nghe", summary: "Nh\u1EA1y b\xE9n trong \u0111\u1ED1i tho\u1EA1i, h\xF2a gi\u1EA3i v\xE0 x\xE2y d\u1EF1ng s\u1EF1 \u0111\u1ED3ng thu\u1EADn." },
  3: { title: "Bi\u1EC3u \u0111\u1EA1t & S\xE1ng t\u1EA1o", summary: "N\u0103ng l\u01B0\u1EE3ng ng\xF4n ng\u1EEF, th\u1EA9m m\u1EF9 v\xE0 k\u1EBFt n\u1ED1i c\u1EA3m h\u1EE9ng t\xEDch c\u1EF1c." },
  4: { title: "C\u1EA5u tr\xFAc & K\u1EF7 lu\u1EADt", summary: "N\u1EC1n t\u1EA3ng v\u1EEFng ch\u1EAFc, t\u01B0 duy h\u1EC7 th\u1ED1ng v\xE0 t\xF4n tr\u1ECDng quy tr\xECnh." },
  5: { title: "Tr\u1EA3i nghi\u1EC7m & Linh ho\u1EA1t", summary: "Kh\u1EA3 n\u0103ng th\xEDch \u1EE9ng cao, c\u1EDFi m\u1EDF v\u1EDBi thay \u0111\u1ED5i v\xE0 \u0111a d\u1EA1ng b\u1ED1i c\u1EA3nh." },
  6: { title: "Tr\xE1ch nhi\u1EC7m & Ch\u0103m s\xF3c", summary: "H\u01B0\u1EDBng v\u1EC1 gia \u0111\xECnh, c\u1ED9ng \u0111\u1ED3ng v\xE0 gi\u1EEF g\xECn s\u1EF1 h\xE0i h\xF2a." },
  7: { title: "Chi\xEAm nghi\u1EC7m & Ph\xE2n t\xEDch", summary: "\u0110\xE0o s\xE2u b\u1EA3n ch\u1EA5t v\u1EA5n \u0111\u1EC1, t\u1EF1 h\u1ECDc v\xE0 t\xECm ki\u1EBFm chi\u1EC1u s\xE2u tri th\u1EE9c." },
  8: { title: "Qu\u1EA3n tr\u1ECB & Th\u1EF1c thi", summary: "T\u01B0 duy t\u1ED5 ch\u1EE9c, hi\u1EC7u qu\u1EA3 ngu\u1ED3n l\u1EF1c v\xE0 cam k\u1EBFt m\u1EE5c ti\xEAu l\u1EDBn." },
  9: { title: "Nh\xE2n v\u0103n & L\xFD t\u01B0\u1EDFng", summary: "G\xF3c nh\xECn r\u1ED9ng l\u1EDBn, mong mu\u1ED1n \u0111\xF3ng g\xF3p gi\xE1 tr\u1ECB chung cho x\xE3 h\u1ED9i." },
  11: { title: "Tr\u1EF1c gi\xE1c & C\u1EA3m h\u1EE9ng (Master)", summary: "\u0110\u1ED9 nh\u1EA1y c\u1EA3m cao tr\u01B0\u1EDBc b\u1ED1i c\u1EA3nh, c\u1EA7n c\xE2n b\u1EB1ng v\u1EDBi t\xEDnh th\u1EF1c t\u1EBF." },
  22: { title: "Ki\u1EBFn t\u1EA1o H\u1EC7 th\u1ED1ng (Master)", summary: "T\u01B0 duy x\xE2y d\u1EF1ng d\xE0i h\u1EA1n k\u1EBFt h\u1EE3p gi\u1EEFa t\u1EA7m nh\xECn v\xE0 th\u1EF1c thi k\u1EF7 lu\u1EADt." },
  33: { title: "Ph\u1EE5ng s\u1EF1 & Gi\xE1o d\u1EE5c (Master)", summary: "H\u01B0\u1EDBng t\u1EDBi n\xE2ng \u0111\u1EE1 ng\u01B0\u1EDDi kh\xE1c b\u1EB1ng s\u1EF1 th\u1EA5u c\u1EA3m v\xE0 tr\xE1ch nhi\u1EC7m." }
};
function detectKarmicDebt(rawSum, label) {
  const debts = {
    13: "13/4 (K\u1EF7 lu\u1EADt & b\u1EC1n b\u1EC9 qua t\u1EEBng b\u01B0\u1EDBc nh\u1ECF)",
    14: "14/5 (C\xE2n b\u1EB1ng t\u1EF1 do v\xE0 cam k\u1EBFt)",
    16: "16/7 (T\u1EF1 soi chi\u1EBFu v\xE0 khi\xEAm cung h\u1ECDc h\u1ECFi)",
    19: "19/1 (T\u1EF1 ch\u1EE7 g\u1EAFn li\u1EC1n v\u1EDBi tinh th\u1EA7n h\u1EE3p t\xE1c)"
  };
  return debts[rawSum] ? `${label}: ${debts[rawSum]}` : null;
}
function calculateNumerology(profile, referenceYear = (/* @__PURE__ */ new Date()).getFullYear(), referenceDate = /* @__PURE__ */ new Date()) {
  const tz = profile.timezoneOffsetHours ?? 7;
  const solar = profile.inputType === "lunar" ? convertLunarToSolar(profile.day, profile.month, profile.year, Boolean(profile.isLunarLeapMonth), tz) : { day: profile.day, month: profile.month, year: profile.year };
  const dRed = reduceNumerology(solar.day, true);
  const mRed = reduceNumerology(solar.month, true);
  const yRed = reduceNumerology(sumDigits2(solar.year), true);
  const lifePathRaw = dRed + mRed + yRed;
  const lifePath = reduceNumerology(lifePathRaw, true);
  const lifePathSingle = reduceNumerology(lifePath, false);
  const birthdayNumber = reduceNumerology(solar.day, true);
  const letters = stripVietnamese(profile.fullName || "");
  let totalExpr = 0;
  let totalVowel = 0;
  let totalConsonant = 0;
  for (const ch of letters) {
    const val = LETTER_MAP[ch] ?? 0;
    totalExpr += val;
    if (VOWELS.has(ch)) totalVowel += val;
    else totalConsonant += val;
  }
  const expressionNumber = letters ? reduceNumerology(totalExpr, true) : 0;
  const soulUrgeNumber = letters ? reduceNumerology(totalVowel, true) : 0;
  const personalityNumber = letters ? reduceNumerology(totalConsonant, true) : 0;
  const maturityNumber = expressionNumber ? reduceNumerology(lifePath + expressionNumber, true) : lifePath;
  const words = (profile.fullName || "").trim().split(/\s+/).map(stripVietnamese).filter(Boolean);
  const balanceRaw = words.reduce((acc, w) => acc + (LETTER_MAP[w[0]] ?? 0), 0);
  const balanceNumber = words.length ? reduceNumerology(balanceRaw, false) : 0;
  const personalYear = reduceNumerology(sumDigits2(solar.day) + sumDigits2(solar.month) + sumDigits2(referenceYear), false);
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();
  const personalMonth = reduceNumerology(personalYear + refMonth, false);
  const personalDay = reduceNumerology(personalMonth + refDay, false);
  const karmicDebts = [
    detectKarmicDebt(solar.day, "Ng\xE0y sinh"),
    detectKarmicDebt(lifePathRaw, "S\u1ED1 ch\u1EE7 \u0111\u1EA1o"),
    detectKarmicDebt(totalExpr, "Bi\u1EC3u \u0111\u1EA1t"),
    detectKarmicDebt(totalVowel, "Linh h\u1ED3n")
  ].filter((x) => x !== null);
  const dS = reduceNumerology(solar.day, false);
  const mS = reduceNumerology(solar.month, false);
  const yS = reduceNumerology(solar.year, false);
  const p1End = 36 - lifePathSingle;
  const p2End = p1End + 9;
  const p3End = p2End + 9;
  const p1 = reduceNumerology(mS + dS, true);
  const p2 = reduceNumerology(dS + yS, true);
  const p3 = reduceNumerology(p1 + p2, true);
  const p4 = reduceNumerology(mS + yS, true);
  const c1 = Math.abs(mS - dS);
  const c2 = Math.abs(dS - yS);
  const c3 = Math.abs(c1 - c2);
  const c4 = Math.abs(mS - yS);
  const pinnacles = [
    { index: 1, number: p1, challenge: c1, ageRange: `0\u2013${p1End} tu\u1ED5i` },
    { index: 2, number: p2, challenge: c2, ageRange: `${p1End + 1}\u2013${p2End} tu\u1ED5i` },
    { index: 3, number: p3, challenge: c3, ageRange: `${p2End + 1}\u2013${p3End} tu\u1ED5i` },
    { index: 4, number: p4, challenge: c4, ageRange: `T\u1EEB ${p3End + 1} tu\u1ED5i` }
  ];
  const dateDigits = `${solar.day}${solar.month}${solar.year}`.split("").map(Number).filter((x) => x > 0);
  const birthChartCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 };
  dateDigits.forEach((digit) => {
    birthChartCounts[digit] += 1;
  });
  const missingDigits = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => birthChartCounts[n] === 0);
  const arrowDefs = [
    { name: "Tr\u1EE5c K\u1EBF ho\u1EA1ch (1-2-3)", digits: [1, 2, 3] },
    { name: "Tr\u1EE5c \xDD ch\xED (4-5-6)", digits: [4, 5, 6] },
    { name: "Tr\u1EE5c H\xE0nh \u0111\u1ED9ng (7-8-9)", digits: [7, 8, 9] },
    { name: "Tr\u1EE5c Th\u1EC3 ch\u1EA5t (1-4-7)", digits: [1, 4, 7] },
    { name: "Tr\u1EE5c C\u1EA3m x\xFAc (2-5-8)", digits: [2, 5, 8] },
    { name: "Tr\u1EE5c Tr\xED tu\u1EC7 (3-6-9)", digits: [3, 6, 9] },
    { name: "Tr\u1EE5c Quy\u1EBFt t\xE2m (1-5-9)", digits: [1, 5, 9] },
    { name: "Tr\u1EE5c Nh\u1EA1y b\xE9n (3-5-7)", digits: [3, 5, 7] }
  ];
  const presentArrows = arrowDefs.filter((a) => a.digits.every((x) => birthChartCounts[x] > 0)).map((a) => a.name);
  return {
    epistemicClass: "SYMBOLIC",
    school: "Pythagorean Numerology (Chu\u1EA9n ch\u1EEF c\xE1i Latinh kh\xF4ng d\u1EA5u)",
    lifePath,
    birthdayNumber,
    expressionNumber,
    soulUrgeNumber,
    personalityNumber,
    maturityNumber,
    balanceNumber,
    personalYear,
    personalMonth,
    personalDay,
    karmicDebts,
    pinnacles,
    birthChartCounts,
    presentArrows,
    missingDigits,
    meanings: {
      lifePath: NUMBER_MEANINGS[lifePath] ?? NUMBER_MEANINGS[lifePathSingle],
      expression: NUMBER_MEANINGS[expressionNumber] ?? NUMBER_MEANINGS[reduceNumerology(expressionNumber, false)],
      soulUrge: NUMBER_MEANINGS[soulUrgeNumber] ?? NUMBER_MEANINGS[reduceNumerology(soulUrgeNumber, false)],
      personality: NUMBER_MEANINGS[personalityNumber] ?? NUMBER_MEANINGS[reduceNumerology(personalityNumber, false)],
      maturity: NUMBER_MEANINGS[maturityNumber] ?? NUMBER_MEANINGS[reduceNumerology(maturityNumber, false)],
      personalYear: NUMBER_MEANINGS[personalYear] ?? NUMBER_MEANINGS[1]
    },
    formulaNotes: [
      `S\u1ED1 ch\u1EE7 \u0111\u1EA1o = R\xFAt g\u1ECDn(${solar.day}) + R\xFAt g\u1ECDn(${solar.month}) + R\xFAt g\u1ECDn(${solar.year}) = ${lifePath}.`,
      `Tr\u01B0\u1EDFng th\xE0nh = R\xFAt g\u1ECDn(${lifePath} + ${expressionNumber}) = ${maturityNumber} \xB7 C\xE2n b\u1EB1ng (ch\u1EEF c\xE1i \u0111\u1EA7u) = ${balanceNumber || "\u2014"}.`,
      `Chu k\u1EF3 hi\u1EC7n t\u1EA1i: N\u0103m c\xE1 nh\xE2n ${personalYear} \xB7 Th\xE1ng c\xE1 nh\xE2n ${personalMonth} \xB7 Ng\xE0y c\xE1 nh\xE2n ${personalDay}.`
    ]
  };
}

// src/lib/calculations/dailyPulse.ts
var DAILY_MODE_META = {
  launch: {
    vi: "Kh\u1EDFi t\u1EA1o & B\u1EE9t ph\xE1",
    en: "Launch & Initiate",
    shortVi: "Kh\u1EDFi t\u1EA1o",
    shortEn: "Launch",
    accentColor: "#E5C76B",
    textClass: "text-[#F8E8B0]",
    borderClass: "border-[#D4AF37]/45"
  },
  focus: {
    vi: "\u0110\xE0o s\xE2u & Th\u1EF1c thi",
    en: "Deep Focus",
    shortVi: "\u0110\xE0o s\xE2u",
    shortEn: "Focus",
    accentColor: "#7DD3FC",
    textClass: "text-sky-200",
    borderClass: "border-sky-400/40"
  },
  connect: {
    vi: "K\u1EBFt n\u1ED1i & \u0110\u1ED3ng \u0111i\u1EC7u",
    en: "Connect & Align",
    shortVi: "K\u1EBFt n\u1ED1i",
    shortEn: "Connect",
    accentColor: "#C4B5FD",
    textClass: "text-violet-200",
    borderClass: "border-violet-400/40"
  },
  restore: {
    vi: "T\xEDch l\u0169y & T\xE1i t\u1EA1o",
    en: "Restore & Reflect",
    shortVi: "T\xEDch l\u0169y",
    shortEn: "Restore",
    accentColor: "#94A3B8",
    textClass: "text-slate-200",
    borderClass: "border-slate-400/35"
  }
};
var WEEKDAYS_VI = ["Ch\u1EE7 nh\u1EADt", "Th\u1EE9 hai", "Th\u1EE9 ba", "Th\u1EE9 t\u01B0", "Th\u1EE9 n\u0103m", "Th\u1EE9 s\xE1u", "Th\u1EE9 b\u1EA3y"];
var WEEKDAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
var ELEMENT_ORDER2 = ["M\u1ED9c", "H\u1ECFa", "Th\u1ED5", "Kim", "Th\u1EE7y"];
var ELEMENT_EN = {
  M\u1ED9c: "Wood",
  H\u1ECFa: "Fire",
  Th\u1ED5: "Earth",
  Kim: "Metal",
  Th\u1EE7y: "Water"
};
var BRANCH_TIME_RANGES = [
  "23:00\u201301:00",
  "01:00\u201303:00",
  "03:00\u201305:00",
  "05:00\u201307:00",
  "07:00\u201309:00",
  "09:00\u201311:00",
  "11:00\u201313:00",
  "13:00\u201315:00",
  "15:00\u201317:00",
  "17:00\u201319:00",
  "19:00\u201321:00",
  "21:00\u201323:00"
];
var DAYTIME_AUSPICIOUS_PAIRS = [
  [3, 6],
  // Tý / Ngọ -> Mão (05–07, Ngọc Đường), Ngọ (11–13, Tư Mệnh)
  [2, 5],
  // Sửu / Mùi -> Dần (03–05, Kim Quỹ), Tỵ (09–11, Ngọc Đường)
  [4, 7],
  // Dần / Thân -> Thìn (07–09, Kim Quỹ), Mùi (13–15, Ngọc Đường)
  [3, 6],
  // Mão / Dậu -> Mão (05–07, Minh Đường), Ngọ (11–13, Kim Quỹ)
  [5, 8],
  // Thìn / Tuất -> Tỵ (09–11, Minh Đường), Thân (15–17, Kim Quỹ)
  [4, 7]
  // Tỵ / Hợi -> Thìn (07–09, Tư Mệnh), Mùi (13–15, Minh Đường)
];
var MODE_COPY = {
  launch: {
    headlineVi: "Nh\u1ECBp thu\u1EADn \u0111\u1EC3 m\u1EDF \u0111\u1EA7u d\u1EF1 \xE1n, ch\u1ED1t quy\u1EBFt \u0111\u1ECBnh v\xE0 b\u01B0\u1EDBc ra kh\u1ECFi v\xF9ng an to\xE0n.",
    headlineEn: "A clean window to initiate, pitch bold ideas, and take decisive first steps.",
    microVi: "Ch\u1ECDn 1 vi\u1EC7c b\u1EA1n \u0111\xE3 tr\xEC ho\xE3n v\xE0 ho\xE0n th\xE0nh b\u01B0\u1EDBc kh\u1EDFi \u0111\u1ED9ng \u0111\u1EA7u ti\xEAn trong 25 ph\xFAt tr\u01B0\u1EDBc tr\u01B0a.",
    microEn: "Pick one postponed initiative and execute the first 25-minute sprint before noon.",
    qVi: "Quy\u1EBFt \u0111\u1ECBnh n\xE0o h\xF4m nay s\u1EBD gi\xFAp 90 ng\xE0y t\u1EDBi c\u1EE7a b\u1EA1n nh\u1EB9 nh\xE0ng h\u01A1n?",
    qEn: "Which single decision today makes your next 90 days meaningfully lighter?",
    doVi: [
      "Kh\u1EDFi \u0111\u1ED9ng \u0111\u1EA7u vi\u1EC7c quan tr\u1ECDng nh\u1EA5t trong khung gi\u1EDD v\xE0ng \u0111\u1EA7u ng\xE0y",
      "Tr\xECnh b\xE0y \u0111\u1EC1 xu\u1EA5t, th\u01B0\u01A1ng l\u01B0\u1EE3ng ho\u1EB7c ch\u1ED1t m\u1ED1c h\xE0nh \u0111\u1ED9ng r\xF5 r\xE0ng",
      "Kh\xF3a 1 d\u1EF1 b\xE1o c\xF3 ti\xEAu ch\xED x\xE1c minh c\u1EE5 th\u1EC3 v\xE0o S\u1ED5 c\xE1i"
    ],
    doEn: [
      "Kick off your highest-leverage initiative in your first golden window",
      "Pitch proposals, align stakeholders, and commit clear next milestones",
      "Lock one verifiable forecast into the Ledger"
    ],
    avoidVi: [
      "Tr\u1EA3i d\xE0n qu\xE1 3 m\u1EE5c ti\xEAu c\xF9ng l\xFAc khi\u1EBFn m\u1EA5t \u0111\u1ED9ng l\u01B0\u1EE3ng",
      "Quy\u1EBFt \u0111\u1ECBnh v\u1ED9i khi ch\u01B0a \u0111\u1ED1i chi\u1EBFu s\u1ED1 li\u1EC7u ho\u1EB7c k\u1ECBch b\u1EA3n r\u1EE7i ro"
    ],
    avoidEn: [
      "Spreading momentum across more than 3 competing priorities",
      "Making irreversible leaps without checking downside scenarios"
    ]
  },
  focus: {
    headlineVi: "N\u0103ng l\u01B0\u1EE3ng \u1ED5n \u0111\u1ECBnh cho ph\xE2n t\xEDch s\xE2u, c\u1EA5u tr\xFAc h\u1EC7 th\u1ED1ng v\xE0 x\u1EED l\xFD vi\u1EC7c kh\xF3.",
    headlineEn: "Steady rhythm ideal for deep work, structured analysis, and closing hard loops.",
    microVi: "T\u1EAFt th\xF4ng b\xE1o trong 90 ph\xFAt bu\u1ED5i s\xE1ng \u0111\u1EC3 ho\xE0n t\u1EA5t tr\u1ECDn v\u1EB9n m\u1ED9t \u0111\u1EA7u vi\u1EC7c quan tr\u1ECDng nh\u1EA5t.",
    microEn: "Silence notifications for one 90-minute morning block and ship your highest-leverage task.",
    qVi: "\u0110i\u1EC1u g\xEC \u0111ang ti\xEAu t\u1ED1n s\u1EF1 ch\xFA \xFD c\u1EE7a b\u1EA1n m\xE0 kh\xF4ng t\u1EA1o ra gi\xE1 tr\u1ECB t\u01B0\u01A1ng x\u1EE9ng?",
    qEn: "What is consuming your attention without returning proportional value?",
    doVi: [
      "B\u1EA3o v\u1EC7 1 kh\u1ED1i 90 ph\xFAt t\u1EADp trung s\xE2u kh\xF4ng b\u1ECB gi\xE1n \u0111o\u1EA1n",
      "Ho\xE0n t\u1EA5t t\xE0i li\u1EC7u, m\xF4 h\xECnh, m\xE3 ngu\u1ED3n ho\u1EB7c vi\u1EC7c t\u1ED3n \u0111\u1ECDng l\xE2u ng\xE0y",
      "R\xE0 so\xE1t chi ph\xED, gi\u1EA3 \u0111\u1ECBnh v\xE0 ki\u1EC3m ch\u1EE9ng d\u1EF1 b\xE1o \u0111\u1EBFn h\u1EA1n"
    ],
    doEn: [
      "Protect one uninterrupted 90-minute deep-work block",
      "Close complex deliverables, models, or lingering backlog items",
      "Audit assumptions, budgets, and due Ledger forecasts"
    ],
    avoidVi: [
      "H\u1ECDp k\xE9o d\xE0i thi\u1EBFu ch\u01B0\u01A1ng tr\xECnh ngh\u1ECB s\u1EF1 r\xF5 r\xE0ng",
      "Thay \u0111\u1ED5i h\u01B0\u1EDBng chi\u1EBFn l\u01B0\u1EE3c gi\u1EEFa ch\u1EEBng v\xEC nhi\u1EC5u th\xF4ng tin ng\u1EAFn h\u1EA1n"
    ],
    avoidEn: [
      "Unstructured meetings without a clear decision agenda",
      "Pivoting strategy impulsively on short-term noise"
    ]
  },
  connect: {
    headlineVi: "Th\u1EDDi \u0111i\u1EC3m h\xE0i h\xF2a cho \u0111\u1ED1i tho\u1EA1i ch\xE2n th\xE0nh, l\u1EAFng nghe \u0111\u1ED1i t\xE1c v\xE0 c\u1EE7ng c\u1ED1 ni\u1EC1m tin.",
    headlineEn: "Harmonious pace for meaningful dialogue, co-creation, and strengthening trust.",
    microVi: "Ch\u1EE7 \u0111\u1ED9ng nh\u1EAFn m\u1ED9t l\u1EDDi c\u1EA3m \u01A1n ho\u1EB7c \u0111\u1EC1 xu\u1EA5t 15 ph\xFAt tr\xF2 chuy\u1EC7n v\u1EDBi m\u1ED9t ng\u01B0\u1EDDi quan tr\u1ECDng.",
    microEn: "Send one thoughtful note or schedule a 15-minute check-in with someone who matters.",
    qVi: "Trong m\u1ED1i quan h\u1EC7 g\u1EA7n nh\u1EA5t, b\u1EA1n c\xF3 th\u1EC3 l\u1EAFng nghe s\xE2u h\u01A1n \u1EDF \u0111i\u1EC3m n\xE0o h\xF4m nay?",
    qEn: "In your closest collaboration, where could deeper listening unlock progress today?",
    doVi: [
      "G\u1EB7p g\u1EE1 \u0111\u1ED1i t\xE1c, c\u1ED1 v\u1EA5n ho\u1EB7c trao \u0111\u1ED5i ph\u1EA3n h\u1ED3i mang t\xEDnh x\xE2y d\u1EF1ng",
      "M\u1EDF Synastry ki\u1EC3m tra nh\u1ECBp ph\u1ED1i h\u1EE3p tr\u01B0\u1EDBc cu\u1ED9c h\u1ECDp quan tr\u1ECDng",
      "K\u1EBFt n\u1ED1i l\u1EA1i v\u1EDBi ng\u01B0\u1EDDi c\xF9ng t\u1EA7m nh\xECn v\xE0 chia s\u1EBB gi\xE1 tr\u1ECB th\u1EF1c ch\u1EA5t"
    ],
    doEn: [
      "Hold partner check-ins, mentoring calls, or constructive feedback talks",
      "Run Synastry check before major collaboration conversations",
      "Reconnect with high-trust peers and offer tangible value"
    ],
    avoidVi: [
      "Tranh lu\u1EADn h\u01A1n thua ho\u1EB7c ph\u1EA3n \u1EE9ng ph\xF2ng th\u1EE7 khi b\u1EA5t \u0111\u1ED3ng g\xF3c nh\xECn",
      "H\u1EE9a h\u1EB9n v\u01B0\u1EE3t qu\xE1 n\u0103ng l\u1EF1c th\u1EF1c thi c\u1EE7a tu\u1EA7n n\xE0y"
    ],
    avoidEn: [
      "Ego-driven debates or defensive reactions during friction",
      "Over-committing beyond this week\u2019s real execution capacity"
    ]
  },
  restore: {
    headlineVi: "N\xEAn ch\u1EADm l\u1EA1i c\xF3 ch\u1EE7 \u0111\xEDch: r\xE0 so\xE1t k\u1EBF ho\u1EA1ch, h\u1ED3i ph\u1EE5c th\u1EC3 l\u1EF1c v\xE0 d\u1ECDn g\u1ECDn t\xE2m tr\xED.",
    headlineEn: "Slow down intentionally: review assumptions, restore stamina, and clear mental clutter.",
    microVi: "Ghi l\u1EA1i 3 b\xE0i h\u1ECDc ng\u1EAFn trong tu\u1EA7n v\xE0 \u0111i ng\u1EE7 s\u1EDBm h\u01A1n th\u01B0\u1EDDng l\u1EC7 \xEDt nh\u1EA5t 30 ph\xFAt.",
    microEn: "Journal three quick lessons from the week and wind down 30 minutes earlier tonight.",
    qVi: "Th\xF3i quen nh\u1ECF n\xE0o c\u1EA7n d\u1EEBng l\u1EA1i \u0111\u1EC3 gi\u1EEF n\u0103ng l\u01B0\u1EE3ng b\u1EC1n b\u1EC9 cho tu\u1EA7n sau?",
    qEn: "Which small habit should you pause so next week starts with full clarity?",
    doVi: [
      "T\u1ED5ng k\u1EBFt 3 b\xE0i h\u1ECDc \u0111\xE1ng gi\u1EEF v\xE0 1 vi\u1EC7c n\xEAn d\u1EEBng l\u1EA1i",
      "V\u1EADn \u0111\u1ED9ng nh\u1EB9, \u0111\u1ECDc s\xE2u v\xE0 ng\u1EE7 s\u1EDBm h\u01A1n t\u1ED1i thi\u1EC3u 30 ph\xFAt",
      "D\u1ECDn g\u1ECDn l\u1ECBch tu\u1EA7n t\u1EDBi quanh 2 khung gi\u1EDD v\xE0ng \u01B0u ti\xEAn"
    ],
    doEn: [
      "Distill 3 lessons worth keeping and 1 friction point to stop",
      "Prioritize light movement, quiet reading, and earlier rest",
      "Declutter next week\u2019s calendar around top golden windows"
    ],
    avoidVi: [
      "\u0110\u01B0a ra cam k\u1EBFt t\xE0i ch\xEDnh ho\u1EB7c c\u1EA3m x\xFAc l\u1EDBn khi n\u0103ng l\u01B0\u1EE3ng th\u1EA5p",
      "C\u1ED1 \xE9p l\xE0m vi\u1EC7c khuya l\xE0m gi\u1EA3m \u0111\u1ED9 t\u1EC9nh t\xE1o ng\xE0y mai"
    ],
    avoidEn: [
      "Major emotional or financial commitments while fatigued",
      "Late-night overwork that degrades tomorrow\u2019s clarity"
    ]
  }
};
var NUMEROLOGY_DAY_BOOST = {
  1: { score: 82, modeHint: "launch" },
  2: { score: 62, modeHint: "connect" },
  3: { score: 78, modeHint: "connect" },
  4: { score: 66, modeHint: "focus" },
  5: { score: 74, modeHint: "launch" },
  6: { score: 68, modeHint: "connect" },
  7: { score: 48, modeHint: "restore" },
  8: { score: 80, modeHint: "focus" },
  9: { score: 54, modeHint: "restore" }
};
function formatDateIso(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function getElementScore(userEl, dayEl) {
  const ui = ELEMENT_ORDER2.indexOf(userEl);
  const di = ELEMENT_ORDER2.indexOf(dayEl);
  const diff = (di - ui + 5) % 5;
  if (diff === 4) return { score: 84, labelVi: "T\u01B0\u01A1ng sinh n\xE2ng \u0111\u1EE1", labelEn: "Nurturing support" };
  if (diff === 0) return { score: 74, labelVi: "\u0110\u1ED3ng kh\xED t\u0103ng n\u1ED9i l\u1EF1c", labelEn: "Resonant energy" };
  if (diff === 1) return { score: 66, labelVi: "Thu\u1EADn xu\u1EA5t s\xE1ng t\u1EA1o", labelEn: "Creative expression" };
  if (diff === 2) return { score: 60, labelVi: "C\u1EA7n qu\u1EA3n tr\u1ECB t\xE0i nguy\xEAn", labelEn: "Focused resource flow" };
  return { score: 46, labelVi: "C\xF3 \xE1p l\u1EF1c, n\xEAn gi\u1EEF nh\u1ECBp ch\u1EADm", labelEn: "Tension \u2014 pace thoughtfully" };
}
function sunAspectScore(natalLon, transitLon) {
  if (natalLon === null) {
    return { score: 64, vi: "G\xF3c chi\u1EBFu ph\u1ED5 qu\xE1t to\xE0n c\u1EA7u", en: "Universal sky transit" };
  }
  let diff = Math.abs(transitLon - natalLon) % 360;
  if (diff > 180) diff = 360 - diff;
  if (diff <= 14) return { score: 84, vi: "Tr\xF9ng t\u1EE5 M\u1EB7t Tr\u1EDDi (kh\u1EDFi ngu\u1ED3n m\u1EDBi)", en: "Solar Conjunction (fresh cycle)" };
  if (Math.abs(diff - 120) <= 14) return { score: 82, vi: "Tam h\u1EE3p thu\u1EADn l\u1EE3i (Trine)", en: "Harmonious Trine" };
  if (Math.abs(diff - 60) <= 14) return { score: 74, vi: "L\u1EE5c h\u1EE3p c\u01A1 h\u1ED9i (Sextile)", en: "Supportive Sextile" };
  if (Math.abs(diff - 90) <= 14) return { score: 50, vi: "Vu\xF4ng g\xF3c r\xE8n k\u1EF7 lu\u1EADt (Square)", en: "Dynamic Square" };
  if (Math.abs(diff - 180) <= 14) return { score: 54, vi: "\u0110\u1ED1i \u0111\u1EC9nh soi chi\u1EBFu (Opposition)", en: "Reflective Opposition" };
  return { score: 64, vi: "V\u1EADn h\xE0nh trung t\xEDnh \u1ED5n \u0111\u1ECBnh", en: "Balanced transition" };
}
function computeDailyPulse({
  date = /* @__PURE__ */ new Date(),
  birth = null,
  batTu = null,
  natal = null,
  timeZoneOffsetHours = 7
}) {
  const tz = birth?.timezoneOffsetHours ?? timeZoneOffsetHours;
  const yy = date.getFullYear();
  const mm = date.getMonth() + 1;
  const dd = date.getDate();
  const jd = jdFromDate(dd, mm, yy);
  const lunar = convertSolarToLunar(dd, mm, yy, tz);
  const solarTermIdx = getSolarTermIndex(jd, tz);
  const solarTermVi = SOLAR_TERM_NAMES[solarTermIdx] ?? "Xu\xE2n Ph\xE2n";
  const daySB = getDayStemBranch(jd);
  const dayPillarCanChi = getStemBranchLabel(daySB.stem, daySB.branch);
  const dayPillarEn = `${HEAVENLY_STEMS_EN[daySB.stem].split(" ")[0]} ${EARTHLY_BRANCHES_EN[daySB.branch].split(" ")[0]}`;
  const dayStemElement = STEM_ELEMENT[daySB.stem];
  const dayBranchElement = BRANCH_ELEMENT[daySB.branch];
  const sunLon = getSunLongitudeDeg(jd, tz);
  const transitSunSign = ZODIAC_SIGNS[Math.floor(sunLon / 30) % 12];
  const universalDay = reduceNumerology(sumDigits2(dd) + sumDigits2(mm) + sumDigits2(yy), false);
  let personalDay = null;
  if (birth) {
    const birthSolar = birth.inputType === "lunar" ? convertLunarToSolar(birth.day, birth.month, birth.year, Boolean(birth.isLunarLeapMonth), tz) : { day: birth.day, month: birth.month, year: birth.year };
    const personalYear = reduceNumerology(sumDigits2(birthSolar.day) + sumDigits2(birthSolar.month) + sumDigits2(yy), false);
    const personalMonth = reduceNumerology(personalYear + mm, false);
    personalDay = reduceNumerology(personalMonth + dd, false);
  }
  let tenGodWithUser = null;
  let easternScore = 64;
  let easternNoteVi = `Ng\xE0y ${dayPillarCanChi} mang kh\xED ${dayStemElement}/${dayBranchElement}.`;
  let easternNoteEn = `${dayPillarEn} day carries ${ELEMENT_EN[dayStemElement]}/${ELEMENT_EN[dayBranchElement]} energy.`;
  if (batTu) {
    tenGodWithUser = getTenGod(batTu.dayMaster.stemIdx, daySB.stem);
    const rel = getElementScore(batTu.dayMaster.element, dayStemElement);
    easternScore = rel.score;
    easternNoteVi = `${tenGodWithUser} \xB7 ${rel.labelVi} v\u1EDBi Nh\u1EADt ch\u1EE7 ${batTu.dayMaster.stemName} (${batTu.dayMaster.element}).`;
    easternNoteEn = `${rel.labelEn} for Day Master ${ELEMENT_EN[batTu.dayMaster.element]} (${dayStemElement} day).`;
  }
  const natalSunLon = natal ? natal.planets.find((p) => p.id === "sun")?.longitude ?? null : null;
  const west = sunAspectScore(natalSunLon, sunLon);
  const westernNoteVi = `M\u1EB7t Tr\u1EDDi t\u1EA1i ${transitSunSign.symbol} ${transitSunSign.nameVi} \u2014 ${west.vi}.`;
  const westernNoteEn = `Sun in ${transitSunSign.symbol} ${transitSunSign.nameEn} \u2014 ${west.en}.`;
  const numKey = personalDay ?? universalDay;
  const numMeta = NUMEROLOGY_DAY_BOOST[numKey] ?? NUMEROLOGY_DAY_BOOST[5];
  const compositeRaw = Math.round(easternScore * 0.4 + west.score * 0.35 + numMeta.score * 0.25);
  const compositeScore = Math.max(35, Math.min(96, compositeRaw));
  let mode;
  if (compositeScore >= 76) {
    mode = numMeta.modeHint === "connect" ? "connect" : "launch";
  } else if (compositeScore >= 64) {
    mode = numMeta.modeHint === "connect" ? "connect" : "focus";
  } else if (compositeScore >= 54) {
    mode = "focus";
  } else {
    mode = "restore";
  }
  const copy = MODE_COPY[mode];
  const pair = DAYTIME_AUSPICIOUS_PAIRS[daySB.branch % 6] ?? [4, 6];
  const goldenWindows = [
    {
      branchIdx: pair[0],
      branchVi: `Gi\u1EDD ${EARTHLY_BRANCHES[pair[0]]}`,
      branchEn: EARTHLY_BRANCHES_EN[pair[0]].split(" ")[0] + " Hour",
      timeRange: BRANCH_TIME_RANGES[pair[0]],
      focusVi: "T\u1EADp trung s\xE2u & kh\u1EDFi s\u1EF1",
      focusEn: "Deep work & initiation"
    },
    {
      branchIdx: pair[1],
      branchVi: `Gi\u1EDD ${EARTHLY_BRANCHES[pair[1]]}`,
      branchEn: EARTHLY_BRANCHES_EN[pair[1]].split(" ")[0] + " Hour",
      timeRange: BRANCH_TIME_RANGES[pair[1]],
      focusVi: "\u0110\u1ED1i tho\u1EA1i, k\xFD k\u1EBFt & r\xE0 so\xE1t",
      focusEn: "Alignment, meetings & review"
    }
  ];
  const wd = date.getDay();
  const leapStr = lunar.isLeap ? " nhu\u1EADn" : "";
  return {
    epistemicClass: "SYMBOLIC",
    dateIso: formatDateIso(date),
    weekdayVi: WEEKDAYS_VI[wd],
    weekdayEn: WEEKDAYS_EN[wd],
    lunarDateLabel: `${lunar.day}/${lunar.month}${leapStr} \xC2m l\u1ECBch`,
    solarTermVi,
    dayPillarCanChi,
    dayPillarEn,
    dayStemElement,
    dayBranchElement,
    tenGodWithUser,
    transitSunSign,
    transitAspectVi: west.vi,
    transitAspectEn: west.en,
    personalDay,
    universalDay,
    compositeScore,
    easternScore,
    westernScore: west.score,
    numerologyScore: numMeta.score,
    mode,
    headlineVi: copy.headlineVi,
    headlineEn: copy.headlineEn,
    microActionVi: copy.microVi,
    microActionEn: copy.microEn,
    reflectionQuestionVi: copy.qVi,
    reflectionQuestionEn: copy.qEn,
    doItemsVi: copy.doVi,
    doItemsEn: copy.doEn,
    avoidItemsVi: copy.avoidVi,
    avoidItemsEn: copy.avoidEn,
    goldenWindows,
    easternNoteVi,
    easternNoteEn,
    westernNoteVi,
    westernNoteEn
  };
}
var BRANCH_HOURS = [
  [23, 1],
  [1, 3],
  [3, 5],
  [5, 7],
  [7, 9],
  [9, 11],
  [11, 13],
  [13, 15],
  [15, 17],
  [17, 19],
  [19, 21],
  [21, 23]
];
function getGoldenWindowStatuses(pulse, nowDate = /* @__PURE__ */ new Date()) {
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  return pulse.goldenWindows.map((win) => {
    const [startH, endH] = BRANCH_HOURS[win.branchIdx] ?? [7, 9];
    const startMin = startH * 60;
    const endMin = endH === 0 ? 1440 : endH * 60;
    if (nowMinutes >= startMin && nowMinutes < endMin) {
      return { window: win, state: "active", minutesDelta: endMin - nowMinutes };
    }
    if (nowMinutes < startMin) {
      return { window: win, state: "upcoming", minutesDelta: startMin - nowMinutes };
    }
    return { window: win, state: "passed", minutesDelta: 0 };
  });
}
function computeNextSolarTermTransition(fromDate = /* @__PURE__ */ new Date(), timeZoneOffsetHours = 7) {
  const baseJd = jdFromDate(fromDate.getDate(), fromDate.getMonth() + 1, fromDate.getFullYear());
  const currentIdx = getSolarTermIndex(baseJd, timeZoneOffsetHours);
  for (let delta = 1; delta <= 20; delta += 1) {
    const d = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate() + delta);
    const jd = jdFromDate(d.getDate(), d.getMonth() + 1, d.getFullYear());
    const idx = getSolarTermIndex(jd, timeZoneOffsetHours);
    if (idx !== currentIdx) {
      return {
        termName: SOLAR_TERM_NAMES[idx] ?? "Ti\u1EBFt m\u1EDBi",
        dateIso: formatDateIso(d),
        daysAway: delta
      };
    }
  }
  return null;
}

// src/lib/notifications/smartEngine.ts
var DEFAULT_NOTIFICATION_PREFERENCES = {
  pushEnabled: false,
  dailyBriefing: true,
  goldenWindow: true,
  streakSaver: true,
  predictionDue: true,
  solarTerm: true,
  calibrationCheck: true,
  profileNudge: true,
  adminAnnouncements: true,
  quietHoursEnabled: true,
  quietStartHour: 22,
  quietEndHour: 7,
  preferredHour: 7,
  maxDailyAlerts: 4,
  updatedAt: (/* @__PURE__ */ new Date(0)).toISOString()
};
function isWithinQuietHours(hour, prefs) {
  if (!prefs.quietHoursEnabled) return false;
  const h = (Math.floor(hour) % 24 + 24) % 24;
  const start = (Math.floor(prefs.quietStartHour) % 24 + 24) % 24;
  const end = (Math.floor(prefs.quietEndHour) % 24 + 24) % 24;
  if (start === end) return false;
  if (start < end) {
    return h >= start && h < end;
  }
  return h >= start || h < end;
}
var PRIORITY_RANK = {
  high: 3,
  normal: 2,
  low: 1
};
function dayDiffUtc(fromIso, dueDateStr) {
  const parsed = Date.parse(dueDateStr);
  if (Number.isNaN(parsed)) return null;
  const startUtc = Date.UTC(fromIso.getUTCFullYear(), fromIso.getUTCMonth(), fromIso.getUTCDate());
  const due = new Date(parsed);
  const dueUtc = Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate());
  return Math.round((dueUtc - startUtc) / 864e5);
}
function localDateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function buildPersonalizedNotifications(input) {
  const now = input.now ?? /* @__PURE__ */ new Date();
  const prefs = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...input.preferences ?? {}
  };
  const existing = input.existingDedupeKeys ?? /* @__PURE__ */ new Set();
  const nowIso = now.toISOString();
  const dayKey = localDateKey(now);
  const ymKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const candidates = [];
  const hourNow = typeof input.localHour === "number" ? input.localHour : now.getHours();
  const pushCandidate = (item) => {
    if (existing.has(item.dedupeKey)) return;
    candidates.push({
      ...item,
      userId: input.userId,
      createdAt: nowIso,
      readAt: null,
      dismissedAt: null,
      senderRole: "system"
    });
  };
  const shouldBuildDaily = Boolean(input.birth) || Boolean(input.includeDailyBriefing) || prefs.goldenWindow && typeof input.localHour === "number";
  const pulse = shouldBuildDaily ? computeDailyPulse({
    date: now,
    birth: input.birth,
    batTu: input.batTu,
    natal: input.natal
  }) : null;
  if (prefs.predictionDue) {
    for (const p of input.predictions) {
      if (p.outcome) continue;
      const daysLeft = dayDiffUtc(now, p.targetDueDate);
      if (daysLeft === null) continue;
      const shortEvent = p.targetEvent.length > 72 ? `${p.targetEvent.slice(0, 69)}\u2026` : p.targetEvent;
      if (daysLeft < 0) {
        pushCandidate({
          category: "prediction_due",
          priority: "high",
          titleVi: "D\u1EF1 b\xE1o \u0111\xE3 \u0111\u1EBFn h\u1EA1n x\xE1c minh",
          titleEn: "Forecast ready for verification",
          bodyVi: `"${shortEvent}" \u0111\xE3 qu\xE1 h\u1EA1n ${Math.abs(daysLeft)} ng\xE0y. H\xE3y x\xE1c minh k\u1EBFt qu\u1EA3 th\u1EADt trong S\u1ED5 c\xE1i \u0111\u1EC3 gi\u1EEF \u0111i\u1EC3m Brier ch\xEDnh x\xE1c.`,
          bodyEn: `"${shortEvent}" is ${Math.abs(daysLeft)} day(s) past due. Verify the real outcome in the Ledger.`,
          targetScreen: "ledger",
          actionLabelVi: "X\xE1c minh ngay",
          actionLabelEn: "Verify now",
          dedupeKey: `pred-overdue:${p.predictionId}:${ymKey}`
        });
      } else if (daysLeft === 0) {
        pushCandidate({
          category: "prediction_due",
          priority: "high",
          titleVi: "H\xF4m nay \u0111\u1EBFn h\u1EA1n ki\u1EC3m ch\u1EE9ng d\u1EF1 b\xE1o",
          titleEn: "Forecast due today",
          bodyVi: `H\xF4m nay l\xE0 m\u1ED1c ki\u1EC3m ch\u1EE9ng cho "${shortEvent}" (${Math.round(p.predictionProbability * 100)}%).`,
          bodyEn: `Today is the verification date for "${shortEvent}" (${Math.round(p.predictionProbability * 100)}%).`,
          targetScreen: "ledger",
          actionLabelVi: "M\u1EDF S\u1ED5 c\xE1i",
          actionLabelEn: "Open Ledger",
          dedupeKey: `pred-due-today:${p.predictionId}`
        });
      } else if (daysLeft <= 7) {
        pushCandidate({
          category: "prediction_due",
          priority: "normal",
          titleVi: `C\xF2n ${daysLeft} ng\xE0y \u0111\u1EBFn h\u1EA1n d\u1EF1 b\xE1o`,
          titleEn: `Forecast due in ${daysLeft} day(s)`,
          bodyVi: `Chu\u1EA9n b\u1ECB d\u1EEF ki\u1EC7n \u0111\u1ED1i chi\u1EBFu cho "${shortEvent}" (h\u1EA1n ${p.targetDueDate.slice(0, 10)}).`,
          bodyEn: `Prepare objective evidence for "${shortEvent}" (due ${p.targetDueDate.slice(0, 10)}).`,
          targetScreen: "ledger",
          actionLabelVi: "Xem d\u1EF1 b\xE1o",
          actionLabelEn: "View forecast",
          dedupeKey: `pred-due-7d:${p.predictionId}`
        });
      }
    }
  }
  if (prefs.dailyBriefing && pulse) {
    const modeMeta = DAILY_MODE_META[pulse.mode];
    const dayTag = pulse.personalDay !== null ? `Ng\xE0y c\xE1 nh\xE2n #${pulse.personalDay}` : `Ng\xE0y s\u1ED1 ${pulse.universalDay}`;
    pushCandidate({
      category: "daily_briefing",
      priority: input.birth ? "high" : "normal",
      titleVi: `B\u1EA3n tin s\xE1ng: ${modeMeta.vi} (${pulse.compositeScore}/100)`,
      titleEn: `Daily Briefing: ${modeMeta.en} (${pulse.compositeScore}/100)`,
      bodyVi: `${pulse.dayPillarCanChi} (${pulse.lunarDateLabel}) \xB7 ${pulse.transitSunSign.symbol} ${pulse.transitSunSign.nameVi} \xB7 ${dayTag}. Gi\u1EDD v\xE0ng: ${pulse.goldenWindows[0].timeRange} & ${pulse.goldenWindows[1].timeRange}. ${pulse.microActionVi}`,
      bodyEn: `${pulse.dayPillarEn} \xB7 ${pulse.transitSunSign.symbol} ${pulse.transitSunSign.nameEn}. Golden windows: ${pulse.goldenWindows[0].timeRange} & ${pulse.goldenWindows[1].timeRange}. ${pulse.microActionEn}`,
      targetScreen: "dashboard",
      actionLabelVi: "Xem B\u1EA3n tin",
      actionLabelEn: "Open Briefing",
      dedupeKey: `daily-brief:${dayKey}`
    });
  }
  if (prefs.goldenWindow && pulse && (typeof input.localHour === "number" || Boolean(input.includeDailyBriefing))) {
    const refDate = new Date(now);
    if (typeof input.localHour === "number") {
      refDate.setHours(input.localHour, now.getMinutes(), 0, 0);
    }
    const statuses = getGoldenWindowStatuses(pulse, refDate);
    const hit = statuses.find(
      (s) => s.state === "active" || s.state === "upcoming" && s.minutesDelta <= 120
    );
    if (hit) {
      const w = hit.window;
      const isActive = hit.state === "active";
      pushCandidate({
        category: "golden_window",
        priority: isActive ? "high" : "normal",
        titleVi: isActive ? `\u0110ang v\xE0o Gi\u1EDD Ho\xE0ng \u0110\u1EA1o: ${w.branchVi} (${w.timeRange})` : `Gi\u1EDD Ho\xE0ng \u0110\u1EA1o s\u1EAFp m\u1EDF: ${w.branchVi} (${w.timeRange})`,
        titleEn: isActive ? `Golden Window Active: ${w.branchEn} (${w.timeRange})` : `Upcoming Golden Window: ${w.branchEn} (${w.timeRange})`,
        bodyVi: isActive ? `C\xF2n ${hit.minutesDelta} ph\xFAt hi\u1EC7u qu\u1EA3. \u01AFu ti\xEAn ngay: ${w.focusVi}.` : `C\xF2n ${hit.minutesDelta} ph\xFAt n\u1EEFa b\u1EAFt \u0111\u1EA7u. Chu\u1EA9n b\u1ECB s\u1EB5n vi\u1EC7c quan tr\u1ECDng nh\u1EA5t cho: ${w.focusVi}.`,
        bodyEn: isActive ? `${hit.minutesDelta} min left. Best for: ${w.focusEn}.` : `Starts in ${hit.minutesDelta} min. Prepare your top task for: ${w.focusEn}.`,
        targetScreen: "dashboard",
        actionLabelVi: "M\u1EDF Nh\u1ECBp ng\xE0y",
        actionLabelEn: "Open Pulse",
        dedupeKey: `golden-win:${dayKey}:${w.branchIdx}`
      });
    }
  }
  if (prefs.solarTerm && (input.birth || input.includeDailyBriefing)) {
    const nextTerm = computeNextSolarTermTransition(now, input.birth?.timezoneOffsetHours ?? 7);
    if (nextTerm && nextTerm.daysAway <= 3) {
      pushCandidate({
        category: "solar_term",
        priority: nextTerm.daysAway === 1 ? "high" : "normal",
        titleVi: `Chuy\u1EC3n ti\u1EBFt kh\xED sau ${nextTerm.daysAway} ng\xE0y: ${nextTerm.termName}`,
        titleEn: `Solar term shift in ${nextTerm.daysAway}d: ${nextTerm.termName}`,
        bodyVi: `Thi\xEAn v\u0103n chuy\u1EC3n sang ti\u1EBFt ${nextTerm.termName} v\xE0o ${nextTerm.dateIso}. Th\u1EDDi \u0111i\u1EC3m l\xFD t\u01B0\u1EDFng \u0111\u1EC3 r\xE0 so\xE1t m\u1EE5c ti\xEAu th\xE1ng m\u1EDBi (l\u1EDBp bi\u1EC3u t\u01B0\u1EE3ng).`,
        bodyEn: `Astronomical shift to ${nextTerm.termName} on ${nextTerm.dateIso}. Good moment to refresh monthly priorities (symbolic layer).`,
        targetScreen: "timing-radar",
        actionLabelVi: "Xem Nh\u1ECBp 12 th\xE1ng",
        actionLabelEn: "View Timing Radar",
        dedupeKey: `solar-shift:${nextTerm.dateIso}`
      });
    }
    if (input.birth && input.batTu && input.natal) {
      const radar = computeTimingRadar12Months({
        birth: input.birth,
        batTu: input.batTu,
        natal: input.natal,
        startYear: now.getUTCFullYear(),
        startMonth: now.getUTCMonth() + 1
      });
      const cur = radar.months[0];
      if (cur) {
        const modeMeta = TIMING_MODE_META[cur.mode];
        pushCandidate({
          category: "solar_term",
          priority: "normal",
          titleVi: `Nh\u1ECBp th\xE1ng ${cur.month}/${cur.year}: ${modeMeta.vi}`,
          titleEn: `Monthly rhythm (${cur.labelEn}): ${modeMeta.en}`,
          bodyVi: `L\u01B0u nguy\u1EC7t ${cur.monthPillarCanChi} \xB7 Ti\u1EBFt ${cur.solarTermVi} \xB7 ${cur.transitSymbol} ${cur.transitSignVi} \xB7 Th\xE1ng c\xE1 nh\xE2n #${cur.personalMonth} (${cur.compositeScore}/100, l\u1EDBp bi\u1EC3u t\u01B0\u1EE3ng).`,
          bodyEn: `${cur.monthPillarCanChi} \xB7 ${cur.transitSymbol} ${cur.transitSignEn} \xB7 Personal Month #${cur.personalMonth} (${cur.compositeScore}/100, symbolic layer).`,
          targetScreen: "timing-radar",
          actionLabelVi: "M\u1EDF Radar 12T",
          actionLabelEn: "Open Radar",
          dedupeKey: `solar-rhythm:${cur.year}-${String(cur.month).padStart(2, "0")}`
        });
      }
    }
  }
  if (prefs.streakSaver && input.checkedInToday === false && (input.currentStreak ?? 0) >= 1 && hourNow >= 17) {
    pushCandidate({
      category: "streak_saver",
      priority: "normal",
      titleVi: `Gi\u1EEF chu\u1ED7i ${input.currentStreak} ng\xE0y Check-in h\xF4m nay`,
      titleEn: `Protect your ${input.currentStreak}-day Check-in streak`,
      bodyVi: "Ch\u1EC9 m\u1EA5t 5 gi\xE2y ghi nh\u1EADn m\u1EE9c n\u0103ng l\u01B0\u1EE3ng h\xF4m nay tr\u01B0\u1EDBc khi k\u1EBFt th\xFAc ng\xE0y \u0111\u1EC3 b\u1EA3o to\xE0n nh\u1ECBp r\xE8n luy\u1EC7n.",
      bodyEn: "Take 5 seconds to log today\u2019s energy level before the day ends to keep your streak alive.",
      targetScreen: "dashboard",
      actionLabelVi: "Check-in ngay",
      actionLabelEn: "Check in now",
      dedupeKey: `streak-saver:${dayKey}`
    });
  }
  if (prefs.streakSaver && input.decisionMirrorStatus === "locked_pending_review" && hourNow >= 20 && !isWithinQuietHours(hourNow, prefs)) {
    pushCandidate({
      category: "streak_saver",
      priority: "normal",
      titleVi: "\u0110\xE3 \u0111\u1EBFn gi\u1EDD \u0111\xF3ng Kh\u1EBF \u01B0\u1EDBc 24h h\xF4m nay",
      titleEn: "Close your 24h Decision Mirror",
      bodyVi: "Ch\u1EC9 m\u1EA5t 20 gi\xE2y ch\u1EA5m k\u1EBFt qu\u1EA3 th\u1EADt, m\u1EE9c n\u0103ng l\u01B0\u1EE3ng v\xE0 \u0111\u1ED9 t\u1EADp trung \u0111\u1EC3 G\u01B0\u01A1ng Hi\u1EC7u chu\u1EA9n h\u1ECDc t\u1EEB ch\xEDnh b\u1EA1n.",
      bodyEn: "Take 20 seconds to log today\u2019s real outcome, energy, and focus to keep your Decision Mirror accurate.",
      targetScreen: "dashboard",
      actionLabelVi: "Ch\u1EA5m t\u1ED1i ngay",
      actionLabelEn: "Review now",
      dedupeKey: `mirror-evening:${dayKey}`
    });
  }
  if (prefs.calibrationCheck && input.predictions.length > 0) {
    const passport = computeCalibrationPassport(input.predictions);
    if (passport.summary.verifiedCount >= 2 && passport.biasStatus === "overconfident") {
      const gap = Math.abs((passport.bias ?? 0) * 100).toFixed(1);
      pushCandidate({
        category: "calibration_check",
        priority: "normal",
        titleVi: "Ph\xE1t hi\u1EC7n xu h\u01B0\u1EDBng t\u1EF1 tin qu\xE1 m\u1EE9c",
        titleEn: "Overconfidence trend detected",
        bodyVi: `X\xE1c su\u1EA5t b\u1EA1n g\xE1n \u0111ang cao h\u01A1n th\u1EF1c t\u1EBF kho\u1EA3ng ${gap} \u0111i\u1EC3m %. M\u1EDF H\u1ED9 chi\u1EBFu Hi\u1EC7u chu\u1EA9n \u0111\u1EC3 xem l\u0129nh v\u1EF1c c\u1EA7n \u0111i\u1EC1u ch\u1EC9nh.`,
        bodyEn: `Your average forecast exceeds observed outcomes by ~${gap} pts. Review your Calibration Passport.`,
        targetScreen: "calibration",
        actionLabelVi: "M\u1EDF Hi\u1EC7u chu\u1EA9n",
        actionLabelEn: "Open Calibration",
        dedupeKey: `cal-overconf:${ymKey}:${passport.summary.verifiedCount}`
      });
    } else if (passport.summary.verifiedCount >= 2 && passport.biasStatus === "underconfident") {
      const gap = Math.abs((passport.bias ?? 0) * 100).toFixed(1);
      pushCandidate({
        category: "calibration_check",
        priority: "normal",
        titleVi: "Xu h\u01B0\u1EDBng \u0111\xE1nh gi\xE1 th\u1EADn tr\u1ECDng qu\xE1 m\u1EE9c",
        titleEn: "Underconfidence trend detected",
        bodyVi: `T\u1EF7 l\u1EC7 th\xE0nh c\xF4ng th\u1EF1c t\u1EBF \u0111ang cao h\u01A1n d\u1EF1 b\xE1o kho\u1EA3ng ${gap} \u0111i\u1EC3m %. M\u1EDF H\u1ED9 chi\u1EBFu Hi\u1EC7u chu\u1EA9n \u0111\u1EC3 tinh ch\u1EC9nh.`,
        bodyEn: `Actual hit rate exceeds your forecasts by ~${gap} pts. Open Calibration Passport to refine.`,
        targetScreen: "calibration",
        actionLabelVi: "M\u1EDF Hi\u1EC7u chu\u1EA9n",
        actionLabelEn: "Open Calibration",
        dedupeKey: `cal-underconf:${ymKey}:${passport.summary.verifiedCount}`
      });
    }
  }
  if (prefs.profileNudge) {
    if (!input.birth) {
      pushCandidate({
        category: "profile_nudge",
        priority: "low",
        titleVi: "Ho\xE0n thi\u1EC7n d\u1EEF li\u1EC7u sinh \u0111\u1EC3 m\u1EDF Nh\u1ECBp 12 th\xE1ng",
        titleEn: "Add birth data to unlock Timing Radar",
        bodyVi: "Nh\u1EADp ng\xE0y gi\u1EDD v\xE0 n\u01A1i sinh th\u1EADt \u0111\u1EC3 h\u1EC7 th\u1ED1ng t\xEDnh ch\xEDnh x\xE1c B\xE1t T\u1EF1, T\u1EED Vi, Chi\xEAm tinh v\xE0 nh\u1EAFc ti\u1EBFt kh\xED c\xE1 nh\xE2n.",
        bodyEn: "Enter real birth details to compute accurate charts and monthly solar-term reminders.",
        targetScreen: "birth-input",
        actionLabelVi: "Nh\u1EADp ngay",
        actionLabelEn: "Add birth data",
        dedupeKey: `nudge-birth:${ymKey}`
      });
    } else if (!input.hasBigFive) {
      pushCandidate({
        category: "profile_nudge",
        priority: "low",
        titleVi: "B\u1ED5 sung kh\u1EA3o s\xE1t t\xE2m l\xFD Big Five",
        titleEn: "Complete Big Five assessment",
        bodyVi: "Th\xEAm h\u1ED3 s\u01A1 t\xE2m l\xFD gi\xFAp t\u0103ng chi\u1EC1u s\xE2u \u0111\u1ED1i chi\u1EBFu gi\u1EEFa t\xEDnh c\xE1ch th\u1EF1c t\u1EBF v\xE0 c\xE1c h\u1EC7 th\u1ED1ng bi\u1EC3u t\u01B0\u1EE3ng.",
        bodyEn: "Adding Big Five traits deepens cross-system reflection accuracy.",
        targetScreen: "psychology",
        actionLabelVi: "L\xE0m kh\u1EA3o s\xE1t",
        actionLabelEn: "Take assessment",
        dedupeKey: `nudge-bigfive:${ymKey}`
      });
    }
  }
  const cap = Math.max(1, Math.min(8, Math.floor(prefs.maxDailyAlerts || 4)));
  return candidates.sort((a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority]).slice(0, cap);
}
function isValidPushEndpointUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string" || rawUrl.length > 2048) return false;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    return false;
  }
  if (host === "::1" || host.startsWith("[") || host.startsWith("fe80:")) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const parts = host.split(".").map(Number);
    if (parts[0] === 127 || parts[0] === 10 || parts[0] === 0) return false;
    if (parts[0] === 169 && parts[1] === 254) return false;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return false;
    if (parts[0] === 192 && parts[1] === 168) return false;
  }
  if (parsed.port && parsed.port !== "443") return false;
  return true;
}

// server/firebaseTokenVerifier.ts
import crypto2 from "crypto";
var GOOGLE_CERT_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var DEFAULT_MAX_AGE_MS = 60 * 60 * 1e3;
var MIN_REFRESH_COOLDOWN_MS = 5e3;
var CLOCK_SKEW_SEC = 300;
var defaultCache = {
  certs: {},
  expiresAtMs: 0,
  lastFetchMs: 0
};
function parseMaxAgeMs(cacheControl) {
  if (!cacheControl) return DEFAULT_MAX_AGE_MS;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return DEFAULT_MAX_AGE_MS;
  const sec = Number(match[1]);
  if (!Number.isFinite(sec) || sec <= 0) return DEFAULT_MAX_AGE_MS;
  return Math.min(Math.max(sec, 60), 24 * 3600) * 1e3;
}
async function fetchGooglePublicCerts() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8e3);
  try {
    const res = await fetch(GOOGLE_CERT_URL, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`GOOGLE_CERT_HTTP_${res.status}`);
    }
    const certs = await res.json();
    if (!certs || typeof certs !== "object" || Object.keys(certs).length === 0) {
      throw new Error("GOOGLE_CERT_EMPTY");
    }
    return {
      certs,
      maxAgeMs: parseMaxAgeMs(res.headers.get("cache-control"))
    };
  } finally {
    clearTimeout(timer);
  }
}
async function getCertForKid(kid, cache, fetcher, nowMs) {
  if (cache.expiresAtMs > nowMs && cache.certs[kid]) {
    return cache.certs[kid];
  }
  const canRefresh = cache.expiresAtMs <= nowMs || nowMs - cache.lastFetchMs >= MIN_REFRESH_COOLDOWN_MS;
  if (!canRefresh) {
    return cache.certs[kid] ?? null;
  }
  const fresh = await fetcher();
  cache.certs = fresh.certs;
  cache.lastFetchMs = nowMs;
  cache.expiresAtMs = nowMs + fresh.maxAgeMs;
  return cache.certs[kid] ?? null;
}
function looksLikeJwt(token) {
  if (!token || token.startsWith("tm1.")) return false;
  const parts = token.split(".");
  return parts.length === 3 && parts[0].length > 10 && parts[1].length > 10 && parts[2].length > 10;
}
function decodeJwtExpMsUnsafe(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return typeof payload.exp === "number" && Number.isFinite(payload.exp) ? payload.exp * 1e3 : null;
  } catch {
    return null;
  }
}
async function verifyFirebaseIdTokenRS256(rawToken, expectedProjectId, opts) {
  const projectId = expectedProjectId?.trim();
  if (!projectId || !looksLikeJwt(rawToken)) return null;
  const parts = rawToken.split(".");
  const [headerB64, payloadB64, sigB64] = parts;
  let header;
  let payload;
  let signature;
  try {
    header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8"));
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    signature = Buffer.from(sigB64, "base64url");
  } catch {
    return null;
  }
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    return null;
  }
  const nowMs = opts?.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1e3);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (payload.iss !== expectedIssuer || payload.aud !== projectId) return null;
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
  if (typeof payload.iat !== "number" || payload.iat > nowSec + CLOCK_SKEW_SEC) return null;
  if (typeof payload.sub !== "string" || payload.sub.trim().length === 0 || payload.sub.length > 128) {
    return null;
  }
  if (typeof payload.email !== "string" || !payload.email.includes("@")) return null;
  if (payload.email_verified !== true) return null;
  const firebaseMeta = payload.firebase;
  if (!firebaseMeta || firebaseMeta.sign_in_provider !== "google.com") {
    return null;
  }
  let certPem;
  try {
    certPem = await getCertForKid(
      header.kid,
      opts?.cache ?? defaultCache,
      opts?.fetcher ?? fetchGooglePublicCerts,
      nowMs
    );
  } catch {
    return null;
  }
  if (!certPem) return null;
  const signedContent = Buffer.from(`${headerB64}.${payloadB64}`, "utf8");
  let verified = false;
  try {
    verified = crypto2.verify("RSA-SHA256", signedContent, certPem, signature);
  } catch {
    return null;
  }
  if (!verified) return null;
  const googleIds = Array.isArray(firebaseMeta.identities?.["google.com"]) ? firebaseMeta.identities?.["google.com"] : [];
  const googleSub = typeof googleIds[0] === "string" && googleIds[0].trim() ? googleIds[0].trim() : payload.sub.trim();
  const email = payload.email.trim().toLowerCase();
  const rawName = typeof payload.name === "string" ? payload.name.trim() : "";
  const avatarUrl = typeof payload.picture === "string" ? payload.picture.trim() : void 0;
  return {
    uid: payload.sub.trim(),
    email,
    emailVerified: true,
    fullName: rawName || email.split("@")[0],
    avatarUrl,
    googleSub,
    expMs: payload.exp * 1e3,
    iatMs: payload.iat * 1e3
  };
}

// server/db.ts
var SYSTEM_ADMIN_EMAIL = "prof.toan@gmail.com";
function isSystemAdmin(user) {
  if (!user) return false;
  return user.role === "admin" && user.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL && Boolean(user.emailVerified);
}
var presenceTracker = new PresenceTracker();
var lastPresenceFlushMs = 0;
var IS_SERVERLESS = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
);
var DATA_DIR = IS_SERVERLESS ? path.join("/tmp", "thien-menh-data") : path.resolve(process.cwd(), "data");
var DB_FILE = path.join(DATA_DIR, "thien_menh_store.json");
var ephemeralSigningKey = null;
function getRawStableSecret() {
  return process.env.SESSION_SECRET?.trim() || process.env.VAPID_PRIVATE_KEY?.trim() || process.env.GEMINI_API_KEY?.trim() || null;
}
function hasStableSessionSecret() {
  return Boolean(getRawStableSecret());
}
function getSessionSigningKey() {
  const raw = getRawStableSecret();
  if (raw) {
    return crypto3.createHash("sha256").update(`tm-session-v1:${raw}`).digest();
  }
  if (!ephemeralSigningKey) {
    ephemeralSigningKey = crypto3.randomBytes(32);
  }
  return ephemeralSigningKey;
}
function getOriginSigningKey() {
  const base = getSessionSigningKey();
  return crypto3.createHash("sha256").update("tm-origin-proof-v1").update(base).digest();
}
function signSessionToken(user, ttlMs = 7 * 24 * 3600 * 1e3) {
  const now = Date.now();
  const exp = now + ttlMs;
  const isAllowedAdmin = user.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL && Boolean(user.emailVerified);
  const payload = {
    sub: user.id,
    email: user.email.trim().toLowerCase(),
    fullName: user.fullName,
    role: isAllowedAdmin ? "admin" : "user",
    authProvider: user.authProvider ?? "password",
    emailVerified: Boolean(user.emailVerified),
    avatarUrl: sanitizeAvatarUrl(user.avatarUrl),
    iat: now,
    exp,
    jti: crypto3.randomUUID()
  };
  const bodyB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sigB64 = crypto3.createHmac("sha256", getSessionSigningKey()).update(`tm1.${bodyB64}`).digest("base64url");
  return {
    token: `tm1.${bodyB64}.${sigB64}`,
    expIso: new Date(exp).toISOString()
  };
}
function verifySignedSessionToken(rawToken) {
  if (!rawToken.startsWith("tm1.")) return null;
  const parts = rawToken.split(".");
  if (parts.length !== 3) return null;
  const [, bodyB64, sigB64] = parts;
  if (!bodyB64 || !sigB64) return null;
  const expectedSig = crypto3.createHmac("sha256", getSessionSigningKey()).update(`tm1.${bodyB64}`).digest();
  let providedSig;
  try {
    providedSig = Buffer.from(sigB64, "base64url");
  } catch {
    return null;
  }
  if (expectedSig.length !== providedSig.length) return null;
  if (!crypto3.timingSafeEqual(expectedSig, providedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(bodyB64, "base64url").toString("utf8"));
    if (typeof parsed.sub !== "string" || typeof parsed.email !== "string" || typeof parsed.exp !== "number" || typeof parsed.jti !== "string") {
      return null;
    }
    if (parsed.exp <= Date.now()) return null;
    const emailNorm = parsed.email.trim().toLowerCase();
    const emailVerified = Boolean(parsed.emailVerified);
    const isAllowedAdmin = emailNorm === SYSTEM_ADMIN_EMAIL && emailVerified;
    return {
      sub: parsed.sub,
      email: emailNorm,
      fullName: typeof parsed.fullName === "string" ? parsed.fullName : emailNorm.split("@")[0],
      role: isAllowedAdmin ? "admin" : "user",
      authProvider: parsed.authProvider === "google" ? "google" : "password",
      emailVerified,
      avatarUrl: sanitizeAvatarUrl(parsed.avatarUrl),
      iat: typeof parsed.iat === "number" ? parsed.iat : Date.now(),
      exp: parsed.exp,
      jti: parsed.jti
    };
  } catch {
    return null;
  }
}
function ensureEmptyState() {
  return {
    users: [],
    sessions: [],
    revokedTokenIds: [],
    birthProfiles: [],
    bigFive: {},
    behaviors: {},
    predictions: [],
    councilSessions: [],
    auditLogs: [],
    visitEvents: [],
    notifications: [],
    notificationPrefs: {},
    pushSubscriptions: []
  };
}
var stateCache = null;
function loadState() {
  if (stateCache) return stateCache;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      const loaded = {
        ...ensureEmptyState(),
        ...parsed
      };
      for (const u of loaded.users) {
        const isAllowedAdmin = u.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL && Boolean(u.emailVerified);
        u.role = isAllowedAdmin ? "admin" : "user";
        if (!u.status) u.status = "active";
      }
      if (typeof loaded.archivedVisitsBeforeWindow !== "number") {
        loaded.archivedVisitsBeforeWindow = 0;
      }
      if (typeof loaded.totalScreenViewsLifetime !== "number") {
        loaded.totalScreenViewsLifetime = loaded.visitEvents.length;
      }
      if (loaded.visitMetricsVersion !== 2) {
        const canonical = recomputeCanonicalDailyVisits(loaded.visitEvents);
        const existingDaily = loaded.dailyVisitCounts ?? {};
        const mergedDaily = { ...existingDaily };
        for (const [day, count] of Object.entries(canonical.dailyVisitCounts)) {
          mergedDaily[day] = count;
        }
        loaded.dailyVisitCounts = mergedDaily;
        const dailyTotal = Object.values(mergedDaily).reduce(
          (acc, val) => acc + (typeof val === "number" && Number.isFinite(val) && val > 0 ? Math.floor(val) : 0),
          0
        );
        loaded.totalVisitsLifetime = loaded.archivedVisitsBeforeWindow + dailyTotal;
        loaded.totalScreenViewsLifetime = Math.max(
          loaded.totalScreenViewsLifetime ?? 0,
          loaded.visitEvents.length
        );
        loaded.visitMetricsVersion = 2;
        try {
          saveState(loaded);
        } catch {
        }
      } else {
        loaded.totalVisitsLifetime = reconcileMonotonicTotal({
          storedLifetime: loaded.totalVisitsLifetime ?? 0,
          archivedBeforeWindow: loaded.archivedVisitsBeforeWindow,
          dailyVisitCounts: loaded.dailyVisitCounts
        });
      }
      if (!loaded.peakOnlineByDate || typeof loaded.peakOnlineByDate !== "object") {
        loaded.peakOnlineByDate = {};
      }
      const nowMs = Date.now();
      presenceTracker.hydrateEntries(loaded.activePresence, nowMs);
      presenceTracker.hydrateVisitDedupe(loaded.lastVisitCountedBySession, nowMs);
      stateCache = loaded;
      return stateCache;
    }
  } catch (err) {
    console.error("Failed to read store file, initializing clean state:", err);
  }
  stateCache = ensureEmptyState();
  stateCache.visitMetricsVersion = 2;
  return stateCache;
}
function saveState(state) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  try {
    if (fs.existsSync(DB_FILE)) {
      const diskRaw = fs.readFileSync(DB_FILE, "utf-8");
      const disk = JSON.parse(diskRaw);
      if (state.visitMetricsVersion === 2 && disk.visitMetricsVersion === 2) {
        const diskLifetime = reconcileMonotonicTotal({
          storedLifetime: disk.totalVisitsLifetime ?? 0,
          archivedBeforeWindow: disk.archivedVisitsBeforeWindow ?? 0,
          dailyVisitCounts: disk.dailyVisitCounts
        });
        state.totalVisitsLifetime = Math.max(state.totalVisitsLifetime ?? 0, diskLifetime);
      }
      if (typeof disk.totalScreenViewsLifetime === "number") {
        state.totalScreenViewsLifetime = Math.max(
          state.totalScreenViewsLifetime ?? 0,
          disk.totalScreenViewsLifetime
        );
      }
      if (typeof disk.archivedVisitsBeforeWindow === "number") {
        state.archivedVisitsBeforeWindow = Math.max(
          state.archivedVisitsBeforeWindow ?? 0,
          disk.archivedVisitsBeforeWindow
        );
      }
    }
  } catch {
  }
  const tmpFile = `${DB_FILE}.${process.pid}.${crypto3.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), "utf-8");
  fs.renameSync(tmpFile, DB_FILE);
  stateCache = state;
}
function hashPassword(password) {
  const salt = crypto3.randomBytes(16).toString("hex");
  const derived = crypto3.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, keyHex] = stored.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto3.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto3.timingSafeEqual(derived, keyBuf);
}
function hashToken(token) {
  return crypto3.createHash("sha256").update(token).digest("hex");
}
function computePredictionIntegrityHash(p) {
  const canonical = JSON.stringify({
    id: p.predictionId,
    u: p.userId,
    event: p.targetEvent,
    def: p.successDefinition,
    prob: Number(p.predictionProbability.toFixed(6)),
    base: Number(p.baselineProbability.toFixed(6)),
    due: p.targetDueDate,
    lockedAt: p.lockedAt,
    model: p.modelVersion
  });
  return crypto3.createHash("sha256").update(canonical).digest("hex");
}
function sanitizeAvatarUrl(url) {
  if (!url || typeof url !== "string") return void 0;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return void 0;
    return parsed.toString();
  } catch {
    return void 0;
  }
}
function toPublicUser(u) {
  const { passwordHash: _ignored, googleSub: _ignoredSub, ...rest } = u;
  return rest;
}
function logAudit(state, userId, action, entityType, entityId, summary) {
  state.auditLogs.unshift({
    id: crypto3.randomUUID(),
    userId,
    action,
    entityType,
    entityId,
    summary,
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
  if (state.auditLogs.length > 500) {
    state.auditLogs = state.auditLogs.slice(0, 500);
  }
}
function createUser(email, password, fullName, consentAccepted = false) {
  const state = loadState();
  const normalized = email.trim().toLowerCase();
  if (normalized === SYSTEM_ADMIN_EMAIL) {
    throw new Error("RESERVED_ADMIN_EMAIL");
  }
  if (state.users.some((u) => u.email === normalized)) {
    throw new Error("EMAIL_EXISTS");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const storedUser = {
    id: crypto3.randomUUID(),
    email: normalized,
    fullName: fullName.trim(),
    role: "user",
    status: "active",
    authProvider: "password",
    createdAt: now,
    lastActiveAt: now,
    preferredLanguage: "vi",
    passwordHash: hashPassword(password),
    consent: {
      storeBirthData: consentAccepted,
      storeAssessmentData: consentAccepted,
      personalIntelligenceMemory: consentAccepted,
      aiCouncilProcessing: consentAccepted,
      updatedAt: now
    }
  };
  state.users.push(storedUser);
  const { token: rawToken, expIso: exp } = signSessionToken(storedUser);
  state.sessions.push({
    tokenHash: hashToken(rawToken),
    userId: storedUser.id,
    createdAt: now,
    expiresAt: exp
  });
  logAudit(state, storedUser.id, "USER_REGISTERED", "user", storedUser.id, "Kh\u1EDFi t\u1EA1o t\xE0i kho\u1EA3n ng\u01B0\u1EDDi d\xF9ng m\u1EDBi.");
  saveState(state);
  return { user: toPublicUser(storedUser), token: rawToken };
}
function loginUser(email, password) {
  const state = loadState();
  const normalized = email.trim().toLowerCase();
  const found = state.users.find((u) => u.email === normalized);
  if (!found || !verifyPassword(password, found.passwordHash)) {
    return null;
  }
  if (found.status === "suspended") {
    throw new Error("ACCOUNT_SUSPENDED");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  found.lastActiveAt = now;
  found.role = found.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL && Boolean(found.emailVerified) ? "admin" : "user";
  const { token: rawToken, expIso: exp } = signSessionToken(found);
  state.sessions = state.sessions.filter((s) => new Date(s.expiresAt).getTime() > Date.now());
  state.sessions.push({
    tokenHash: hashToken(rawToken),
    userId: found.id,
    createdAt: now,
    expiresAt: exp
  });
  logAudit(state, found.id, "USER_LOGIN", "user", found.id, "\u0110\u0103ng nh\u1EADp th\xE0nh c\xF4ng.");
  saveState(state);
  return { user: toPublicUser(found), token: rawToken };
}
function deriveStableGoogleUserId(params) {
  const normalized = params.email.trim().toLowerCase();
  const sub = params.googleSub?.trim();
  const seed = sub ? `tm-google-sub-v1:${sub}` : `tm-google-email-v1:${normalized}`;
  const hex = crypto3.createHash("sha256").update(seed).digest("hex");
  const variant = (parseInt(hex.slice(16, 18), 16) & 63 | 128).toString(16).padStart(2, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}
function loginOrCreateGoogleUser(params) {
  const state = loadState();
  const normalized = params.email.trim().toLowerCase();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const safeAvatar = sanitizeAvatarUrl(params.avatarUrl);
  let found = state.users.find(
    (u) => u.googleSub && u.googleSub === params.googleSub || u.email === normalized
  );
  let isNewUser = false;
  const isAdminEmail = normalized === SYSTEM_ADMIN_EMAIL && params.emailVerified;
  if (!found) {
    isNewUser = true;
    const storedUser = {
      id: deriveStableGoogleUserId({ googleSub: params.googleSub, email: normalized }),
      email: normalized,
      fullName: params.fullName.trim() || normalized.split("@")[0],
      role: isAdminEmail ? "admin" : "user",
      status: "active",
      authProvider: "google",
      googleSub: params.googleSub,
      avatarUrl: safeAvatar,
      emailVerified: params.emailVerified,
      createdAt: now,
      lastActiveAt: now,
      preferredLanguage: "vi",
      passwordHash: "",
      consent: {
        storeBirthData: false,
        storeAssessmentData: false,
        personalIntelligenceMemory: false,
        aiCouncilProcessing: false,
        updatedAt: "1970-01-01T00:00:00.000Z"
      }
    };
    state.users.push(storedUser);
    found = storedUser;
    logAudit(
      state,
      storedUser.id,
      "USER_GOOGLE_REGISTERED",
      "user",
      storedUser.id,
      isAdminEmail ? "Kh\u1EDFi t\u1EA1o t\xE0i kho\u1EA3n Qu\u1EA3n tr\u1ECB h\u1EC7 th\u1ED1ng qua Google (Gmail) x\xE1c th\u1EF1c." : "Kh\u1EDFi t\u1EA1o t\xE0i kho\u1EA3n b\u1EB1ng Google (Gmail) \u0111\xE3 x\xE1c th\u1EF1c."
    );
  } else {
    if (found.status === "suspended" && !isAdminEmail) {
      throw new Error("ACCOUNT_SUSPENDED");
    }
    found.authProvider = "google";
    found.googleSub = params.googleSub;
    found.emailVerified = params.emailVerified || found.emailVerified;
    found.role = isAdminEmail ? "admin" : "user";
    found.lastActiveAt = now;
    if (safeAvatar) {
      found.avatarUrl = safeAvatar;
    }
    if (!found.fullName && params.fullName.trim()) {
      found.fullName = params.fullName.trim();
    }
    logAudit(
      state,
      found.id,
      "USER_GOOGLE_LOGIN",
      "user",
      found.id,
      "\u0110\u0103ng nh\u1EADp tr\u1EF1c ti\u1EBFp b\u1EB1ng Google (Gmail) \u0111\xE3 x\xE1c th\u1EF1c."
    );
  }
  const { token: rawToken, expIso: exp } = signSessionToken(found);
  state.sessions = state.sessions.filter((s) => new Date(s.expiresAt).getTime() > Date.now());
  state.sessions.push({
    tokenHash: hashToken(rawToken),
    userId: found.id,
    createdAt: now,
    expiresAt: exp
  });
  saveState(state);
  return { user: toPublicUser(found), token: rawToken, isNewUser };
}
function isTokenRevoked(rawToken) {
  if (!rawToken) return false;
  const state = loadState();
  const revoked = state.revokedTokenIds ?? [];
  if (revoked.length === 0) return false;
  const now = Date.now();
  if (rawToken.startsWith("tm1.")) {
    const payload = verifySignedSessionToken(rawToken);
    if (!payload) return false;
    return revoked.some((r) => r.jti === payload.jti && r.exp > now);
  }
  const th = hashToken(rawToken);
  return revoked.some((r) => r.jti === th && r.exp > now);
}
function getOrCreateVerifiedGoogleUser(params) {
  const state = loadState();
  const normalized = params.email.trim().toLowerCase();
  const safeAvatar = sanitizeAvatarUrl(params.avatarUrl);
  const isAdminEmail = normalized === SYSTEM_ADMIN_EMAIL && params.emailVerified;
  const expectedRole = isAdminEmail ? "admin" : "user";
  const now = (/* @__PURE__ */ new Date()).toISOString();
  let found = state.users.find(
    (u) => u.googleSub && u.googleSub === params.googleSub || u.email === normalized
  );
  if (!found) {
    found = {
      id: deriveStableGoogleUserId({ googleSub: params.googleSub, email: normalized }),
      email: normalized,
      fullName: params.fullName.trim() || normalized.split("@")[0],
      role: expectedRole,
      status: "active",
      authProvider: "google",
      googleSub: params.googleSub,
      avatarUrl: safeAvatar,
      emailVerified: params.emailVerified,
      createdAt: now,
      lastActiveAt: now,
      preferredLanguage: "vi",
      passwordHash: "",
      consent: {
        storeBirthData: false,
        storeAssessmentData: false,
        personalIntelligenceMemory: false,
        aiCouncilProcessing: false,
        updatedAt: "1970-01-01T00:00:00.000Z"
      }
    };
    state.users.push(found);
    saveState(state);
    return toPublicUser(found);
  }
  if (found.status === "suspended" && !isAdminEmail) {
    throw new Error("ACCOUNT_SUSPENDED");
  }
  let changed = false;
  if (found.role !== expectedRole) {
    found.role = expectedRole;
    changed = true;
  }
  if (found.authProvider !== "google") {
    found.authProvider = "google";
    changed = true;
  }
  if (params.googleSub && found.googleSub !== params.googleSub) {
    found.googleSub = params.googleSub;
    changed = true;
  }
  if (params.emailVerified && !found.emailVerified) {
    found.emailVerified = true;
    changed = true;
  }
  if (safeAvatar && found.avatarUrl !== safeAvatar) {
    found.avatarUrl = safeAvatar;
    changed = true;
  }
  if (!found.fullName && params.fullName.trim()) {
    found.fullName = params.fullName.trim();
    changed = true;
  }
  if (changed) {
    found.lastActiveAt = now;
    saveState(state);
  }
  return toPublicUser(found);
}
function getUserByToken(rawToken) {
  if (!rawToken) return null;
  const state = loadState();
  if (rawToken.startsWith("tm1.")) {
    const payload = verifySignedSessionToken(rawToken);
    if (!payload) return null;
    const now = Date.now();
    const revoked = state.revokedTokenIds ?? [];
    if (revoked.some((r) => r.jti === payload.jti && r.exp > now)) {
      return null;
    }
    const user2 = state.users.find((u) => u.id === payload.sub || u.email === payload.email);
    if (user2) {
      if (user2.status === "suspended") return null;
      const isAllowedAdmin = user2.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL && Boolean(user2.emailVerified);
      user2.role = isAllowedAdmin ? "admin" : "user";
      return toPublicUser(user2);
    }
    const nowIso = new Date(now).toISOString();
    const rehydrated = {
      id: payload.sub,
      email: payload.email,
      fullName: payload.fullName,
      role: payload.role,
      status: "active",
      authProvider: payload.authProvider,
      avatarUrl: payload.avatarUrl,
      emailVerified: payload.emailVerified,
      createdAt: new Date(payload.iat).toISOString(),
      lastActiveAt: nowIso,
      preferredLanguage: "vi",
      passwordHash: "",
      consent: {
        storeBirthData: false,
        storeAssessmentData: false,
        personalIntelligenceMemory: false,
        aiCouncilProcessing: false,
        updatedAt: "1970-01-01T00:00:00.000Z"
      }
    };
    state.users.push(rehydrated);
    saveState(state);
    return toPublicUser(rehydrated);
  }
  const th = hashToken(rawToken);
  const sess = state.sessions.find((s) => s.tokenHash === th);
  if (!sess) return null;
  if (new Date(sess.expiresAt).getTime() <= Date.now()) {
    return null;
  }
  const user = state.users.find((u) => u.id === sess.userId);
  if (!user || user.status === "suspended") return null;
  return toPublicUser(user);
}
function logoutToken(rawToken) {
  if (!rawToken) return;
  const state = loadState();
  const now = Date.now();
  const th = hashToken(rawToken);
  if (rawToken.startsWith("tm1.")) {
    const payload = verifySignedSessionToken(rawToken);
    if (payload) {
      const kept = (state.revokedTokenIds ?? []).filter((r) => r.exp > now);
      kept.push({ jti: payload.jti, exp: payload.exp });
      state.revokedTokenIds = kept.slice(-1e3);
    }
  } else if (looksLikeJwt(rawToken)) {
    const exp = decodeJwtExpMsUnsafe(rawToken) ?? now + 36e5;
    const kept = (state.revokedTokenIds ?? []).filter((r) => r.exp > now);
    kept.push({ jti: th, exp });
    state.revokedTokenIds = kept.slice(-1e3);
  }
  state.sessions = state.sessions.filter((s) => s.tokenHash !== th);
  saveState(state);
}
function getUserWorkspace(userId) {
  const state = loadState();
  return {
    birthProfile: state.birthProfiles.find((b) => b.userId === userId) ?? null,
    bigFive: state.bigFive[userId] ?? null,
    behavior: state.behaviors[userId] ?? null,
    predictions: state.predictions.filter((p) => p.userId === userId),
    councilSessions: state.councilSessions.filter((c) => c.userId === userId),
    auditLogs: state.auditLogs.filter((a) => a.userId === userId).slice(0, 50)
  };
}
function upsertBirthProfile(userId, profile) {
  const state = loadState();
  const existingIdx = state.birthProfiles.findIndex((b) => b.userId === userId);
  const record = {
    ...profile,
    id: existingIdx >= 0 ? state.birthProfiles[existingIdx].id : crypto3.randomUUID(),
    userId,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (existingIdx >= 0) {
    state.birthProfiles[existingIdx] = record;
  } else {
    state.birthProfiles.push(record);
  }
  logAudit(state, userId, "BIRTH_PROFILE_SAVED", "birth_profile", record.id, `C\u1EADp nh\u1EADt h\u1ED3 s\u01A1 sinh (${record.day}/${record.month}/${record.year}).`);
  saveState(state);
  return record;
}
function saveBigFive(userId, scores) {
  const state = loadState();
  state.bigFive[userId] = scores;
  logAudit(state, userId, "BIG_FIVE_COMPLETED", "assessment", userId, "Ho\xE0n t\u1EA5t kh\u1EA3o s\xE1t Big Five (mini-15).");
  saveState(state);
  return scores;
}
function saveBehavior(userId, behavior) {
  const state = loadState();
  state.behaviors[userId] = behavior;
  logAudit(state, userId, "BEHAVIOR_UPDATED", "behavior", userId, "C\u1EADp nh\u1EADt h\u1ED3 s\u01A1 h\xE0nh vi & n\u0103ng l\u1EF1c.");
  saveState(state);
  return behavior;
}
function createLockedPrediction(userId, payload) {
  const state = loadState();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const predictionId = `PRED-${crypto3.randomBytes(4).toString("hex").toUpperCase()}`;
  const integrityHash = computePredictionIntegrityHash({
    predictionId,
    userId,
    targetEvent: payload.targetEvent,
    successDefinition: payload.successDefinition,
    predictionProbability: payload.predictionProbability,
    baselineProbability: payload.baselineProbability,
    targetDueDate: payload.targetDueDate,
    lockedAt: now,
    modelVersion: payload.modelVersion
  });
  const record = {
    ...payload,
    predictionId,
    userId,
    createdAt: now,
    lockedAt: now,
    integrityHash
  };
  state.predictions.unshift(record);
  logAudit(
    state,
    userId,
    "PREDICTION_LOCKED",
    "prediction",
    predictionId,
    `Kh\xF3a d\u1EF1 b\xE1o b\u1EA5t bi\u1EBFn ${Math.round(record.predictionProbability * 100)}% (hash: ${integrityHash.slice(0, 12)}...).`
  );
  saveState(state);
  return record;
}
function verifyPredictionOutcome(userId, predictionId, outcomeInput) {
  const state = loadState();
  const pred = state.predictions.find((p) => p.predictionId === predictionId && p.userId === userId);
  if (!pred) {
    throw new Error("NOT_FOUND");
  }
  if (pred.outcome) {
    throw new Error("ALREADY_VERIFIED");
  }
  const outcome = {
    ...outcomeInput,
    outcomeId: `OUT-${crypto3.randomBytes(4).toString("hex").toUpperCase()}`,
    predictionId,
    outcomeVerifiedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  pred.outcome = outcome;
  logAudit(
    state,
    userId,
    "PREDICTION_VERIFIED",
    "prediction_outcome",
    outcome.outcomeId,
    `X\xE1c minh k\u1EBFt qu\u1EA3 d\u1EF1 b\xE1o ${predictionId}: ${outcome.status}.`
  );
  saveState(state);
  return pred;
}
function saveCouncilSession(userId, session) {
  const state = loadState();
  state.councilSessions.unshift(session);
  if (state.councilSessions.length > 100) {
    state.councilSessions = state.councilSessions.slice(0, 100);
  }
  logAudit(
    state,
    userId,
    "COUNCIL_SESSION_CREATED",
    "agent_session",
    session.sessionId,
    `Ch\u1EA1y H\u1ED9i \u0111\u1ED3ng 7 AI Agent (${session.mode}).`
  );
  saveState(state);
  return session;
}
function updateUserConsent(userId, consent) {
  const state = loadState();
  const user = state.users.find((u) => u.id === userId);
  if (!user) throw new Error("NOT_FOUND");
  user.consent = { ...consent, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
  logAudit(state, userId, "CONSENT_UPDATED", "user_consent", userId, "C\u1EADp nh\u1EADt t\xF9y ch\u1ECDn \u0111\u1ED3ng \xFD l\u01B0u tr\u1EEF d\u1EEF li\u1EC7u.");
  saveState(state);
  return toPublicUser(user);
}
function deleteUserData(userId) {
  const state = loadState();
  state.birthProfiles = state.birthProfiles.filter((b) => b.userId !== userId);
  delete state.bigFive[userId];
  delete state.behaviors[userId];
  delete state.notificationPrefs[userId];
  state.predictions = state.predictions.filter((p) => p.userId !== userId);
  state.councilSessions = state.councilSessions.filter((c) => c.userId !== userId);
  state.notifications = state.notifications.filter((n) => n.userId !== userId);
  state.pushSubscriptions = state.pushSubscriptions.filter((s) => s.userId !== userId);
  state.auditLogs = state.auditLogs.filter((a) => a.userId !== userId);
  state.sessions = state.sessions.filter((s) => s.userId !== userId);
  state.users = state.users.filter((u) => u.id !== userId);
  saveState(state);
}
function exportUserData(userId) {
  const state = loadState();
  const user = state.users.find((u) => u.id === userId);
  if (!user) return null;
  return {
    exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
    user: toPublicUser(user),
    ...getUserWorkspace(userId),
    notifications: state.notifications.filter((n) => n.userId === userId),
    notificationPreferences: getUserNotificationPrefs(userId)
  };
}
function recordVisitEvent(params) {
  const state = loadState();
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const sessionHash = hashSessionId(params.sessionId);
  const onlineNow = presenceTracker.touch({
    sessionHash,
    screen: params.screen,
    device: params.device,
    lang: params.lang,
    authenticated: Boolean(params.userId),
    nowMs
  });
  const dateKey = getVietnamDateKey(nowMs);
  state.peakOnlineByDate = state.peakOnlineByDate ?? {};
  if (onlineNow > (state.peakOnlineByDate[dateKey] ?? 0)) {
    state.peakOnlineByDate[dateKey] = onlineNow;
  }
  const candidateNewVisit = presenceTracker.shouldCountVisit({
    sessionHash,
    nowMs
  });
  const shouldCountVisit = candidateNewVisit && (params.allowNewVisitIncrement ?? true);
  const shouldLogView = presenceTracker.shouldCountScreenView({
    sessionHash,
    screen: params.screen,
    nowMs
  });
  if (shouldLogView) {
    state.visitEvents.unshift({
      id: crypto3.randomUUID(),
      sessionHash,
      userId: params.userId ?? null,
      screen: params.screen.slice(0, 40),
      device: params.device,
      lang: params.lang,
      referrerHost: params.referrerHost ? params.referrerHost.slice(0, 120) : null,
      timestamp: now
    });
    if (state.visitEvents.length > 5e3) {
      state.visitEvents = state.visitEvents.slice(0, 5e3);
    }
    state.totalScreenViewsLifetime = (state.totalScreenViewsLifetime ?? 0) + 1;
  }
  if (shouldCountVisit) {
    state.dailyVisitCounts = state.dailyVisitCounts ?? {};
    state.dailyVisitCounts[dateKey] = (state.dailyVisitCounts[dateKey] ?? 0) + 1;
    const pruned = pruneDailyCountsWithArchive({
      dailyVisitCounts: state.dailyVisitCounts,
      archivedBeforeWindow: state.archivedVisitsBeforeWindow ?? 0,
      maxDays: 400
    });
    state.dailyVisitCounts = pruned.dailyVisitCounts;
    state.archivedVisitsBeforeWindow = pruned.archivedBeforeWindow;
    state.totalVisitsLifetime = reconcileMonotonicTotal({
      storedLifetime: (state.totalVisitsLifetime ?? 0) + 1,
      archivedBeforeWindow: state.archivedVisitsBeforeWindow,
      dailyVisitCounts: state.dailyVisitCounts
    });
    if (params.userId) {
      const u = state.users.find((usr) => usr.id === params.userId);
      if (u) u.lastActiveAt = now;
    }
  }
  if (shouldCountVisit || shouldLogView || nowMs - lastPresenceFlushMs > 3e4) {
    state.activePresence = presenceTracker.exportEntries(nowMs);
    state.lastVisitCountedBySession = presenceTracker.exportVisitDedupe(nowMs);
    lastPresenceFlushMs = nowMs;
    saveState(state);
  }
  return { counted: shouldCountVisit, isScreenView: shouldLogView, stats: computePublicLiveStats(state, nowMs) };
}
function touchPresence(params) {
  const state = loadState();
  const nowMs = Date.now();
  const sessionHash = hashSessionId(params.sessionId);
  const onlineNow = presenceTracker.touch({
    sessionHash,
    screen: params.screen,
    device: params.device,
    lang: params.lang,
    authenticated: Boolean(params.userId),
    nowMs
  });
  const dateKey = getVietnamDateKey(nowMs);
  state.peakOnlineByDate = state.peakOnlineByDate ?? {};
  const reachedNewPeak = onlineNow > (state.peakOnlineByDate[dateKey] ?? 0);
  if (reachedNewPeak) {
    state.peakOnlineByDate[dateKey] = onlineNow;
  }
  if (reachedNewPeak || nowMs - lastPresenceFlushMs > 3e4) {
    state.activePresence = presenceTracker.exportEntries(nowMs);
    lastPresenceFlushMs = nowMs;
    saveState(state);
  }
  return computePublicLiveStats(state, nowMs);
}
function leavePresence(sessionId) {
  const state = loadState();
  const nowMs = Date.now();
  const sessionHash = hashSessionId(sessionId);
  presenceTracker.leave(sessionHash, nowMs);
  state.activePresence = presenceTracker.exportEntries(nowMs);
  lastPresenceFlushMs = nowMs;
  saveState(state);
  return computePublicLiveStats(state, nowMs);
}
function computePublicLiveStats(state, nowMs = Date.now()) {
  const dateKey = getVietnamDateKey(nowMs);
  const { onlineNow } = presenceTracker.getOnlineBreakdown(nowMs);
  const peakOnlineToday = Math.max(onlineNow, state.peakOnlineByDate?.[dateKey] ?? 0);
  const uniqueToday = /* @__PURE__ */ new Set();
  const priorSessions = /* @__PURE__ */ new Set();
  let screenViewsToday = 0;
  for (const v of state.visitEvents) {
    const ts = Date.parse(v.timestamp);
    const day = Number.isNaN(ts) ? v.timestamp.slice(0, 10) : getVietnamDateKey(ts);
    if (day === dateKey) {
      uniqueToday.add(v.sessionHash);
      screenViewsToday += 1;
    } else if (day < dateKey) {
      priorSessions.add(v.sessionHash);
    }
  }
  let returningSessionsToday = 0;
  for (const hash of uniqueToday) {
    if (priorSessions.has(hash)) returningSessionsToday += 1;
  }
  const todayVisits = Math.max(0, Math.floor(state.dailyVisitCounts?.[dateKey] ?? 0));
  const totalVisits = reconcileMonotonicTotal({
    storedLifetime: state.totalVisitsLifetime ?? 0,
    archivedBeforeWindow: state.archivedVisitsBeforeWindow ?? 0,
    dailyVisitCounts: state.dailyVisitCounts
  });
  return {
    onlineNow,
    peakOnlineToday,
    todayVisits,
    uniqueSessionsToday: uniqueToday.size,
    totalVisits,
    screenViewsToday,
    totalScreenViews: Math.max(state.totalScreenViewsLifetime ?? 0, state.visitEvents.length),
    returningSessionsToday,
    dateKey,
    storageScope: IS_SERVERLESS ? "SERVERLESS_EPHEMERAL" : "PERSISTENT_STORE",
    updatedAt: new Date(nowMs).toISOString()
  };
}
function getPublicLiveStats() {
  const state = loadState();
  return computePublicLiveStats(state, Date.now());
}
function getUserNotificationPrefs(userId) {
  const state = loadState();
  return state.notificationPrefs[userId] ?? {
    ...DEFAULT_NOTIFICATION_PREFERENCES
  };
}
function saveUserNotificationPrefs(userId, prefs) {
  const state = loadState();
  const saved = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...prefs,
    quietStartHour: Math.max(0, Math.min(23, Math.floor(prefs.quietStartHour))),
    quietEndHour: Math.max(0, Math.min(23, Math.floor(prefs.quietEndHour))),
    preferredHour: Math.max(0, Math.min(23, Math.floor(prefs.preferredHour))),
    maxDailyAlerts: Math.max(1, Math.min(8, Math.floor(prefs.maxDailyAlerts))),
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  state.notificationPrefs[userId] = saved;
  saveState(state);
  return saved;
}
function getUserNotifications(userId) {
  const state = loadState();
  return state.notifications.filter((n) => n.userId === userId && !n.dismissedAt).slice(0, 60);
}
function syncUserSmartNotifications(userId, options) {
  const state = loadState();
  const birth = state.birthProfiles.find((b) => b.userId === userId) ?? null;
  const batTu = birth ? calculateBatTu(birth) : null;
  const natal = birth ? calculateNatalChart(birth) : null;
  const predictions = state.predictions.filter((p) => p.userId === userId);
  const hasBigFive = Boolean(state.bigFive[userId]);
  const preferences = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...state.notificationPrefs[userId] ?? {}
  };
  const existingDedupeKeys = new Set(
    state.notifications.filter((n) => n.userId === userId).map((n) => n.dedupeKey)
  );
  const candidates = buildPersonalizedNotifications({
    userId,
    localHour: options?.localHour,
    birth,
    batTu,
    natal,
    predictions,
    hasBigFive,
    includeDailyBriefing: true,
    checkedInToday: options?.checkedInToday,
    currentStreak: options?.currentStreak,
    decisionMirrorStatus: options?.decisionMirrorStatus,
    preferences,
    existingDedupeKeys
  });
  const created = candidates.map((c) => ({
    ...c,
    id: crypto3.randomUUID()
  }));
  if (created.length > 0) {
    state.notifications.unshift(...created);
    if (state.notifications.length > 2e3) {
      state.notifications = state.notifications.slice(0, 2e3);
    }
    saveState(state);
  }
  return {
    created,
    notifications: state.notifications.filter((n) => n.userId === userId && !n.dismissedAt).slice(0, 60)
  };
}
function markNotificationRead(userId, notifId) {
  const state = loadState();
  const item = state.notifications.find((n) => n.id === notifId && n.userId === userId);
  if (!item) return null;
  if (!item.readAt) {
    item.readAt = (/* @__PURE__ */ new Date()).toISOString();
    saveState(state);
  }
  return item;
}
function markAllNotificationsRead(userId) {
  const state = loadState();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  let updated = 0;
  for (const n of state.notifications) {
    if (n.userId === userId && !n.readAt && !n.dismissedAt) {
      n.readAt = now;
      updated += 1;
    }
  }
  if (updated > 0) saveState(state);
  return updated;
}
function dismissNotification(userId, notifId) {
  const state = loadState();
  const item = state.notifications.find((n) => n.id === notifId && n.userId === userId);
  if (!item) return false;
  item.dismissedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveState(state);
  return true;
}
function upsertPushSubscription(userId, subscription, userAgent) {
  if (!isValidPushEndpointUrl(subscription.endpoint)) {
    throw new Error("INVALID_PUSH_ENDPOINT");
  }
  const state = loadState();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const existing = state.pushSubscriptions.find(
    (s) => s.userId === userId && s.subscription.endpoint === subscription.endpoint
  );
  if (existing) {
    existing.subscription = subscription;
    existing.updatedAt = now;
    existing.userAgent = userAgent.slice(0, 180);
  } else {
    state.pushSubscriptions.unshift({
      id: crypto3.randomUUID(),
      userId,
      subscription,
      userAgent: userAgent.slice(0, 180),
      createdAt: now,
      updatedAt: now
    });
    const userSubs = state.pushSubscriptions.filter((s) => s.userId === userId);
    if (userSubs.length > 5) {
      const keepIds = new Set(userSubs.slice(0, 5).map((s) => s.id));
      state.pushSubscriptions = state.pushSubscriptions.filter(
        (s) => s.userId !== userId || keepIds.has(s.id)
      );
    }
  }
  const prefs = state.notificationPrefs[userId] ?? {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    updatedAt: now
  };
  prefs.pushEnabled = true;
  prefs.updatedAt = now;
  state.notificationPrefs[userId] = prefs;
  saveState(state);
}
function removePushSubscription(userId, endpoint) {
  const state = loadState();
  if (endpoint) {
    state.pushSubscriptions = state.pushSubscriptions.filter(
      (s) => !(s.userId === userId && s.subscription.endpoint === endpoint)
    );
  } else {
    state.pushSubscriptions = state.pushSubscriptions.filter((s) => s.userId !== userId);
  }
  const stillHas = state.pushSubscriptions.some((s) => s.userId === userId);
  if (!stillHas && state.notificationPrefs[userId]) {
    state.notificationPrefs[userId].pushEnabled = false;
    state.notificationPrefs[userId].updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  }
  saveState(state);
}
function removeExpiredPushSubscription(endpoint) {
  const state = loadState();
  state.pushSubscriptions = state.pushSubscriptions.filter(
    (s) => s.subscription.endpoint !== endpoint
  );
  saveState(state);
}
function getUserPushSubscriptions(userId) {
  const state = loadState();
  return state.pushSubscriptions.filter((s) => s.userId === userId).map((s) => s.subscription);
}
function escapeCsvCell(value) {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}
function getAdminOverview(vapidMode, geminiConfigured) {
  const state = loadState();
  const now = Date.now();
  const dayMs = 864e5;
  const todayStr = getVietnamDateKey(now);
  const active24h = state.users.filter((u) => {
    const t = Date.parse(u.lastActiveAt || u.createdAt);
    return !Number.isNaN(t) && now - t <= dayMs;
  }).length;
  const active7d = state.users.filter((u) => {
    const t = Date.parse(u.lastActiveAt || u.createdAt);
    return !Number.isNaN(t) && now - t <= 7 * dayMs;
  }).length;
  const visits7d = state.visitEvents.filter((v) => {
    const t = Date.parse(v.timestamp);
    return !Number.isNaN(t) && now - t <= 7 * dayMs;
  });
  const dailyMap = /* @__PURE__ */ new Map();
  for (let i = 13; i >= 0; i--) {
    const d = getVietnamDateKey(now - i * dayMs);
    dailyMap.set(d, { screenViews: 0, sessions: /* @__PURE__ */ new Set() });
  }
  const screenCounts = /* @__PURE__ */ new Map();
  const deviceSplit = { mobile: 0, desktop: 0, tablet: 0 };
  const languageSplit = { vi: 0, en: 0 };
  const uniqueTodaySessions = /* @__PURE__ */ new Set();
  const priorSessions = /* @__PURE__ */ new Set();
  let screenViewsToday = 0;
  for (const v of state.visitEvents) {
    const ts = Date.parse(v.timestamp);
    const day = Number.isNaN(ts) ? v.timestamp.slice(0, 10) : getVietnamDateKey(ts);
    if (day === todayStr) {
      screenViewsToday += 1;
      uniqueTodaySessions.add(v.sessionHash);
    } else if (day < todayStr) {
      priorSessions.add(v.sessionHash);
    }
    const bucket = dailyMap.get(day);
    if (bucket) {
      bucket.screenViews += 1;
      bucket.sessions.add(v.sessionHash);
    }
    screenCounts.set(v.screen, (screenCounts.get(v.screen) ?? 0) + 1);
    deviceSplit[v.device] += 1;
    languageSplit[v.lang] += 1;
  }
  let returningSessionsToday = 0;
  for (const hash of uniqueTodaySessions) {
    if (priorSessions.has(hash)) returningSessionsToday += 1;
  }
  const dailyVisits14d = Array.from(dailyMap.entries()).map(([date, info]) => ({
    date,
    visits: Math.max(0, Math.floor(state.dailyVisitCounts?.[date] ?? 0)),
    uniqueSessions: info.sessions.size
  }));
  const topScreens = Array.from(screenCounts.entries()).map(([screen, count]) => ({ screen, count })).sort((a, b) => b.count - a.count).slice(0, 8);
  const uniquePushUsers = new Set(state.pushSubscriptions.map((s) => s.userId)).size;
  const presence = presenceTracker.getOnlineBreakdown(now);
  const peakOnlineToday = Math.max(presence.onlineNow, state.peakOnlineByDate?.[todayStr] ?? 0);
  const todayVisits = Math.max(0, Math.floor(state.dailyVisitCounts?.[todayStr] ?? 0));
  const totalVisits = reconcileMonotonicTotal({
    storedLifetime: state.totalVisitsLifetime ?? 0,
    archivedBeforeWindow: state.archivedVisitsBeforeWindow ?? 0,
    dailyVisitCounts: state.dailyVisitCounts
  });
  const totalScreenViews = Math.max(state.totalScreenViewsLifetime ?? 0, state.visitEvents.length);
  const avgViewsPerVisit = totalVisits > 0 ? Math.round(totalScreenViews / totalVisits * 10) / 10 : 0;
  return {
    generatedAt: new Date(now).toISOString(),
    adminEmail: SYSTEM_ADMIN_EMAIL,
    totals: {
      users: state.users.length,
      verifiedGoogleUsers: state.users.filter((u) => u.authProvider === "google" && u.emailVerified).length,
      activeUsers24h: active24h,
      activeUsers7d: active7d,
      suspendedUsers: state.users.filter((u) => u.status === "suspended").length,
      totalVisits,
      todayVisits,
      uniqueSessions7d: new Set(visits7d.map((v) => v.sessionHash)).size,
      totalScreenViews,
      screenViewsToday,
      avgViewsPerVisit,
      predictionsTotal: state.predictions.length,
      predictionsVerified: state.predictions.filter((p) => Boolean(p.outcome)).length,
      councilSessionsTotal: state.councilSessions.length,
      pushSubscribers: uniquePushUsers,
      notificationsSent: state.notifications.length,
      notificationsRead: state.notifications.filter((n) => Boolean(n.readAt)).length
    },
    livePresence: {
      onlineNow: presence.onlineNow,
      onlineAuthenticated: presence.onlineAuthenticated,
      onlineDevices: presence.onlineDevices,
      onlineScreens: presence.onlineScreens,
      peakOnlineToday,
      uniqueSessionsToday: uniqueTodaySessions.size,
      returningSessionsToday,
      storageScope: IS_SERVERLESS ? "SERVERLESS_EPHEMERAL" : "PERSISTENT_STORE"
    },
    dailyVisits14d,
    topScreens,
    deviceSplit,
    languageSplit,
    recentAudit: state.auditLogs.slice(0, 40),
    vapidMode,
    geminiConfigured
  };
}
function listAdminUsers(search = "", filter = "all") {
  const state = loadState();
  const q = search.trim().toLowerCase();
  const rows = state.users.map((u) => {
    const preds = state.predictions.filter((p) => p.userId === u.id);
    const verifiedCount = preds.filter((p) => Boolean(p.outcome)).length;
    const councilCount = state.councilSessions.filter((c) => c.userId === u.id).length;
    const visitCount = state.visitEvents.filter((v) => v.userId === u.id).length;
    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      role: u.role,
      status: u.status ?? "active",
      authProvider: u.authProvider ?? "password",
      emailVerified: Boolean(u.emailVerified),
      createdAt: u.createdAt,
      lastActiveAt: u.lastActiveAt ?? null,
      hasBirthProfile: state.birthProfiles.some((b) => b.userId === u.id),
      hasBigFive: Boolean(state.bigFive[u.id]),
      predictionCount: preds.length,
      verifiedCount,
      councilCount,
      pushSubscribed: state.pushSubscriptions.some((s) => s.userId === u.id),
      visitCount
    };
  });
  return rows.filter((r) => {
    if (q && !r.email.toLowerCase().includes(q) && !r.fullName.toLowerCase().includes(q)) {
      return false;
    }
    if (filter === "google") return r.authProvider === "google";
    if (filter === "password") return r.authProvider === "password";
    if (filter === "suspended") return r.status === "suspended";
    if (filter === "has-birth") return r.hasBirthProfile;
    if (filter === "push") return r.pushSubscribed;
    return true;
  }).sort((a, b) => Date.parse(b.lastActiveAt || b.createdAt) - Date.parse(a.lastActiveAt || a.createdAt));
}
function setAdminUserStatus(adminId, targetUserId, status) {
  const state = loadState();
  const target = state.users.find((u) => u.id === targetUserId);
  if (!target) return null;
  if (target.email.trim().toLowerCase() === SYSTEM_ADMIN_EMAIL) {
    throw new Error("CANNOT_SUSPEND_ADMIN");
  }
  target.status = status;
  if (status === "suspended") {
    state.sessions = state.sessions.filter((s) => s.userId !== targetUserId);
  }
  logAudit(
    state,
    adminId,
    status === "suspended" ? "ADMIN_SUSPENDED_USER" : "ADMIN_REACTIVATED_USER",
    "user",
    targetUserId,
    `${status === "suspended" ? "T\u1EA1m kh\xF3a" : "M\u1EDF kh\xF3a"} t\xE0i kho\u1EA3n ${target.email}.`
  );
  saveState(state);
  return listAdminUsers("", "all").find((r) => r.id === targetUserId) ?? null;
}
function createAdminBroadcast(params) {
  const state = loadState();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const batchKey = `admin-msg:${Date.now()}`;
  const recipients = state.users.filter((u) => {
    if (u.status === "suspended") return false;
    const prefs = state.notificationPrefs[u.id] ?? DEFAULT_NOTIFICATION_PREFERENCES;
    if (params.audience !== "single" && !prefs.adminAnnouncements) return false;
    if (params.audience === "single") return u.id === params.targetUserId;
    if (params.audience === "pending_predictions") {
      return state.predictions.some((p) => p.userId === u.id && !p.outcome);
    }
    if (params.audience === "missing_birth") {
      return !state.birthProfiles.some((b) => b.userId === u.id);
    }
    if (params.audience === "push_only") {
      return state.pushSubscriptions.some((s) => s.userId === u.id);
    }
    return true;
  });
  const created = [];
  const pushTargets = [];
  for (const u of recipients) {
    const item = {
      id: crypto3.randomUUID(),
      userId: u.id,
      category: "admin_message",
      priority: params.priority,
      titleVi: params.titleVi.trim(),
      titleEn: params.titleEn?.trim() || params.titleVi.trim(),
      bodyVi: params.bodyVi.trim(),
      bodyEn: params.bodyEn?.trim() || params.bodyVi.trim(),
      targetScreen: params.targetScreen,
      dedupeKey: `${batchKey}:${u.id}`,
      createdAt: now,
      readAt: null,
      dismissedAt: null,
      senderRole: "admin"
    };
    created.push(item);
    const subs = state.pushSubscriptions.filter((s) => s.userId === u.id);
    for (const sub of subs) {
      pushTargets.push({
        userId: u.id,
        subscription: sub.subscription,
        title: u.preferredLanguage === "en" ? item.titleEn : item.titleVi,
        body: u.preferredLanguage === "en" ? item.bodyEn : item.bodyVi,
        tag: batchKey,
        targetScreen: item.targetScreen
      });
    }
  }
  if (created.length > 0) {
    state.notifications.unshift(...created);
    if (state.notifications.length > 2e3) {
      state.notifications = state.notifications.slice(0, 2e3);
    }
  }
  logAudit(
    state,
    params.adminId,
    "ADMIN_SENT_NOTIFICATION",
    "notification",
    batchKey,
    `G\u1EEDi th\xF4ng b\xE1o "${params.titleVi.slice(0, 60)}" t\u1EDBi ${created.length} ng\u01B0\u1EDDi d\xF9ng (${params.audience}).`
  );
  saveState(state);
  return { count: created.length, pushTargets };
}
function getAdminAuditLogs(limit = 100) {
  const state = loadState();
  return state.auditLogs.slice(0, Math.max(10, Math.min(300, limit)));
}

// server/pushService.ts
import * as webPush from "web-push";
var vapidConfig = null;
var DEFAULT_VAPID_SUBJECT = "mailto:prof.toan@gmail.com";
function normalizeVapidSubject(raw) {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return DEFAULT_VAPID_SUBJECT;
  if (trimmed.startsWith("mailto:") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return `mailto:${trimmed}`;
  }
  return DEFAULT_VAPID_SUBJECT;
}
function ensureVapid() {
  if (vapidConfig) return vapidConfig;
  const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = normalizeVapidSubject(process.env.VAPID_SUBJECT);
  if (envPub && envPriv) {
    vapidConfig = { publicKey: envPub, privateKey: envPriv, subject, mode: "env" };
  } else {
    const generated = webPush.generateVAPIDKeys();
    vapidConfig = {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey,
      subject,
      mode: "ephemeral"
    };
  }
  webPush.setVapidDetails(vapidConfig.subject, vapidConfig.publicKey, vapidConfig.privateKey);
  return vapidConfig;
}
function getVapidPublicInfo() {
  const cfg = ensureVapid();
  return { publicKey: cfg.publicKey, mode: cfg.mode };
}
async function sendWebPushMessage(subscription, payload) {
  if (!isValidPushEndpointUrl(subscription.endpoint)) {
    return { ok: false, error: "INVALID_ENDPOINT" };
  }
  ensureVapid();
  try {
    await webPush.sendNotification(
      {
        endpoint: subscription.endpoint,
        expirationTime: subscription.expirationTime ?? null,
        keys: {
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth
        }
      },
      JSON.stringify({
        title: payload.title.slice(0, 120),
        body: payload.body.slice(0, 320),
        tag: payload.tag.slice(0, 80),
        targetScreen: payload.targetScreen
      }),
      { TTL: 86400 }
    );
    return { ok: true };
  } catch (err) {
    const statusCode = err.statusCode;
    if (statusCode === 404 || statusCode === 410) {
      return { ok: false, expired: true, error: `HTTP_${statusCode}` };
    }
    return { ok: false, error: err.message || "PUSH_FAILED" };
  }
}

// server/aiGateway.ts
import crypto5 from "crypto";
import { z } from "zod";

// src/lib/calculations/tuvi.ts
var PALACE_NAMES = [
  "M\u1EC7nh",
  "Ph\u1EE5 M\u1EABu",
  "Ph\xFAc \u0110\u1EE9c",
  "\u0110i\u1EC1n Tr\u1EA1ch",
  "Quan L\u1ED9c",
  "N\xF4 B\u1ED9c",
  "Thi\xEAn Di",
  "T\u1EADt \xC1ch",
  "T\xE0i B\u1EA1ch",
  "T\u1EED T\u1EE9c",
  "Phu Th\xEA",
  "Huynh \u0110\u1EC7"
];
var BRANCH_ELEMENTS = {
  0: "Th\u1EE7y",
  // Tý
  1: "Th\u1ED5",
  // Sửu
  2: "M\u1ED9c",
  // Dần
  3: "M\u1ED9c",
  // Mão
  4: "Th\u1ED5",
  // Thìn
  5: "H\u1ECFa",
  // Tỵ
  6: "H\u1ECFa",
  // Ngọ
  7: "Th\u1ED5",
  // Mùi
  8: "Kim",
  // Thân
  9: "Kim",
  // Dậu
  10: "Th\u1ED5",
  // Tuất
  11: "Th\u1EE7y"
  // Hợi
};
var BRIGHTNESS_LABELS = {
  M: "Mi\u1EBFu \u0111\u1ECBa",
  V: "V\u01B0\u1EE3ng \u0111\u1ECBa",
  \u0110: "\u0110\u1EAFc \u0111\u1ECBa",
  B: "B\xECnh h\xF2a",
  H: "H\xE3m \u0111\u1ECBa"
};
var MAIN_STAR_BRIGHTNESS = {
  //                Tý   Sửu  Dần  Mão  Thìn Tỵ   Ngọ  Mùi  Thân Dậu  Tuất Hợi
  "T\u1EED Vi": ["B", "\u0110", "M", "B", "V", "M", "M", "\u0110", "M", "B", "V", "B"],
  "Thi\xEAn C\u01A1": ["\u0110", "\u0110", "H", "M", "M", "V", "\u0110", "\u0110", "V", "M", "M", "H"],
  "Th\xE1i D\u01B0\u01A1ng": ["H", "\u0110", "V", "V", "V", "M", "M", "\u0110", "H", "H", "H", "H"],
  "V\u0169 Kh\xFAc": ["V", "M", "V", "\u0110", "M", "H", "V", "M", "V", "\u0110", "M", "H"],
  "Thi\xEAn \u0110\u1ED3ng": ["V", "H", "M", "\u0110", "H", "\u0110", "H", "H", "M", "H", "H", "\u0110"],
  "Li\xEAm Trinh": ["V", "\u0110", "V", "H", "M", "H", "V", "\u0110", "V", "H", "M", "H"],
  "Thi\xEAn Ph\u1EE7": ["M", "B", "M", "B", "V", "\u0110", "M", "\u0110", "M", "B", "V", "\u0110"],
  "Th\xE1i \xC2m": ["V", "\u0110", "H", "H", "H", "H", "H", "\u0110", "V", "M", "M", "M"],
  "Tham Lang": ["H", "M", "\u0110", "H", "V", "H", "H", "M", "\u0110", "H", "V", "H"],
  "C\u1EF1 M\xF4n": ["V", "H", "V", "M", "H", "H", "V", "H", "\u0110", "M", "H", "\u0110"],
  "Thi\xEAn T\u01B0\u1EDBng": ["V", "\u0110", "M", "H", "V", "\u0110", "V", "\u0110", "M", "H", "V", "\u0110"],
  "Thi\xEAn L\u01B0\u01A1ng": ["V", "\u0110", "V", "V", "M", "H", "M", "\u0110", "V", "H", "M", "H"],
  "Th\u1EA5t S\xE1t": ["M", "\u0110", "M", "H", "H", "V", "M", "\u0110", "M", "H", "H", "V"],
  "Ph\xE1 Qu\xE2n": ["M", "V", "H", "H", "\u0110", "H", "M", "V", "H", "H", "\u0110", "H"]
};
var NAP_AM_ELEMENT_TO_CUC = {
  Th\u1EE7y: { name: "Th\u1EE7y Nh\u1ECB C\u1EE5c", num: 2 },
  M\u1ED9c: { name: "M\u1ED9c Tam C\u1EE5c", num: 3 },
  Kim: { name: "Kim T\u1EE9 C\u1EE5c", num: 4 },
  Th\u1ED5: { name: "Th\u1ED5 Ng\u0169 C\u1EE5c", num: 5 },
  H\u1ECFa: { name: "H\u1ECFa L\u1EE5c C\u1EE5c", num: 6 }
};
function getCucFromMenhCanChi(menhStem, menhBranch) {
  const napAm = getNapAm(menhStem, menhBranch);
  const tokens = napAm.trim().split(/\s+/);
  const element = tokens[tokens.length - 1] ?? "Th\u1EE7y";
  return NAP_AM_ELEMENT_TO_CUC[element] ?? { name: "Th\u1EE7y Nh\u1ECB C\u1EE5c", num: 2 };
}
var TU_HOA_TABLE = {
  0: ["Li\xEAm Trinh", "Ph\xE1 Qu\xE2n", "V\u0169 Kh\xFAc", "Th\xE1i D\u01B0\u01A1ng"],
  // Giáp
  1: ["Thi\xEAn C\u01A1", "Thi\xEAn L\u01B0\u01A1ng", "T\u1EED Vi", "Th\xE1i \xC2m"],
  // Ất
  2: ["Thi\xEAn \u0110\u1ED3ng", "Thi\xEAn C\u01A1", "V\u0103n X\u01B0\u01A1ng", "Li\xEAm Trinh"],
  // Bính
  3: ["Th\xE1i \xC2m", "Thi\xEAn \u0110\u1ED3ng", "Thi\xEAn C\u01A1", "C\u1EF1 M\xF4n"],
  // Đinh
  4: ["Tham Lang", "Th\xE1i \xC2m", "H\u1EEFu B\u1EADt", "Thi\xEAn C\u01A1"],
  // Mậu
  5: ["V\u0169 Kh\xFAc", "Tham Lang", "Thi\xEAn L\u01B0\u01A1ng", "V\u0103n Kh\xFAc"],
  // Kỷ
  6: ["Th\xE1i D\u01B0\u01A1ng", "V\u0169 Kh\xFAc", "Th\xE1i \xC2m", "Thi\xEAn \u0110\u1ED3ng"],
  // Canh
  7: ["C\u1EF1 M\xF4n", "Th\xE1i D\u01B0\u01A1ng", "V\u0103n Kh\xFAc", "V\u0103n X\u01B0\u01A1ng"],
  // Tân
  8: ["Thi\xEAn L\u01B0\u01A1ng", "T\u1EED Vi", "T\u1EA3 Ph\xF9", "V\u0169 Kh\xFAc"],
  // Nhâm
  9: ["Ph\xE1 Qu\xE2n", "C\u1EF1 M\xF4n", "Th\xE1i \xC2m", "Tham Lang"]
  // Quý
};
var PALACE_THEMES = {
  "M\u1EC7nh": "Bi\u1EC3u t\u01B0\u1EE3ng khuynh h\u01B0\u1EDBng c\u1ED1t l\xF5i, c\xE1ch nh\xECn nh\u1EADn b\u1EA3n th\xE2n v\xE0 phong c\xE1ch h\xE0nh \u0111\u1ED9ng.",
  "Ph\u1EE5 M\u1EABu": "G\xF3c nh\xECn bi\u1EC3u t\u01B0\u1EE3ng v\u1EC1 n\u1EC1n t\u1EA3ng gia \u0111\xECnh, ng\u01B0\u1EDDi h\u01B0\u1EDBng d\u1EABn v\xE0 b\u1ED1i c\u1EA3nh gi\xE1o d\u1EE5c.",
  "Ph\xFAc \u0110\u1EE9c": "\u0110\u1EDDi s\u1ED1ng tinh th\u1EA7n, n\u1ED9i l\u1EF1c ph\u1EE5c h\u1ED3i v\xE0 gi\xE1 tr\u1ECB truy\u1EC1n th\u1ED1ng.",
  "\u0110i\u1EC1n Tr\u1EA1ch": "Kh\xF4ng gian s\u1ED1ng, s\u1EF1 \u1ED5n \u0111\u1ECBnh v\u1EADt ch\u1EA5t v\xE0 m\xF4i tr\u01B0\u1EDDng sinh ho\u1EA1t.",
  "Quan L\u1ED9c": "\u0110\u1ECBnh h\u01B0\u1EDBng s\u1EF1 nghi\u1EC7p, vai tr\xF2 c\xF4ng vi\u1EC7c v\xE0 phong c\xE1ch th\u1EF1c thi m\u1EE5c ti\xEAu.",
  "N\xF4 B\u1ED9c": "M\u1EA1ng l\u01B0\u1EDBi \u0111\u1ED3ng h\xE0nh, c\u1ED9ng s\u1EF1 v\xE0 c\xE1ch x\xE2y d\u1EF1ng ranh gi\u1EDBi x\xE3 h\u1ED9i.",
  "Thi\xEAn Di": "C\xE1ch t\u01B0\u01A1ng t\xE1c v\u1EDBi m\xF4i tr\u01B0\u1EDDng b\xEAn ngo\xE0i, th\xEDch \u1EE9ng khi di chuy\u1EC3n ho\u1EB7c \u0111\u1ED5i m\u1EDBi.",
  "T\u1EADt \xC1ch": "L\u01B0u \xFD c\xE2n b\u1EB1ng nh\u1ECBp s\u1ED1ng v\xE0 ph\u1EE5c h\u1ED3i n\u0103ng l\u01B0\u1EE3ng (kh\xF4ng thay th\u1EBF ch\u1EA9n \u0111o\xE1n y khoa).",
  "T\xE0i B\u1EA1ch": "T\u01B0 duy qu\u1EA3n tr\u1ECB ngu\u1ED3n l\u1EF1c, t\xEDch l\u0169y v\xE0 th\xE1i \u0111\u1ED9 tr\u01B0\u1EDBc c\u01A1 h\u1ED9i t\xE0i ch\xEDnh.",
  "T\u1EED T\u1EE9c": "T\u01B0 duy nu\xF4i d\u01B0\u1EE1ng, truy\u1EC1n th\u1EEBa tri th\u1EE9c v\xE0 s\xE1ng t\u1EA1o th\u1EBF h\u1EC7 m\u1EDBi.",
  "Phu Th\xEA": "C\xE1ch giao ti\u1EBFp, \u0111\u1ED3ng h\xE0nh v\xE0 duy tr\xEC cam k\u1EBFt trong quan h\u1EC7 th\xE2n thi\u1EBFt.",
  "Huynh \u0110\u1EC7": "M\u1ED1i li\xEAn k\u1EBFt ngang h\xE0ng v\u1EDBi anh ch\u1ECB em v\xE0 b\u1EA1n b\xE8 \u0111\u1ED3ng trang l\u1EE9a."
};
var THAI_TUE_RING = [
  { name: "Th\xE1i Tu\u1EBF", nature: "Trung t\xEDnh", note: "Tr\u1ECDng t\xE2m n\u0103ng l\u01B0\u1EE3ng c\u1EE7a n\u0103m sinh, t\xEDnh ch\xEDnh danh v\xE0 nguy\xEAn t\u1EAFc." },
  { name: "Thi\u1EBFu D\u01B0\u01A1ng", nature: "C\xE1t", note: "S\xE1ng su\u1ED1t, linh ho\u1EA1t v\xE0 c\xF3 tinh th\u1EA7n ti\u1EBFn th\u1EE7." },
  { name: "Tang M\xF4n", nature: "C\u1EA7n l\u01B0u \xFD", note: "D\u1EC5 suy t\u01B0, lo l\u1EAFng; n\xEAn gi\u1EEF nh\u1ECBp ngh\u1EC9 ng\u01A1i v\xE0 chia s\u1EBB." },
  { name: "Thi\u1EBFu \xC2m", nature: "C\xE1t", note: "\xD4n h\xF2a, bao dung v\xE0 d\u1EC5 t\u1EA1o thi\u1EC7n c\u1EA3m." },
  { name: "Quan Ph\xF9", nature: "C\u1EA7n l\u01B0u \xFD", note: "Ch\xFA tr\u1ECDng gi\u1EA5y t\u1EDD, quy \u0111\u1ECBnh v\xE0 tr\xE1nh tranh lu\u1EADn c\u1EA3m t\xEDnh." },
  { name: "T\u1EED Ph\xF9", nature: "C\u1EA7n l\u01B0u \xFD", note: "Nh\u1EAFc nh\u1EDF qu\u1EA3n tr\u1ECB k\u1EF3 v\u1ECDng v\xE0 gi\u1EEF s\u1EE9c b\u1EC1n t\xE2m l\xFD." },
  { name: "Tu\u1EBF Ph\xE1", nature: "C\u1EA7n l\u01B0u \xFD", note: "Tinh th\u1EA7n \u0111\u1ED5i m\u1EDBi m\u1EA1nh, d\u1EC5 va ch\u1EA1m n\u1EBFp c\u0169 n\u1EBFu thi\u1EBFu kh\xE9o l\xE9o." },
  { name: "Long \u0110\u1EE9c", nature: "C\xE1t", note: "\u0110\u1EE9c \u0111\u1ED9, gi\u1EA3i h\xF2a v\xE0 g\u1EB7p s\u1EF1 n\xE2ng \u0111\u1EE1 m\u1EC1m d\u1EBBo." },
  { name: "B\u1EA1ch H\u1ED5", nature: "C\u1EA7n l\u01B0u \xFD", note: "\xDD ch\xED ki\xEAn c\u01B0\u1EDDng, ngh\u1ECB l\u1EF1c cao; c\u1EA7n tr\xE1nh qu\xE1 t\u1EA3i." },
  { name: "Ph\xFAc \u0110\u1EE9c", nature: "C\xE1t", note: "L\u1EA1c quan, h\u01B0\u1EDBng thi\u1EC7n v\xE0 d\u1EC5 h\u1ED3i ph\u1EE5c tinh th\u1EA7n." },
  { name: "\u0110i\u1EBFu Kh\xE1ch", nature: "C\u1EA7n l\u01B0u \xFD", note: "Nh\u1EAFc gi\u1EEF l\u1EDDi n\xF3i chu\u1EA9n m\u1EF1c v\xE0 ch\u0103m s\xF3c kh\xF4ng gian s\u1ED1ng." },
  { name: "Tr\u1EF1c Ph\xF9", nature: "Trung t\xEDnh", note: "Th\u1EB3ng th\u1EAFn, trung th\u1EF1c v\xE0 chu\u1ED9ng s\u1EF1 minh b\u1EA1ch." }
];
var TRIET_BY_STEM = {
  0: [8, 9],
  5: [8, 9],
  // Giáp Kỷ -> Thân Dậu
  1: [6, 7],
  6: [6, 7],
  // Ất Canh -> Ngọ Mùi
  2: [4, 5],
  7: [4, 5],
  // Bính Tân -> Thìn Tỵ
  3: [2, 3],
  8: [2, 3],
  // Đinh Nhâm -> Dần Mão
  4: [0, 1],
  9: [0, 1]
  // Mậu Quý -> Tý Sửu
};
function findTuViBranch(lunarDay, cuc) {
  let add = 0;
  let total = lunarDay;
  while (total % cuc !== 0) {
    total += 1;
    add += 1;
  }
  const quotient = total / cuc;
  const baseIdx = (2 + quotient - 1) % 12;
  if (add === 0) return baseIdx;
  return add % 2 === 0 ? (baseIdx + add) % 12 : (baseIdx - add + 12) % 12;
}
function getHoaLinhStarts(yearBranch) {
  if ([2, 6, 10].includes(yearBranch)) return [1, 3];
  if ([8, 0, 4].includes(yearBranch)) return [2, 10];
  if ([5, 9, 1].includes(yearBranch)) return [3, 10];
  return [9, 10];
}
function getTieuHanStart(yearBranch) {
  if ([2, 6, 10].includes(yearBranch)) return 4;
  if ([8, 0, 4].includes(yearBranch)) return 10;
  if ([5, 9, 1].includes(yearBranch)) return 7;
  return 1;
}
function getCoQuaBranches(yearBranch) {
  if ([11, 0, 1].includes(yearBranch)) return [2, 10];
  if ([2, 3, 4].includes(yearBranch)) return [5, 1];
  if ([5, 6, 7].includes(yearBranch)) return [8, 4];
  return [11, 7];
}
function detectClassicalPatterns(palaces, menhBranch) {
  const patterns = [];
  const tptcIdx = [menhBranch, (menhBranch + 4) % 12, (menhBranch + 8) % 12, (menhBranch + 6) % 12];
  const tptcMain = /* @__PURE__ */ new Set();
  const tptcAll = /* @__PURE__ */ new Set();
  for (const idx of tptcIdx) {
    for (const s of palaces[idx].stars) {
      tptcAll.add(s.name);
      if (s.group === "Ch\xEDnh tinh") tptcMain.add(s.name);
    }
  }
  const menhPal = palaces[menhBranch];
  const menhMain = menhPal.stars.filter((s) => s.group === "Ch\xEDnh tinh").map((s) => s.name);
  if (menhMain.length === 0) {
    patterns.push({
      name: "M\u1EC7nh V\xF4 Ch\xEDnh Di\u1EC7u",
      category: "C\u1EA5u tr\xFAc",
      palaces: ["M\u1EC7nh", "Thi\xEAn Di"],
      summary: "Cung M\u1EC7nh kh\xF4ng c\xF3 ch\xEDnh tinh \u0111\xF3ng tr\u1EF1c ti\u1EBFp \u2014 mang t\xEDnh linh ho\u1EA1t th\xEDch \u1EE9ng cao, n\xEAn tham chi\u1EBFu sao \u0111\u1ED1i cung Thi\xEAn Di v\xE0 v\xF2ng \u0110\u1EA1i V\u1EADn."
    });
  }
  if (["T\u1EED Vi", "Thi\xEAn Ph\u1EE7", "V\u0169 Kh\xFAc", "Thi\xEAn T\u01B0\u1EDBng"].filter((s) => tptcMain.has(s)).length >= 3) {
    patterns.push({
      name: "T\u1EED Ph\u1EE7 V\u0169 T\u01B0\u1EDBng",
      category: "C\xE1t c\xE1ch",
      palaces: ["M\u1EC7nh", "Quan L\u1ED9c", "T\xE0i B\u1EA1ch"],
      summary: "C\u1EA5u tr\xFAc bi\u1EC3u t\u01B0\u1EE3ng cho n\u0103ng l\u1EF1c qu\u1EA3n tr\u1ECB, t\xEDnh t\u1ED5 ch\u1EE9c, uy t\xEDn v\xE0 kh\u1EA3 n\u0103ng x\xE2y d\u1EF1ng h\u1EC7 th\u1ED1ng b\u1EC1n v\u1EEFng."
    });
  }
  if (["Th\u1EA5t S\xE1t", "Ph\xE1 Qu\xE2n", "Tham Lang"].filter((s) => tptcMain.has(s)).length >= 2 && menhMain.some((m) => ["Th\u1EA5t S\xE1t", "Ph\xE1 Qu\xE2n", "Tham Lang"].includes(m))) {
    patterns.push({
      name: "S\xE1t Ph\xE1 Tham",
      category: "C\u1EA5u tr\xFAc",
      palaces: ["M\u1EC7nh", "Quan L\u1ED9c", "T\xE0i B\u1EA1ch"],
      summary: "Kh\xED ch\u1EA5t ti\xEAn phong, \u01B0a \u0111\u1ED5i m\u1EDBi v\xE0 th\xEDch nghi t\u1ED1t v\u1EDBi bi\u1EBFn \u0111\u1ED9ng; ph\xE1t huy m\u1EA1nh khi c\xF3 k\u1EF7 lu\u1EADt qu\u1EA3n tr\u1ECB r\u1EE7i ro r\xF5 r\xE0ng."
    });
  }
  if (["Thi\xEAn C\u01A1", "Th\xE1i \xC2m", "Thi\xEAn \u0110\u1ED3ng", "Thi\xEAn L\u01B0\u01A1ng"].filter((s) => tptcMain.has(s)).length >= 3) {
    patterns.push({
      name: "C\u01A1 Nguy\u1EC7t \u0110\u1ED3ng L\u01B0\u01A1ng",
      category: "C\xE1t c\xE1ch",
      palaces: ["M\u1EC7nh", "Quan L\u1ED9c", "T\xE0i B\u1EA1ch"],
      summary: "C\u1EA5u tr\xFAc t\u01B0\u1EE3ng tr\u01B0ng cho t\u01B0 duy chi\u1EBFn l\u01B0\u1EE3c, chuy\xEAn m\xF4n s\xE2u, c\u1ED1 v\u1EA5n v\xE0 ph\xE1t tri\u1EC3n \u1ED5n \u0111\u1ECBnh theo chi\u1EC1u d\xE0i th\u1EDDi gian."
    });
  }
  if (tptcMain.has("C\u1EF1 M\xF4n") && tptcMain.has("Th\xE1i D\u01B0\u01A1ng")) {
    patterns.push({
      name: "C\u1EF1 Nh\u1EADt \u0110\u1ED3ng L\xE2m / H\u1ED9i Chi\u1EBFu",
      category: "C\xE1t c\xE1ch",
      palaces: ["M\u1EC7nh", "Thi\xEAn Di"],
      summary: "Bi\u1EC3u t\u01B0\u1EE3ng n\u0103ng l\u1EF1c ng\xF4n ng\u1EEF, ph\u1EA3n bi\u1EC7n minh b\u1EA1ch v\xE0 kh\u1EA3 n\u0103ng tr\xECnh b\xE0y, truy\u1EC1n \u0111\u1EA1t tr\u01B0\u1EDBc t\u1EADp th\u1EC3."
    });
  }
  if (tptcAll.has("L\u1ED9c T\u1ED3n") && tptcAll.has("H\xF3a L\u1ED9c")) {
    patterns.push({
      name: "Song L\u1ED9c Tri\u1EC1u Vi\xEAn",
      category: "C\xE1t c\xE1ch",
      palaces: ["Tam Ph\u01B0\u01A1ng M\u1EC7nh"],
      summary: "L\u1ED9c T\u1ED3n v\xE0 H\xF3a L\u1ED9c c\xF9ng h\u1ED9i chi\u1EBFu \u2014 bi\u1EC3u t\u01B0\u1EE3ng t\u01B0 duy t\xEDch l\u0169y, nh\u1EA1y b\xE9n c\u01A1 h\u1ED9i v\xE0 tr\xE2n tr\u1ECDng gi\xE1 tr\u1ECB th\u1EF1c ch\u1EA5t."
    });
  }
  if (tptcAll.has("L\u1ED9c T\u1ED3n") && tptcAll.has("Thi\xEAn M\xE3")) {
    patterns.push({
      name: "L\u1ED9c M\xE3 Giao Tr\xEC",
      category: "C\xE1t c\xE1ch",
      palaces: ["Tam Ph\u01B0\u01A1ng M\u1EC7nh"],
      summary: "G\u1EAFn v\u1EDBi tinh th\u1EA7n ch\u1EE7 \u0111\u1ED9ng d\u1ECBch chuy\u1EC3n, m\u1EDF r\u1ED9ng c\u01A1 h\u1ED9i th\xF4ng qua h\u1ECDc h\u1ECFi v\xE0 h\u1EE3p t\xE1c \u0111a v\xF9ng."
    });
  }
  if (tptcAll.has("V\u0103n X\u01B0\u01A1ng") && tptcAll.has("V\u0103n Kh\xFAc")) {
    patterns.push({
      name: "X\u01B0\u01A1ng Kh\xFAc H\u1ED9i Chi\u1EBFu",
      category: "C\xE1t c\xE1ch",
      palaces: ["Tam Ph\u01B0\u01A1ng M\u1EC7nh"],
      summary: "H\u1ED7 tr\u1EE3 t\u01B0 duy h\u1ECDc thu\u1EADt, kh\u1EA3 n\u0103ng th\u1EA9m m\u1EF9 v\xE0 vi\u1EBFt l\xE1ch truy\u1EC1n c\u1EA3m h\u1EE9ng."
    });
  }
  if (tptcAll.has("\u0110\u1ECBa Kh\xF4ng") && tptcAll.has("\u0110\u1ECBa Ki\u1EBFp")) {
    patterns.push({
      name: "Kh\xF4ng Ki\u1EBFp H\u1ED9i Tam Ph\u01B0\u01A1ng",
      category: "C\u1EA7n l\u01B0u \xFD",
      palaces: ["Tam Ph\u01B0\u01A1ng M\u1EC7nh"],
      summary: "T\u01B0 duy \u0111\u1ED9t ph\xE1 kh\xE1c l\u1ED1i m\xF2n nh\u01B0ng d\u1EC5 bi\u1EBFn \u0111\u1ED9ng b\u1EA5t ng\u1EDD \u2014 n\xEAn lu\xF4n c\xF3 ph\u01B0\u01A1ng \xE1n d\u1EF1 ph\xF2ng th\u1EF1c t\u1EBF."
    });
  }
  if (tptcMain.has("Tham Lang") && (tptcAll.has("H\u1ECFa Tinh") || tptcAll.has("Linh Tinh"))) {
    patterns.push({
      name: "H\u1ECFa/Linh Tham T\u01B0\u01A1ng H\u1ED9i",
      category: "C\u1EA5u tr\xFAc",
      palaces: ["Tam Ph\u01B0\u01A1ng M\u1EC7nh"],
      summary: "N\u0103ng l\u01B0\u1EE3ng h\xE0nh \u0111\u1ED9ng nhanh v\xE0 b\u1EE9t ph\xE1 m\u1EA1nh m\u1EBD \u2014 c\u1EA7n neo gi\u1EEF m\u1EE5c ti\xEAu d\xE0i h\u1EA1n \u0111\u1EC3 b\u1EC1n v\u1EEFng."
    });
  }
  return patterns;
}
function calculateTuVi(profile, referenceYear = (/* @__PURE__ */ new Date()).getFullYear()) {
  const tz = profile.timezoneOffsetHours ?? 7;
  const lunar = profile.inputType === "solar" ? convertSolarToLunar(profile.day, profile.month, profile.year, tz) : {
    day: profile.day,
    month: profile.month,
    year: profile.year,
    isLeap: Boolean(profile.isLunarLeapMonth),
    jd: 0
  };
  if (profile.inputType === "lunar") {
    const s = convertLunarToSolar(lunar.day, lunar.month, lunar.year, lunar.isLeap, tz);
    lunar.jd = convertSolarToLunar(s.day, s.month, s.year, tz).jd;
  }
  const yearSB = getYearStemBranchByLunar(lunar.year);
  const hourBranch = getHourBranchIndex(profile.hour);
  const menhBranch = (2 + (lunar.month - 1) - hourBranch + 24) % 12;
  const thanBranch = (2 + (lunar.month - 1) + hourBranch) % 12;
  const firstMonthStem = (yearSB.stem % 5 * 2 + 2) % 10;
  const menhOffsetFromDan = (menhBranch - 2 + 12) % 12;
  const menhStem = (firstMonthStem + menhOffsetFromDan) % 10;
  const cucInfo = getCucFromMenhCanChi(menhStem, menhBranch);
  const tuViBranch = findTuViBranch(lunar.day, cucInfo.num);
  const thienPhuBranch = (4 - tuViBranch + 12) % 12;
  const isYangYear = yearSB.stem % 2 === 0;
  const isClockwise = profile.genderConvention === "male" && isYangYear || profile.genderConvention === "female" && !isYangYear;
  const dir = isClockwise ? 1 : -1;
  const giapStart = (yearSB.branch - yearSB.stem + 12) % 12;
  const tuanIdx = [(giapStart + 10) % 12, (giapStart + 11) % 12];
  const trietIdx = TRIET_BY_STEM[yearSB.stem] ?? [8, 9];
  const ageVirtual = Math.max(1, referenceYear - lunar.year + 1);
  const refYearSB = getYearStemBranchByLunar(referenceYear);
  const annualBranchIdx = refYearSB.branch;
  const tieuHanStart = getTieuHanStart(yearSB.branch);
  const tieuHanIdx = profile.genderConvention === "male" ? (tieuHanStart + ageVirtual - 1) % 12 : ((tieuHanStart - (ageVirtual - 1)) % 12 + 12) % 12;
  const TRANG_SINH_STAGES = [
    "Tr\xE0ng Sinh",
    "M\u1ED9c D\u1EE5c",
    "Quan \u0110\u1EDBi",
    "L\xE2m Quan",
    "\u0110\u1EBF V\u01B0\u1EE3ng",
    "Suy",
    "B\u1EC7nh",
    "T\u1EED",
    "M\u1ED9",
    "Tuy\u1EC7t",
    "Thai",
    "D\u01B0\u1EE1ng"
  ];
  const TRANG_SINH_START = {
    2: 8,
    5: 8,
    3: 11,
    4: 5,
    6: 2
  };
  const tsStart = TRANG_SINH_START[cucInfo.num] ?? 8;
  const palaces = Array.from({ length: 12 }, (_, b) => {
    const palaceIdx = (b - menhBranch + 12) % 12;
    const stepsFromMenh = ((b - menhBranch) * dir + 24) % 12;
    const tsOffset = ((b - tsStart) * dir + 24) % 12;
    const stemOffsetFromDan = (b - 2 + 12) % 12;
    const palaceStem = (firstMonthStem + stemOffsetFromDan) % 10;
    const majorLimitStartAge = cucInfo.num + stepsFromMenh * 10;
    const isCurrentMajorLimit = ageVirtual >= majorLimitStartAge && ageVirtual <= majorLimitStartAge + 9;
    return {
      branchIdx: b,
      branchName: EARTHLY_BRANCHES[b],
      palaceCanChi: `${HEAVENLY_STEMS[palaceStem]} ${EARTHLY_BRANCHES[b]}`,
      element: BRANCH_ELEMENTS[b] ?? "Th\u1ED5",
      palaceName: PALACE_NAMES[palaceIdx],
      isMenh: b === menhBranch,
      isThan: b === thanBranch,
      hasTuan: tuanIdx.includes(b),
      hasTriet: trietIdx.includes(b),
      isCurrentMajorLimit,
      isAnnualLimit: b === annualBranchIdx,
      isTieuHan: b === tieuHanIdx,
      majorLimitStartAge,
      trangSinhStage: TRANG_SINH_STAGES[tsOffset],
      stars: [],
      themeSummary: PALACE_THEMES[PALACE_NAMES[palaceIdx]] ?? ""
    };
  });
  const addStar = (branch, star) => {
    const idx = (branch % 12 + 12) % 12;
    const table = MAIN_STAR_BRIGHTNESS[star.name];
    if (table && star.group === "Ch\xEDnh tinh") {
      const code = table[idx];
      palaces[idx].stars.push({
        ...star,
        brightness: code,
        brightnessLabel: BRIGHTNESS_LABELS[code]
      });
      return;
    }
    palaces[idx].stars.push(star);
  };
  addStar(tuViBranch, { name: "T\u1EED Vi", group: "Ch\xEDnh tinh", nature: "C\xE1t", note: "Sao trung t\xE2m t\u01B0\u1EE3ng tr\u01B0ng cho t\u1ED5 ch\u1EE9c, tr\xE1ch nhi\u1EC7m v\xE0 \u0111\u1ECBnh h\u01B0\u1EDBng." });
  addStar(tuViBranch - 1, { name: "Thi\xEAn C\u01A1", group: "Ch\xEDnh tinh", nature: "C\xE1t", note: "T\u01B0 duy linh ho\u1EA1t, ph\xE2n t\xEDch v\xE0 th\xEDch \u1EE9ng." });
  addStar(tuViBranch - 3, { name: "Th\xE1i D\u01B0\u01A1ng", group: "Ch\xEDnh tinh", nature: "C\xE1t", note: "T\xEDnh ch\u1EE7 \u0111\u1ED9ng, minh b\u1EA1ch v\xE0 h\u01B0\u1EDBng ngo\u1EA1i." });
  addStar(tuViBranch - 4, { name: "V\u0169 Kh\xFAc", group: "Ch\xEDnh tinh", nature: "Trung t\xEDnh", note: "T\xEDnh k\u1EF7 lu\u1EADt, qu\u1EA3n tr\u1ECB ngu\u1ED3n l\u1EF1c v\xE0 th\u1EF1c t\u1EBF." });
  addStar(tuViBranch - 5, { name: "Thi\xEAn \u0110\u1ED3ng", group: "Ch\xEDnh tinh", nature: "C\xE1t", note: "H\xF2a h\u1EE3p, c\u1EA3m x\xFAc v\xE0 kh\u1EA3 n\u0103ng l\xE0m m\u1EDBi." });
  addStar(tuViBranch - 8, { name: "Li\xEAm Trinh", group: "Ch\xEDnh tinh", nature: "Trung t\xEDnh", note: "Nguy\xEAn t\u1EAFc, ranh gi\u1EDBi v\xE0 n\u0103ng l\u01B0\u1EE3ng t\u1EADp trung." });
  addStar(thienPhuBranch, { name: "Thi\xEAn Ph\u1EE7", group: "Ch\xEDnh tinh", nature: "C\xE1t", note: "\u1ED4n \u0111\u1ECBnh, b\u1EA3o to\xE0n v\xE0 qu\u1EA3n l\xFD h\u1EC7 th\u1ED1ng." });
  addStar(thienPhuBranch + 1, { name: "Th\xE1i \xC2m", group: "Ch\xEDnh tinh", nature: "C\xE1t", note: "N\u1ED9i t\xE2m tinh t\u1EBF, t\xEDch l\u0169y v\xE0 tr\u1EF1c gi\xE1c." });
  addStar(thienPhuBranch + 2, { name: "Tham Lang", group: "Ch\xEDnh tinh", nature: "Trung t\xEDnh", note: "Kh\xE1m ph\xE1, giao ti\u1EBFp v\xE0 \u0111\u1ED9ng l\u1EF1c \u0111a d\u1EA1ng." });
  addStar(thienPhuBranch + 3, { name: "C\u1EF1 M\xF4n", group: "Ch\xEDnh tinh", nature: "C\u1EA7n l\u01B0u \xFD", note: "T\u01B0 duy ph\u1EA3n bi\u1EC7n, ng\xF4n ng\u1EEF v\xE0 ki\u1EC3m ch\u1EE9ng." });
  addStar(thienPhuBranch + 4, { name: "Thi\xEAn T\u01B0\u1EDBng", group: "Ch\xEDnh tinh", nature: "C\xE1t", note: "H\u1ED7 tr\u1EE3, c\xF4ng b\u1EB1ng v\xE0 ph\u1ED1i h\u1EE3p \u0111\u1ED9i nh\xF3m." });
  addStar(thienPhuBranch + 5, { name: "Thi\xEAn L\u01B0\u01A1ng", group: "Ch\xEDnh tinh", nature: "C\xE1t", note: "Kinh nghi\u1EC7m, c\u1ED1 v\u1EA5n v\xE0 che ch\u1EDF tinh th\u1EA7n." });
  addStar(thienPhuBranch + 6, { name: "Th\u1EA5t S\xE1t", group: "Ch\xEDnh tinh", nature: "C\u1EA7n l\u01B0u \xFD", note: "Quy\u1EBFt \u0111o\xE1n, h\xE0nh \u0111\u1ED9ng nhanh v\xE0 ch\u1ECBu \xE1p l\u1EF1c." });
  addStar(thienPhuBranch + 10, { name: "Ph\xE1 Qu\xE2n", group: "Ch\xEDnh tinh", nature: "C\u1EA7n l\u01B0u \xFD", note: "C\u1EA3i t\u1ED5, \u0111\u1ED5i m\u1EDBi v\xE0 s\u1EB5n s\xE0ng t\xE1i c\u1EA5u tr\xFAc." });
  addStar(4 + (lunar.month - 1), { name: "T\u1EA3 Ph\xF9", group: "Ph\u1EE5 tinh", nature: "C\xE1t", note: "Bi\u1EC3u t\u01B0\u1EE3ng cho s\u1EF1 h\u1ED7 tr\u1EE3 t\u1EEB m\xF4i tr\u01B0\u1EDDng." });
  addStar(10 - (lunar.month - 1), { name: "H\u1EEFu B\u1EADt", group: "Ph\u1EE5 tinh", nature: "C\xE1t", note: "Bi\u1EC3u t\u01B0\u1EE3ng cho kh\u1EA3 n\u0103ng ph\u1ED1i h\u1EE3p." });
  addStar(10 - hourBranch, { name: "V\u0103n X\u01B0\u01A1ng", group: "Ph\u1EE5 tinh", nature: "C\xE1t", note: "T\u01B0 duy h\u1ECDc thu\u1EADt v\xE0 di\u1EC5n \u0111\u1EA1t r\xF5 r\xE0ng." });
  addStar(4 + hourBranch, { name: "V\u0103n Kh\xFAc", group: "Ph\u1EE5 tinh", nature: "C\xE1t", note: "C\u1EA3m nh\u1EADn ngh\u1EC7 thu\u1EADt v\xE0 s\xE1ng t\u1EA1o." });
  const LOC_TON_BRANCH = {
    0: 2,
    1: 3,
    2: 5,
    3: 6,
    4: 5,
    5: 6,
    6: 8,
    7: 9,
    8: 11,
    9: 0
  };
  const locTonBranch = LOC_TON_BRANCH[yearSB.stem] ?? 2;
  addStar(locTonBranch, { name: "L\u1ED9c T\u1ED3n", group: "Ph\u1EE5 tinh", nature: "C\xE1t", note: "T\xEDch l\u0169y b\u1EC1n v\u1EEFng, s\u1EF1 c\u1EA9n tr\u1ECDng v\xE0 ngu\u1ED3n l\u1EF1c." });
  addStar(locTonBranch + 1, { name: "K\xECnh D\u01B0\u01A1ng", group: "Ph\u1EE5 tinh", nature: "C\u1EA7n l\u01B0u \xFD", note: "N\u0103ng l\u01B0\u1EE3ng s\u1EAFc b\xE9n, quy\u1EBFt li\u1EC7t; c\u1EA7n ki\u1EC3m so\xE1t n\xF3ng v\u1ED9i." });
  addStar(locTonBranch - 1, { name: "\u0110\xE0 La", group: "Ph\u1EE5 tinh", nature: "C\u1EA7n l\u01B0u \xFD", note: "Ch\u1EADm ch\u1EAFc, d\u1EC5 tr\xEC ho\xE3n n\u1EBFu thi\u1EBFu m\u1ED1c h\xE0nh \u0111\u1ED9ng." });
  const KHOI_VIET = {
    0: [1, 7],
    4: [1, 7],
    6: [1, 7],
    1: [0, 8],
    5: [0, 8],
    2: [11, 9],
    3: [11, 9],
    7: [6, 2],
    8: [3, 5],
    9: [3, 5]
  };
  const [khoiB, vietB] = KHOI_VIET[yearSB.stem] ?? [1, 7];
  addStar(khoiB, { name: "Thi\xEAn Kh\xF4i", group: "Ph\u1EE5 tinh", nature: "C\xE1t", note: "C\u01A1 h\u1ED9i n\xE2ng \u0111\u1EE1, qu\xFD nh\xE2n hi\u1EC3n l\u1ED9." });
  addStar(vietB, { name: "Thi\xEAn Vi\u1EC7t", group: "Ph\u1EE5 tinh", nature: "C\xE1t", note: "S\u1EF1 tr\u1EE3 l\u1EF1c \xE2m th\u1EA7m v\xE0 \u0111\xFAng th\u1EDDi \u0111i\u1EC3m." });
  const [hoaStart, linhStart] = getHoaLinhStarts(yearSB.branch);
  addStar(hoaStart + dir * hourBranch, { name: "H\u1ECFa Tinh", group: "Ph\u1EE5 tinh", nature: "C\u1EA7n l\u01B0u \xFD", note: "T\u1ED1c \u0111\u1ED9, nhi\u1EC7t huy\u1EBFt b\xF9ng ph\xE1t; l\u01B0u \xFD tr\xE1nh n\xF3ng v\u1ED9i." });
  addStar(linhStart - dir * hourBranch, { name: "Linh Tinh", group: "Ph\u1EE5 tinh", nature: "C\u1EA7n l\u01B0u \xFD", note: "Tr\u1EF1c gi\xE1c nh\u1EA1y, n\u1ED9i l\u1EF1c b\u1EC1n; c\u1EA7n gi\u1EA3i t\u1ECFa \xE1p l\u1EF1c \xE2m \u1EC9." });
  addStar(11 + hourBranch, { name: "\u0110\u1ECBa Ki\u1EBFp", group: "Ph\u1EE5 tinh", nature: "C\u1EA7n l\u01B0u \xFD", note: "\u0110\u1ED9t bi\u1EBFn b\u1EA5t ng\u1EDD, c\u1EA7n d\u1EF1 ph\xF2ng r\u1EE7i ro c\u1EA9n tr\u1ECDng." });
  addStar(11 - hourBranch, { name: "\u0110\u1ECBa Kh\xF4ng", group: "Ph\u1EE5 tinh", nature: "C\u1EA7n l\u01B0u \xFD", note: "T\u01B0 duy kh\xE1c l\u1ED1i m\xF2n; tr\xE1nh quy\u1EBFt \u0111\u1ECBnh thi\u1EBFu d\u1EEF ki\u1EC7n." });
  const thienMaB = [2, 6, 10].includes(yearSB.branch) ? 8 : [8, 0, 4].includes(yearSB.branch) ? 2 : [5, 9, 1].includes(yearSB.branch) ? 11 : 5;
  const daoHoaB = [2, 6, 10].includes(yearSB.branch) ? 3 : [8, 0, 4].includes(yearSB.branch) ? 9 : [5, 9, 1].includes(yearSB.branch) ? 6 : 0;
  const hongLoanB = (3 - yearSB.branch + 12) % 12;
  addStar(thienMaB, { name: "Thi\xEAn M\xE3", group: "Ph\u1EE5 tinh", nature: "Trung t\xEDnh", note: "Bi\u1EC3u t\u01B0\u1EE3ng v\u1EADn \u0111\u1ED9ng, c\xF4ng t\xE1c xa v\xE0 chuy\u1EC3n d\u1ECBch." });
  addStar(daoHoaB, { name: "\u0110\xE0o Hoa", group: "Ph\u1EE5 tinh", nature: "C\xE1t", note: "Th\u1EA9m m\u1EF9, s\u1EE9c h\xFAt v\xE0 giao ti\u1EBFp m\u1EC1m d\u1EBBo." });
  addStar(hongLoanB, { name: "H\u1ED3ng Loan", group: "Ph\u1EE5 tinh", nature: "C\xE1t", note: "H\xF2a kh\xED, nh\xE2n duy\xEAn v\xE0 s\u1EF1 \u0111\xF3n nh\u1EADn." });
  addStar(hongLoanB + 6, { name: "Thi\xEAn H\u1EF7", group: "Ph\u1EE5 tinh", nature: "C\xE1t", note: "Tin vui, tinh th\u1EA7n l\u1EA1c quan v\xE0 g\u1EAFn k\u1EBFt." });
  addStar(4 + yearSB.branch, { name: "Long Tr\xEC", group: "Ph\u1EE5 tinh", nature: "C\xE1t", note: "Tinh t\u1EBF, kh\xE9o l\xE9o v\xE0 gu th\u1EA9m m\u1EF9 s\xE2u." });
  addStar(10 - yearSB.branch, { name: "Ph\u01B0\u1EE3ng C\xE1c", group: "Ph\u1EE5 tinh", nature: "C\xE1t", note: "Phong th\xE1i ch\u1EC9n chu v\xE0 kh\u1EA3 n\u0103ng t\u1ED5 ch\u1EE9c kh\xF4ng gian." });
  addStar(6 - yearSB.branch, { name: "Thi\xEAn Kh\u1ED1c", group: "Ph\u1EE5 tinh", nature: "C\u1EA7n l\u01B0u \xFD", note: "C\u1EA3m x\xFAc s\xE2u l\u1EAFng, d\u1EC5 nh\u1EA1y c\u1EA3m tr\u01B0\u1EDBc thay \u0111\u1ED5i." });
  addStar(6 + yearSB.branch, { name: "Thi\xEAn H\u01B0", group: "Ph\u1EE5 tinh", nature: "C\u1EA7n l\u01B0u \xFD", note: "Nh\u1EAFc gi\u1EEF t\xEDnh th\u1EF1c t\u1EBF v\xE0 ki\u1EC3m ch\u1EE9ng k\u1EF3 v\u1ECDng." });
  const [coB, quaB] = getCoQuaBranches(yearSB.branch);
  addStar(coB, { name: "C\xF4 Th\u1EA7n", group: "Ph\u1EE5 tinh", nature: "Trung t\xEDnh", note: "\u01AFa kh\xF4ng gian \u0111\u1ED9c l\u1EADp, t\u1EF1 ch\u1EE7 n\u1ED9i t\xE2m." });
  addStar(quaB, { name: "Qu\u1EA3 T\xFA", group: "Ph\u1EE5 tinh", nature: "Trung t\xEDnh", note: "K\xEDn \u0111\xE1o, ch\u1ECDn l\u1ECDc k\u1EF9 trong k\u1EBFt n\u1ED1i th\xE2n thi\u1EBFt." });
  THAI_TUE_RING.forEach((st, idx) => {
    addStar(yearSB.branch + idx, {
      name: st.name,
      group: "Ph\u1EE5 tinh",
      nature: st.nature,
      note: st.note
    });
  });
  const hoaStars = TU_HOA_TABLE[yearSB.stem];
  const hoaLabels = ["H\xF3a L\u1ED9c", "H\xF3a Quy\u1EC1n", "H\xF3a Khoa", "H\xF3a K\u1EF5"];
  const tuHoa = hoaLabels.map((label, i) => {
    const starName = hoaStars[i];
    const targetPalace = palaces.find((p) => p.stars.some((s) => s.name === starName));
    if (targetPalace) {
      targetPalace.stars.push({
        name: label,
        group: "T\u1EE9 h\xF3a",
        nature: label === "H\xF3a K\u1EF5" ? "C\u1EA7n l\u01B0u \xFD" : "C\xE1t",
        note: `Bi\u1EBFn h\xF3a n\u0103ng l\u01B0\u1EE3ng g\u1EAFn li\u1EC1n v\u1EDBi sao ${starName}.`
      });
    }
    return { label, star: starName };
  });
  const CHU_MENH_BY_BRANCH = [
    "Tham Lang",
    "C\u1EF1 M\xF4n",
    "L\u1ED9c T\u1ED3n",
    "V\u0103n Kh\xFAc",
    "Li\xEAm Trinh",
    "V\u0169 Kh\xFAc",
    "Ph\xE1 Qu\xE2n",
    "V\u0169 Kh\xFAc",
    "Li\xEAm Trinh",
    "V\u0103n Kh\xFAc",
    "L\u1ED9c T\u1ED3n",
    "C\u1EF1 M\xF4n"
  ];
  const CHU_THAN_BY_BRANCH = [
    "Linh Tinh",
    "Thi\xEAn T\u01B0\u1EDBng",
    "Thi\xEAn L\u01B0\u01A1ng",
    "Thi\xEAn \u0110\u1ED3ng",
    "V\u0103n X\u01B0\u01A1ng",
    "Thi\xEAn C\u01A1",
    "H\u1ECFa Tinh",
    "Thi\xEAn T\u01B0\u1EDBng",
    "Thi\xEAn L\u01B0\u01A1ng",
    "Thi\xEAn \u0110\u1ED3ng",
    "V\u0103n X\u01B0\u01A1ng",
    "Thi\xEAn C\u01A1"
  ];
  const chuMenhStar = CHU_MENH_BY_BRANCH[menhBranch] ?? "Tham Lang";
  const chuThanStar = CHU_THAN_BY_BRANCH[yearSB.branch] ?? "Linh Tinh";
  const tamPhuongBranches = [
    { role: "B\u1EA3n Cung (M\u1EC7nh)", b: menhBranch },
    { role: "Tam H\u1EE3p (Quan L\u1ED9c)", b: (menhBranch + 4) % 12 },
    { role: "Tam H\u1EE3p (T\xE0i B\u1EA1ch)", b: (menhBranch + 8) % 12 },
    { role: "\u0110\u1ED1i Cung (Thi\xEAn Di)", b: (menhBranch + 6) % 12 }
  ];
  const tamPhuongTuChinh = tamPhuongBranches.map(({ role, b }) => {
    const pal = palaces[b];
    return {
      role,
      palaceName: pal.palaceName,
      branchName: pal.branchName,
      mainStars: pal.stars.filter((s) => s.group === "Ch\xEDnh tinh").map((s) => s.name)
    };
  });
  const currentMajorLimitPalace = palaces.find((p) => p.isCurrentMajorLimit) ?? null;
  const classicalPatterns = detectClassicalPatterns(palaces, menhBranch);
  const amDuongLabel = `${isYangYear ? "D\u01B0\u01A1ng" : "\xC2m"} ${profile.genderConvention === "male" ? "Nam" : "N\u1EEF"} (${isClockwise ? "Thu\u1EADn h\xE0nh" : "Ngh\u1ECBch h\xE0nh"})`;
  const notes = [
    `Chuy\u1EC3n \u0111\u1ED5i l\u1ECBch \xE2m theo m\xFAi gi\u1EDD UTC${tz >= 0 ? "+" : ""}${tz} (hi\u1EC7u ch\u1EC9nh H\u1ED3 Ng\u1ECDc \u0110\u1EE9c / Jean Meeus).`,
    `\xC1p d\u1EE5ng quy \u01B0\u1EDBc Nam Ph\xE1i chu\u1EA9n m\u1EF1c: 14 Ch\xEDnh Tinh k\xE8m \u0111\u1ED9 s\xE1ng Mi\u1EBFu\u2013V\u01B0\u1EE3ng\u2013\u0110\u1EAFc\u2013B\xECnh\u2013H\xE3m, L\u1EE5c C\xE1t, L\u1EE5c S\xE1t, V\xF2ng Th\xE1i Tu\u1EBF (12 sao), V\xF2ng Tr\xE0ng Sinh, T\u1EE9 H\xF3a theo Thi\xEAn Can n\u0103m sinh (${HEAVENLY_STEMS[yearSB.stem]}), Tu\u1EA7n/Tri\u1EC7t, \u0110\u1EA1i V\u1EADn v\xE0 Ti\u1EC3u H\u1EA1n n\u0103m ${referenceYear}.`,
    "L\xE1 s\u1ED1 T\u1EED Vi l\xE0 h\u1EC7 th\u1ED1ng bi\u1EC3u t\u01B0\u1EE3ng v\u0103n h\xF3a ph\u01B0\u01A1ng \u0110\xF4ng \u0111\u1EC3 t\u1EF1 chi\xEAm nghi\u1EC7m \u2014 kh\xF4ng kh\u1EB3ng \u0111\u1ECBnh ch\u1EAFc ch\u1EAFn t\u01B0\u01A1ng lai, s\u1EE9c kh\u1ECFe hay t\xE0i v\u1EADn."
  ];
  if (profile.timeCertainty !== "exact") {
    notes.push("C\u1EA3nh b\xE1o: Gi\u1EDD sinh ch\u01B0a x\xE1c \u0111\u1ECBnh ch\u1EAFc ch\u1EAFn \u2014 v\u1ECB tr\xED cung M\u1EC7nh, Th\xE2n v\xE0 ph\xE2n b\u1ED1 14 ch\xEDnh tinh c\xF3 th\u1EC3 thay \u0111\u1ED5i sang gi\u1EDD li\u1EC1n k\u1EC1.");
  }
  return {
    school: "T\u1EED Vi \u0110\u1EA9u S\u1ED1 \u2014 Nam Ph\xE1i Chu\u1EA9n M\u1EF1c",
    epistemicClass: "SYMBOLIC",
    referenceYear,
    birthYearLunar: lunar.year,
    ageVirtual,
    lunarDateLabel: `${String(lunar.day).padStart(2, "0")}/${String(lunar.month).padStart(2, "0")}${lunar.isLeap ? " (nhu\u1EADn)" : ""}/${lunar.year} \xC2L`,
    yearCanChi: getStemBranchLabel(yearSB.stem, yearSB.branch),
    napAm: getNapAm(yearSB.stem, yearSB.branch),
    amDuongLabel,
    cucName: cucInfo.name,
    cucNumber: cucInfo.num,
    menhBranchName: EARTHLY_BRANCHES[menhBranch],
    thanBranchName: EARTHLY_BRANCHES[thanBranch],
    tuViStarBranchName: EARTHLY_BRANCHES[tuViBranch],
    chuMenhStar,
    chuThanStar,
    tuanBranches: [EARTHLY_BRANCHES[tuanIdx[0]], EARTHLY_BRANCHES[tuanIdx[1]]],
    trietBranches: [EARTHLY_BRANCHES[trietIdx[0]], EARTHLY_BRANCHES[trietIdx[1]]],
    currentMajorLimitBranch: currentMajorLimitPalace?.branchName ?? null,
    tieuHanBranch: EARTHLY_BRANCHES[tieuHanIdx],
    classicalPatterns,
    tamPhuongTuChinh,
    tuHoa,
    palaces,
    annualLimitBranch: EARTHLY_BRANCHES[annualBranchIdx],
    notes,
    ruleSource: "T\u1EED Vi \u0110\u1EA9u S\u1ED1 Nam Ph\xE1i (M\u1EC7nh/Th\xE2n/C\u1EE5c/14 Ch\xEDnh Tinh + \u0110\u1ED9 s\xE1ng/L\u1EE5c C\xE1t/L\u1EE5c S\xE1t/Th\xE1i Tu\u1EBF/Tr\xE0ng Sinh/T\u1EE9 H\xF3a/Tu\u1EA7n Tri\u1EC7t) \xB7 L\u1ECBch \xE2m Vi\u1EC7t Nam UTC+7"
  };
}

// src/lib/council/localExpertEngine.ts
var LOCAL_EXPERT_MODEL_VERSION = "ODF-ExpertEngine-v1.0";
function getFiveElementExtremes(batTu) {
  const entries = Object.entries(batTu.elementDistribution).sort(
    (a, b) => b[1] - a[1]
  );
  const total = entries.reduce((sum, [, v]) => sum + v, 0) || 1;
  return {
    dominant: `${entries[0][0]} (${Math.round(entries[0][1] / total * 100)}%)`,
    weakest: `${entries[entries.length - 1][0]} (${Math.round(entries[entries.length - 1][1] / total * 100)}%)`
  };
}
function getBigFiveExtremes(bf, isVi) {
  const items = [
    [isVi ? "C\u1EDFi m\u1EDF (Openness)" : "Openness", bf.openness],
    [isVi ? "T\u1EADn t\xE2m (Conscientiousness)" : "Conscientiousness", bf.conscientiousness],
    [isVi ? "H\u01B0\u1EDBng ngo\u1EA1i (Extraversion)" : "Extraversion", bf.extraversion],
    [isVi ? "H\xF2a \u0111\u1ED3ng (Agreeableness)" : "Agreeableness", bf.agreeableness],
    [isVi ? "Nh\u1EA1y c\u1EA3m c\u1EA3m x\xFAc (Neuroticism)" : "Neuroticism", bf.neuroticism]
  ];
  items.sort((a, b) => b[1] - a[1]);
  return {
    highest: `${items[0][0]} (${Math.round(items[0][1])}/100)`,
    lowest: `${items[items.length - 1][0]} (${Math.round(items[items.length - 1][1])}/100)`
  };
}
function makeSessionId() {
  const chars = "ABCDEF0123456789";
  let out = "";
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return `CS-${out}`;
}
function runLocalExpertCouncil(params) {
  const isVi = params.language !== "en";
  const { birth, batTu, tuVi, natal, bigFive, behavior, predictions, domain } = params;
  const question = params.question.trim();
  const hasBirth = Boolean(birth);
  const exactTime = birth?.timeCertainty === "exact";
  const hasPsych = Boolean(bigFive || behavior);
  const evalStats = evaluatePredictions(predictions);
  const hasVerifiedForecasts = evalStats.verifiedCount > 0;
  const goals = birth?.currentGoals?.filter((g) => g.trim().length > 0) ?? [];
  const completenessItems = [
    hasBirth,
    exactTime,
    Boolean(bigFive),
    Boolean(behavior),
    hasVerifiedForecasts
  ];
  const completenessCount = completenessItems.filter(Boolean).length;
  const completenessPct = Math.round(completenessCount / completenessItems.length * 100);
  const easternAgent = (() => {
    if (!birth || !batTu) {
      return {
        agentId: "EASTERN_METAPHYSICS",
        agentName: isVi ? "H\u1ED9i \u0111\u1ED3ng Huy\u1EC1n h\u1ECDc Ph\u01B0\u01A1ng \u0110\xF4ng" : "Eastern Metaphysics Council",
        roleTitle: isVi ? "T\u1EED Vi, B\xE1t T\u1EF1 & Ti\u1EBFt Kh\xED" : "Zi Wei, BaZi & Solar Terms",
        status: "INSUFFICIENT_DATA",
        epistemicClass: "SYMBOLIC",
        summary: isVi ? "Ch\u01B0a c\xF3 h\u1ED3 s\u01A1 ng\xE0y/gi\u1EDD sinh \u0111\u1EC3 l\u1EADp l\xE1 s\u1ED1 B\xE1t T\u1EF1 v\xE0 T\u1EED Vi. H\xE3y c\u1EADp nh\u1EADt trong m\u1EE5c Nh\u1EADp h\u1ED3 s\u01A1 sinh." : "No birth profile provided yet. Add your birth details to compute BaZi and Zi Wei.",
        arguments: [
          isVi ? "Kh\xF4ng t\u1EA1o lu\u1EADn gi\u1EA3i bi\u1EC3u t\u01B0\u1EE3ng chung chung khi thi\u1EBFu th\xF4ng tin g\u1ED1c." : "Refusing to generate generic symbolic claims without birth inputs."
        ],
        evidenceSources: [isVi ? "Tr\u1EA1ng th\xE1i h\u1ED3 s\u01A1 sinh: tr\u1ED1ng" : "Birth profile: missing"],
        assumptions: [],
        limitations: [isVi ? "Thi\u1EBFu ng\xE0y sinh d\u01B0\u01A1ng/\xE2m l\u1ECBch v\xE0 m\xFAi gi\u1EDD." : "Missing birth date and timezone."],
        contradictionsFound: [],
        actionableGuidance: [
          isVi ? "Nh\u1EADp ng\xE0y sinh (d\u01B0\u01A1ng ho\u1EB7c \xE2m l\u1ECBch) t\u1EA1i m\u1EE5c H\u1ED3 s\u01A1 sinh \u0111\u1EC3 k\xEDch ho\u1EA1t l\u1EDBp bi\u1EC3u t\u01B0\u1EE3ng \u0110\xF4ng ph\u01B0\u01A1ng." : "Enter your birth date under Birth Profile to activate Eastern symbolism."
        ]
      };
    }
    const extremes = getFiveElementExtremes(batTu);
    const tuViLine = tuVi ? isVi ? `T\u1EED Vi \u0111\u1EB7t cung M\u1EC7nh t\u1EA1i ${tuVi.menhBranchName} (${tuVi.cucName}, N\u1EA1p \xE2m ${tuVi.napAm}, L\u01B0u ni\xEAn ${tuVi.annualLimitBranch}). ${exactTime ? "Gi\u1EDD sinh \u1EDF m\u1EE9c ch\xEDnh x\xE1c n\xEAn v\u1ECB tr\xED cung M\u1EC7nh \u1ED5n \u0111\u1ECBnh." : "L\u01B0u \xFD: gi\u1EDD sinh ch\u01B0a ch\u1EAFc ch\u1EAFn tuy\u1EC7t \u0111\u1ED1i n\xEAn cung M\u1EC7nh v\xE0 ch\xEDnh tinh c\xF3 th\u1EC3 d\u1ECBch chuy\u1EC3n."}` : `Zi Wei places Life Palace at ${tuVi.menhBranchName} (${tuVi.cucName}, ${tuVi.napAm}, annual branch ${tuVi.annualLimitBranch}). ${exactTime ? "Birth time is exact." : "Birth time is uncertain\u2014palace placements may shift."}` : "";
    return {
      agentId: "EASTERN_METAPHYSICS",
      agentName: isVi ? "H\u1ED9i \u0111\u1ED3ng Huy\u1EC1n h\u1ECDc Ph\u01B0\u01A1ng \u0110\xF4ng" : "Eastern Metaphysics Council",
      roleTitle: isVi ? "T\u1EED Vi, B\xE1t T\u1EF1 & Ti\u1EBFt Kh\xED" : "Zi Wei, BaZi & Solar Terms",
      status: "COMPLETED",
      epistemicClass: "SYMBOLIC",
      summary: isVi ? `V\u1EDBi Nh\u1EADt ch\u1EE7 ${batTu.dayMaster.stemName} (${batTu.dayMaster.element}, ${batTu.dayMaster.strengthEstimate}) g\u1EB7p l\u01B0u ni\xEAn ${batTu.currentYearPillar.canChi} (${batTu.currentYearPillar.tenGodVi}) v\xE0 l\u01B0u nguy\u1EC7t ${batTu.currentMonthPillar.canChi} (${batTu.currentMonthPillar.tenGodVi}), bi\u1EC3u t\u01B0\u1EE3ng tr\u1ECDng t\xE2m xoay quanh k\u1EF7 lu\u1EADt, th\xEDch \u1EE9ng v\xE0 c\xE2n b\u1EB1ng nh\u1ECBp \u0111\u1ED9.` : `Day Master ${batTu.dayMaster.stemName} (${batTu.dayMaster.element}, ${batTu.dayMaster.strengthEstimate}) meets year pillar ${batTu.currentYearPillar.canChi} (${batTu.currentYearPillar.tenGodVi}) and month pillar ${batTu.currentMonthPillar.canChi} (${batTu.currentMonthPillar.tenGodVi}), framing pacing and balance.`,
      arguments: [
        isVi ? `C\xE2n b\u1EB1ng Ng\u0169 h\xE0nh n\u1ED5i tr\u1ED9i: ${extremes.dominant}; th\u1EA5p nh\u1EA5t: ${extremes.weakest}. H\xE0nh g\u1EE3i \xFD c\xE2n b\u1EB1ng bi\u1EC3u t\u01B0\u1EE3ng: ${batTu.dayMaster.favorableElements.join(", ")}.` : `Five-Element balance \u2014 strongest: ${extremes.dominant}; lowest: ${extremes.weakest}. Balancing symbols: ${batTu.dayMaster.favorableElements.join(", ")}.`,
        ...tuViLine ? [tuViLine] : [],
        isVi ? `\u0110\u1ED1i chi\u1EBFu c\xE2u h\u1ECFi thu\u1ED9c l\u0129nh v\u1EF1c "${domain}": d\xF9ng l\u0103ng k\xEDnh \u0110\xF4ng ph\u01B0\u01A1ng \u0111\u1EC3 soi chi\u1EBFu nh\u1ECBp \u0111\u1ED9 (nhanh/ch\u1EADm, t\xEDch l\u0169y/m\u1EDF r\u1ED9ng), kh\xF4ng coi \u0111\xE2y l\xE0 s\u1ED1 ph\u1EADn b\u1EA5t bi\u1EBFn.` : `For "${domain}", Eastern symbolism frames pacing (consolidate vs. expand), never fixed fate.`
      ],
      evidenceSources: [
        `B\xE1t T\u1EF1 T\u1EE9 Tr\u1EE5 (${birth.day}/${birth.month}/${birth.year} ${birth.hour}:${String(birth.minute).padStart(2, "0")})`,
        `L\u01B0u ni\xEAn ${batTu.currentYearPillar.canChi} (${batTu.currentYearPillar.tenGodVi})`,
        `L\u01B0u nguy\u1EC7t ${batTu.currentMonthPillar.canChi} (${batTu.currentMonthPillar.tenGodVi})`,
        ...tuVi ? [`T\u1EED Vi Nam Ph\xE1i: M\u1EC7nh ${tuVi.menhBranchName} / ${tuVi.cucName}`] : []
      ],
      assumptions: [
        isVi ? "H\u1EC7 th\u1ED1ng Ng\u0169 h\xE0nh v\xE0 T\u1EED Vi \u0111\u01B0\u1EE3c d\xF9ng nh\u01B0 di s\u1EA3n v\u0103n h\xF3a & ng\xF4n ng\u1EEF bi\u1EC3u t\u01B0\u1EE3ng \u0111\u1EC3 t\u1EF1 ph\u1EA3n chi\u1EBFu." : "Five Elements and Zi Wei are used purely as cultural and reflective symbolism."
      ],
      limitations: [
        isVi ? "Kh\xF4ng c\xF3 gi\xE1 tr\u1ECB d\u1EF1 b\xE1o \u0111\u1ECBnh l\u01B0\u1EE3ng ch\u1EAFc ch\u1EAFn v\u1EC1 thu nh\u1EADp, s\u1EE9c kh\u1ECFe hay bi\u1EBFn c\u1ED1." : "Does not predict guaranteed quantitative outcomes for income, health, or events.",
        ...!exactTime ? [isVi ? `\u0110\u1ED9 ch\u1EAFc ch\u1EAFn gi\u1EDD sinh: ${birth.timeCertainty} (gi\u1EA3m \u0111\u1ED9 tin c\u1EADy c\u1EE7a cung M\u1EC7nh).` : `Birth time certainty: ${birth.timeCertainty}.`] : []
      ],
      contradictionsFound: [],
      actionableGuidance: [
        isVi ? "D\xF9ng ch\u1EE7 \u0111\u1EC1 c\xE2n b\u1EB1ng ng\u0169 h\xE0nh l\xE0m c\xE2u h\u1ECFi t\u1EF1 v\u1EA5n: k\u1EBF ho\u1EA1ch hi\u1EC7n t\u1EA1i \u0111ang thi\xEAn qu\xE1 nhi\u1EC1u v\u1EC1 h\xE0nh \u0111\u1ED9ng n\xF3ng v\u1ED9i hay qu\xE1 th\u1EADn tr\u1ECDng?" : "Use the balance theme as a reflection check on pacing before major commitments."
      ]
    };
  })();
  const westernAgent = (() => {
    if (!birth || !natal) {
      return {
        agentId: "WESTERN_ASTROLOGY",
        agentName: isVi ? "H\u1ED9i \u0111\u1ED3ng Chi\xEAm tinh Ph\u01B0\u01A1ng T\xE2y" : "Western Astrology Council",
        roleTitle: isVi ? "B\u1EA3n \u0111\u1ED3 sao Nhi\u1EC7t \u0111\u1EDBi" : "Tropical Natal Chart",
        status: "INSUFFICIENT_DATA",
        epistemicClass: "SYMBOLIC",
        summary: isVi ? "Ch\u01B0a c\xF3 d\u1EEF li\u1EC7u sinh \u0111\u1EC3 t\xEDnh v\u1ECB tr\xED M\u1EB7t Tr\u1EDDi, M\u1EB7t Tr\u0103ng v\xE0 Cung M\u1ECDc (ASC)." : "Missing birth details required for Sun, Moon, and Ascendant calculations.",
        arguments: [],
        evidenceSources: [isVi ? "B\u1EA3n \u0111\u1ED3 sao: tr\u1ED1ng" : "Natal chart: missing"],
        assumptions: [],
        limitations: [isVi ? "Thi\u1EBFu t\u1ECDa \u0111\u1ED9 th\u1EDDi gian/\u0111\u1ECBa \u0111i\u1EC3m sinh." : "Missing birth time/place coordinates."],
        contradictionsFound: [],
        actionableGuidance: [
          isVi ? "B\u1ED5 sung h\u1ED3 s\u01A1 sinh \u0111\u1EC3 m\u1EDF kh\xF3a g\xF3c nh\xECn nguy\xEAn m\u1EABu t\xE2m l\xFD ph\u01B0\u01A1ng T\xE2y." : "Add your birth profile to view Western archetype themes."
        ]
      };
    }
    const domEl = Object.entries(natal.elementBalance).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
    return {
      agentId: "WESTERN_ASTROLOGY",
      agentName: isVi ? "H\u1ED9i \u0111\u1ED3ng Chi\xEAm tinh Ph\u01B0\u01A1ng T\xE2y" : "Western Astrology Council",
      roleTitle: isVi ? "B\u1EA3n \u0111\u1ED3 sao Nhi\u1EC7t \u0111\u1EDBi" : "Tropical Natal Chart",
      status: "COMPLETED",
      epistemicClass: "SYMBOLIC",
      summary: isVi ? `T\u1ED5 h\u1EE3p bi\u1EC3u t\u01B0\u1EE3ng g\u1ED3m M\u1EB7t Tr\u1EDDi ${natal.sunSign.nameVi}, M\u1EB7t Tr\u0103ng ${natal.moonSign.nameVi} v\xE0 Cung M\u1ECDc ${natal.ascendant.sign.nameVi} (nguy\xEAn t\u1ED1 tr\u1ED9i: ${domEl}).` : `Symbolic triad: Sun ${natal.sunSign.nameEn}, Moon ${natal.moonSign.nameEn}, ASC ${natal.ascendant.sign.nameEn} (dominant element: ${domEl}).`,
      arguments: [
        isVi ? `M\u1EB7t Tr\u1EDDi (${natal.sunSign.nameVi}) \u0111\u1EA1i di\u1EC7n cho \u0111\u1ECBnh h\u01B0\u1EDBng \xFD th\u1EE9c; M\u1EB7t Tr\u0103ng (${natal.moonSign.nameVi}) \u0111\u1EA1i di\u1EC7n cho nhu c\u1EA7u an to\xE0n c\u1EA3m x\xFAc khi x\u1EED l\xFD \xE1p l\u1EF1c \u1EDF "${domain}".` : `Sun (${natal.sunSign.nameEn}) symbolizes conscious aim; Moon (${natal.moonSign.nameEn}) reflects emotional safety needs under "${domain}" pressure.`,
        isVi ? exactTime ? `Cung M\u1ECDc ${natal.ascendant.sign.nameVi} ph\u1EA3n \xE1nh phong c\xE1ch bi\u1EC3u l\u1ED9 ra b\xEAn ngo\xE0i v\u1EDBi \u0111\u1ED9 tin c\u1EADy gi\u1EDD sinh \u1EDF m\u1EE9c exact.` : `V\xEC gi\u1EDD sinh \u1EDF tr\u1EA1ng th\xE1i ${birth.timeCertainty}, Cung M\u1ECDc ${natal.ascendant.sign.nameVi} ch\u1EC9 n\xEAn tham kh\u1EA3o r\u1EA5t th\u1EADn tr\u1ECDng.` : exactTime ? `ASC ${natal.ascendant.sign.nameEn} reflects outward approach using exact birth time.` : `ASC ${natal.ascendant.sign.nameEn} is tentative due to ${birth.timeCertainty} birth time.`
      ],
      evidenceSources: [
        `Tropical Zodiac: Sun ${natal.sunSign.nameEn}, Moon ${natal.moonSign.nameEn}, ASC ${natal.ascendant.sign.nameEn}`,
        `Coordinates: ${birth.latitude.toFixed(2)}, ${birth.longitude.toFixed(2)} (UTC${birth.timezoneOffsetHours >= 0 ? "+" : ""}${birth.timezoneOffsetHours})`
      ],
      assumptions: [isVi ? "S\u1EED d\u1EE5ng h\u1EC7 Ho\xE0ng \u0111\u1EA1o Nhi\u1EC7t \u0111\u1EDBi (Tropical) l\xE0m \u1EA9n d\u1EE5 t\xEDnh c\xE1ch." : "Uses Tropical zodiac strictly as archetype metaphor."],
      limitations: [isVi ? "V\u1ECB tr\xED h\xE0nh tinh kh\xF4ng t\u1EA1o quan h\u1EC7 nh\xE2n qu\u1EA3 v\u1EADt l\xFD l\xEAn quy\u1EBFt \u0111\u1ECBnh ngh\u1EC1 nghi\u1EC7p hay t\xE0i ch\xEDnh." : "Planetary positions do not causally determine outcomes."],
      contradictionsFound: [],
      actionableGuidance: [
        isVi ? "T\xE1ch b\u1EA1ch nhu c\u1EA7u c\u1EA3m x\xFAc ng\u1EAFn h\u1EA1n kh\u1ECFi ti\xEAu ch\xED \u0111\xE1nh gi\xE1 kh\xE1ch quan tr\u01B0\u1EDBc khi ch\u1ED1t quy\u1EBFt \u0111\u1ECBnh." : "Separate short-term emotional comfort from objective criteria before deciding."
      ]
    };
  })();
  const psychAgent = (() => {
    if (!hasPsych) {
      return {
        agentId: "HUMAN_PSYCHOLOGY",
        agentName: isVi ? "H\u1ED9i \u0111\u1ED3ng T\xE2m l\xFD h\u1ECDc Con ng\u01B0\u1EDDi" : "Human Psychology Council",
        roleTitle: isVi ? "Big Five, H\xE0nh vi & S\u1EE9c b\u1EC1n" : "Big Five, Behavior & Resilience",
        status: "INSUFFICIENT_DATA",
        epistemicClass: "HYPOTHESIS",
        summary: isVi ? "Ch\u01B0a c\xF3 d\u1EEF li\u1EC7u kh\u1EA3o s\xE1t Big Five ho\u1EB7c h\u1ED3 s\u01A1 h\xE0nh vi th\u1EF1c t\u1EBF \u0111\u1EC3 \u0111\u01B0a ra gi\u1EA3 thuy\u1EBFt t\xE2m l\xFD \u0111\xE1ng tin c\u1EADy." : "No Big Five or behavioral profile completed yet to ground psychological hypotheses.",
        arguments: [
          isVi ? "H\u1ED9i \u0111\u1ED3ng t\u1EEB ch\u1ED1i suy di\u1EC5n t\xEDnh c\xE1ch ch\u1EC9 t\u1EEB ng\xE0y th\xE1ng n\u0103m sinh." : "Refusing to infer psychological traits from birth date alone."
        ],
        evidenceSources: ["Big Five: INSUFFICIENT_DATA", "Behavior: INSUFFICIENT_DATA"],
        assumptions: [],
        limitations: [isVi ? "Thi\u1EBFu b\xE0i \u0111o t\xE2m l\xFD t\u1EF1 \u0111\xE1nh gi\xE1." : "Missing self-assessment data."],
        contradictionsFound: [],
        actionableGuidance: [
          isVi ? "Ho\xE0n t\u1EA5t kh\u1EA3o s\xE1t Big Five (mini-15) v\xE0 H\u1ED3 s\u01A1 h\xE0nh vi trong m\u1EE5c T\xE2m l\xFD \u0111\u1EC3 n\xE2ng c\u1EA5p \u0111\u1ED9 ch\xEDnh x\xE1c ph\xE2n t\xEDch." : "Complete the Big Five survey and Behavior profile to ground action plans."
        ]
      };
    }
    const args = [];
    const sources = [];
    if (bigFive) {
      const ext = getBigFiveExtremes(bigFive, isVi);
      args.push(
        isVi ? `Ch\u1EC9 s\u1ED1 Big Five n\u1ED5i tr\u1ED9i nh\u1EA5t: ${ext.highest}; th\u1EA5p nh\u1EA5t: ${ext.lowest} (c\u1EE1 kh\u1EA3o s\xE1t: ${bigFive.itemCount} m\u1EE5c).` : `Big Five peak: ${ext.highest}; lowest: ${ext.lowest} (${bigFive.itemCount} items).`
      );
      if (bigFive.neuroticism >= 65) {
        args.push(
          isVi ? 'Nh\u1EA1y c\u1EA3m c\u1EA3m x\xFAc t\u01B0\u01A1ng \u0111\u1ED1i cao \u2192 n\xEAn \u0111\u1EB7t quy t\u1EAFc "ch\u1EDD 24\u201348 gi\u1EDD" tr\u01B0\u1EDBc quy\u1EBFt \u0111\u1ECBnh l\u1EDBn d\u01B0\u1EDBi \xE1p l\u1EF1c.' : "Elevated Neuroticism \u2192 apply a 24\u201348h cooling rule before high-stakes decisions."
        );
      }
      if (bigFive.conscientiousness >= 65) {
        args.push(
          isVi ? "T\xEDnh t\u1EADn t\xE2m t\u1ED1t \u2192 ph\xF9 h\u1EE3p chia nh\u1ECF m\u1EE5c ti\xEAu th\xE0nh checklist \u0111o l\u01B0\u1EDDng h\xE0ng tu\u1EA7n." : "Strong Conscientiousness \u2192 excels with measurable weekly checklists."
        );
      }
      sources.push(`Big Five mini-${bigFive.itemCount}`);
    }
    if (behavior) {
      args.push(
        isVi ? `Phong c\xE1ch quy\u1EBFt \u0111\u1ECBnh: ${behavior.decisionStyle}; th\xF3i quen t\xE0i ch\xEDnh: ${behavior.financialHabit}; k\u1EF7 lu\u1EADt: ${behavior.disciplineScore}/10; s\u1EE9c b\u1EC1n: ${behavior.resilienceScore}/10.` : `Decision style: ${behavior.decisionStyle}; financial habit: ${behavior.financialHabit}; discipline: ${behavior.disciplineScore}/10; resilience: ${behavior.resilienceScore}/10.`
      );
      sources.push("Behavior self-report");
    }
    return {
      agentId: "HUMAN_PSYCHOLOGY",
      agentName: isVi ? "H\u1ED9i \u0111\u1ED3ng T\xE2m l\xFD h\u1ECDc Con ng\u01B0\u1EDDi" : "Human Psychology Council",
      roleTitle: isVi ? "Big Five, H\xE0nh vi & S\u1EE9c b\u1EC1n" : "Big Five, Behavior & Resilience",
      status: "COMPLETED",
      epistemicClass: "HYPOTHESIS",
      summary: isVi ? `Ph\xE2n t\xEDch gi\u1EA3 thuy\u1EBFt d\u1EF1a tr\xEAn ${bigFive ? "Big Five" : ""}${bigFive && behavior ? " & " : ""}${behavior ? "h\u1ED3 s\u01A1 h\xE0nh vi" : ""} \u0111\u1EC3 t\u1ED1i \u01B0u c\xE1ch b\u1EA1n th\u1EF1c thi quy\u1EBFt \u0111\u1ECBnh trong "${domain}".` : `Hypothesis framing grounded in ${bigFive ? "Big Five" : ""}${bigFive && behavior ? " & " : ""}${behavior ? "behavior profile" : ""} for "${domain}".`,
      arguments: args,
      evidenceSources: sources,
      assumptions: [isVi ? "D\u1EEF li\u1EC7u t\u1EF1 \u0111\xE1nh gi\xE1 ph\u1EA3n \xE1nh trung th\u1EF1c th\xF3i quen hi\u1EC7n t\u1EA1i." : "Self-report reflects current actual habits."],
      limitations: [isVi ? "\u0110\xE2y kh\xF4ng ph\u1EA3i ch\u1EA9n \u0111o\xE1n l\xE2m s\xE0ng t\xE2m l\xFD." : "Not a clinical psychological diagnosis."],
      contradictionsFound: [],
      actionableGuidance: [
        isVi ? "Thi\u1EBFt k\u1EBF m\xF4i tr\u01B0\u1EDDng m\u1EB7c \u0111\u1ECBnh (t\u1EF1 \u0111\u1ED9ng h\xF3a ti\u1EBFt ki\u1EC7m, l\u1ECBch c\u1ED1 \u0111\u1ECBnh) thay v\xEC ch\u1EC9 d\u1EF1a v\xE0o \xFD ch\xED nh\u1EA5t th\u1EDDi." : "Design environment defaults rather than relying solely on willpower."
      ]
    };
  })();
  const verifiedList = [];
  const missingList = [];
  if (hasBirth) verifiedList.push(isVi ? `H\u1ED3 s\u01A1 sinh (${birth.day}/${birth.month}/${birth.year})` : `Birth profile (${birth.day}/${birth.month}/${birth.year})`);
  else missingList.push(isVi ? "H\u1ED3 s\u01A1 ng\xE0y gi\u1EDD sinh" : "Birth profile");
  if (exactTime) verifiedList.push(isVi ? "Gi\u1EDD sinh ch\xEDnh x\xE1c (exact)" : "Exact birth time");
  else if (hasBirth) missingList.push(isVi ? `X\xE1c th\u1EF1c gi\u1EDD sinh (hi\u1EC7n t\u1EA1i: ${birth.timeCertainty})` : `Verified birth time (currently ${birth.timeCertainty})`);
  if (bigFive) verifiedList.push(`Big Five (${bigFive.itemCount} m\u1EE5c)`);
  else missingList.push("Big Five");
  if (behavior) verifiedList.push(isVi ? "H\u1ED3 s\u01A1 h\xE0nh vi" : "Behavior profile");
  else missingList.push(isVi ? "H\u1ED3 s\u01A1 h\xE0nh vi" : "Behavior profile");
  if (hasVerifiedForecasts) {
    verifiedList.push(isVi ? `S\u1ED5 c\xE1i ki\u1EC3m ch\u1EE9ng (n = ${evalStats.verifiedCount})` : `Verified ledger (n = ${evalStats.verifiedCount})`);
  } else {
    missingList.push(isVi ? "K\u1EBFt qu\u1EA3 d\u1EF1 b\xE1o \u0111\xE3 x\xE1c minh trong S\u1ED5 c\xE1i (n = 0)" : "Verified prediction outcomes (n = 0)");
  }
  const dataAgent = {
    agentId: "DATA_INTELLIGENCE",
    agentName: isVi ? "H\u1ED9i \u0111\u1ED3ng Tr\xED tu\u1EC7 D\u1EEF li\u1EC7u" : "Data Intelligence Council",
    roleTitle: isVi ? "Ki\u1EC3m to\xE1n Ch\u1EA5t l\u01B0\u1EE3ng & Bi\u1EBFn s\u1ED1" : "Data Quality & Variable Audit",
    status: completenessCount >= 3 ? "COMPLETED" : "INSUFFICIENT_DATA",
    epistemicClass: completenessCount >= 3 ? "VERIFIED" : "UNKNOWN",
    summary: isVi ? `\u0110\u1ED9 \u0111\u1EA7y \u0111\u1EE7 d\u1EEF li\u1EC7u n\u1EC1n \u0111\u1EA1t ${completenessPct}% (${completenessCount}/5 l\u1EDBp). M\u1ECDi k\u1EBFt lu\u1EADn \u0111\u1ECBnh l\u01B0\u1EE3ng ch\u1EC9 h\u1EE3p l\u1EC7 tr\xEAn c\xE1c bi\u1EBFn \u0111\xE3 x\xE1c minh.` : `Context completeness is ${completenessPct}% (${completenessCount}/5 layers). Quantitative claims require verified records.`,
    arguments: [
      isVi ? `\u0110\xE3 c\xF3: ${verifiedList.join(", ") || "ch\u01B0a c\xF3"}.` : `Present: ${verifiedList.join(", ") || "none"}.`,
      isVi ? `C\xF2n thi\u1EBFu: ${missingList.join(", ") || "kh\xF4ng c\xF3"}.` : `Missing: ${missingList.join(", ") || "none"}.`,
      isVi ? "Kh\xF4ng t\u1EF1 \u0111i\u1EC1n s\u1ED1 gi\u1EA3 \u0111\u1ECBnh cho c\xE1c bi\u1EBFn kinh t\u1EBF c\xE1 nh\xE2n (thu nh\u1EADp, chi ti\xEAu, n\u1EE3, qu\u1EF9 d\u1EF1 ph\xF2ng) ch\u01B0a \u0111\u01B0\u1EE3c cung c\u1EA5p." : "Zero fabricated substitutes for missing financial or empirical metrics."
    ],
    evidenceSources: [isVi ? "Ki\u1EC3m to\xE1n tr\u1EF1c ti\u1EBFp h\u1ED3 s\u01A1 ng\u01B0\u1EDDi d\xF9ng hi\u1EC7n h\xE0nh" : "Live audit of user workspace records"],
    assumptions: [isVi ? "C\xE1c b\u1EA3n ghi \u0111\xE3 l\u01B0u ph\u1EA3n \xE1nh \u0111\xFAng d\u1EEF li\u1EC7u b\u1EA1n t\u1EF1 nh\u1EADp." : "Stored records reflect user-entered facts."],
    limitations: [isVi ? "Ch\u01B0a bao g\u1ED3m bi\u1EBFn s\u1ED1 th\u1ECB tr\u01B0\u1EDDng v\u0129 m\xF4 b\xEAn ngo\xE0i." : "Excludes external macroeconomic feeds."],
    contradictionsFound: !hasVerifiedForecasts && /(tài chính|finance|career|đầu tư|risk|rủi ro)/i.test(domain) ? [isVi ? "C\xE2u h\u1ECFi li\xEAn quan t\xE0i ch\xEDnh/\u0111\u1ECBnh l\u01B0\u1EE3ng nh\u01B0ng ch\u01B0a c\xF3 d\u1EF1 b\xE1o th\u1EF1c t\u1EBF \u0111\xE3 ki\u1EC3m ch\u1EE9ng." : "Finance/quantitative question lacks verified empirical records."] : [],
    actionableGuidance: [
      isVi ? "Ghi nh\u1EADn \xEDt nh\u1EA5t 3 ti\xEAu ch\xED \u0111o l\u01B0\u1EDDng th\u1EF1c t\u1EBF (KPI, ng\xE2n s\xE1ch ho\u1EB7c m\u1ED1c th\u1EDDi gian) v\xE0o S\u1ED5 c\xE1i tr\u01B0\u1EDBc khi h\xE0nh \u0111\u1ED9ng." : "Record 3 measurable criteria in the Immutable Ledger before committing."
    ]
  };
  const forecastAgent = {
    agentId: "FORECASTING",
    agentName: isVi ? "H\u1ED9i \u0111\u1ED3ng D\u1EF1 b\xE1o K\u1ECBch b\u1EA3n" : "Scenario Forecasting Council",
    roleTitle: isVi ? "M\xF4 h\xECnh X\xE1c su\u1EA5t & B\u1EA5t \u0111\u1ECBnh" : "Probability & Uncertainty Framing",
    status: "COMPLETED",
    epistemicClass: "PROBABILISTIC",
    summary: hasVerifiedForecasts ? isVi ? `D\u1EF1a tr\xEAn ${evalStats.verifiedCount} d\u1EF1 b\xE1o \u0111\xE3 x\xE1c minh (Brier Score: ${evalStats.brierScore?.toFixed(3) ?? "\u2014"}), \u0111\u1ED9 ch\xEDnh x\xE1c n\u1EC1n c\u1EE7a b\u1EA1n l\xE0 c\u01A1 s\u1EDF tham chi\u1EBFu th\u1EADt \u0111\u1EC3 l\u1EADp 3 k\u1ECBch b\u1EA3n.` : `Grounded in ${evalStats.verifiedCount} verified forecasts (Brier Score: ${evalStats.brierScore?.toFixed(3) ?? "\u2014"}) to frame 3 scenarios.` : isVi ? "Ch\u01B0a c\xF3 m\u1EABu x\xE1c minh trong S\u1ED5 c\xE1i n\xEAn tuy\u1EC7t \u0111\u1ED1i KH\xD4NG g\xE1n ph\u1EA7n tr\u0103m t\xF9y ti\u1EC7n. D\u01B0\u1EDBi \u0111\xE2y l\xE0 3 k\u1ECBch b\u1EA3n \u0111\u1ECBnh t\xEDnh r\xF5 \u0111i\u1EC1u ki\u1EC7n k\xEDch ho\u1EA1t." : "With zero verified outcomes, no arbitrary percentages are invented. Below are 3 qualitative scenarios with clear triggers.",
    arguments: [
      isVi ? `K\u1ECBch b\u1EA3n T\xEDch c\u1EF1c: B\u1EA1n x\xE1c \u0111\u1ECBnh ti\xEAu ch\xED th\xE0nh c\xF4ng r\xF5 r\xE0ng, h\xE0nh \u0111\u1ED9ng theo l\u1ECBch \u0111\u1EC1u \u0111\u1EB7n v\xE0 \u0111i\u1EC1u ch\u1EC9nh s\u1EDBm theo ph\u1EA3n h\u1ED3i th\u1EF1c t\u1EBF cho "${question.slice(0, 72)}".` : `Optimistic: Clear success metrics, steady execution, and early feedback adaptation for "${question.slice(0, 72)}".`,
      isVi ? `K\u1ECBch b\u1EA3n C\u01A1 s\u1EDF: Ti\u1EBFn \u0111\u1ED9 di\u1EC5n ra v\u1EEBa ph\u1EA3i, g\u1EB7p m\u1ED9t s\u1ED1 tr\xEC ho\xE3n nh\u1ECF nh\u01B0ng v\u1EABn gi\u1EEF \u0111\u01B0\u1EE3c an to\xE0n ngu\u1ED3n l\u1EF1c v\xE0 k\u1EF7 lu\u1EADt n\u1EC1n t\u1EA3ng.` : `Baseline: Moderate progress with manageable delays while preserving baseline safety.`,
      isVi ? `K\u1ECBch b\u1EA3n Th\u1EADn tr\u1ECDng: Bi\u1EBFn \u0111\u1ED9ng kh\xE1ch quan ho\u1EB7c thi\u1EBFu d\u1EEF li\u1EC7u khi\u1EBFn gi\u1EA3 \u0111\u1ECBnh ban \u0111\u1EA7u sai l\u1EC7ch \u2014 c\u1EA7n gi\u1EDBi h\u1EA1n thi\u1EC7t h\u1EA1i t\u1ED1i \u0111a (stop-loss) t\u1EEB tr\u01B0\u1EDBc.` : `Adverse: External shocks or wrong assumptions stall progress \u2014 pre-define acceptable downside limits.`
    ],
    evidenceSources: hasVerifiedForecasts ? [`Immutable Ledger (n = ${evalStats.verifiedCount})`] : [isVi ? "Khung k\u1ECBch b\u1EA3n chu\u1EA9n 3 nh\xE1nh (kh\xF4ng b\u1ECBa %)" : "Standard 3-branch scenario framework"],
    assumptions: [isVi ? "Ch\u1EA5t l\u01B0\u1EE3ng k\u1EBFt qu\u1EA3 ph\u1EE5 thu\u1ED9c ch\u1EE7 y\u1EBFu v\xE0o ch\u1EA5t l\u01B0\u1EE3ng chu\u1EA9n b\u1ECB v\xE0 qu\u1EA3n tr\u1ECB r\u1EE7i ro." : "Outcomes depend primarily on preparation and risk bounds."],
    limitations: [isVi ? "Kh\xF4ng th\u1EC3 \u0111o\xE1n tr\u01B0\u1EDBc c\xFA s\u1ED1c v\u0129 m\xF4 b\u1EA5t ng\u1EDD." : "Cannot foresee exogenous shocks."],
    contradictionsFound: [],
    actionableGuidance: [
      isVi ? "Kh\xF3a c\xE2u h\u1ECFi n\xE0y th\xE0nh m\u1ED9t d\u1EF1 b\xE1o c\xF3 ng\xE0y \u0111\xE1o h\u1EA1n c\u1EE5 th\u1EC3 trong S\u1ED5 c\xE1i SHA-256 \u0111\u1EC3 t\u1EF1 \u0111o \u0111\u1ED9 nh\u1EA1y ph\xE1n \u0111o\xE1n sau n\xE0y." : "Lock this decision as a dated forecast in the SHA-256 Ledger to track real calibration."
    ]
  };
  const contradictions = [];
  if (hasBirth && !exactTime) {
    contradictions.push(
      isVi ? `Gi\u1EDD sinh \u0111ang \u1EDF m\u1EE9c "${birth.timeCertainty}" n\xEAn c\xE1c k\u1EBFt lu\u1EADn d\u1EF1a v\xE0o cung M\u1EC7nh T\u1EED Vi ho\u1EB7c Cung M\u1ECDc Chi\xEAm tinh kh\xF4ng \u1ED5n \u0111\u1ECBnh.` : `Birth time certainty is "${birth.timeCertainty}", making Ascendant/Life Palace interpretations unstable.`
    );
  }
  if (!hasPsych && hasBirth) {
    contradictions.push(
      isVi ? "\u0110ang c\xF3 d\u1EEF li\u1EC7u huy\u1EC1n h\u1ECDc nh\u01B0ng thi\u1EBFu d\u1EEF li\u1EC7u t\xE2m l\xFD/h\xE0nh vi th\u1EF1c t\u1EBF \u2014 d\u1EC5 r\u01A1i v\xE0o thi\xEAn ki\u1EBFn ch\u1EC9 \u0111\u1ECDc \u0111i\u1EC1u h\u1EE3p \xFD." : "Symbolic data is present while behavioral data is missing \u2014 watch for selective interpretation bias."
    );
  }
  const criticalAgent = {
    agentId: "CRITICAL_THINKING",
    agentName: isVi ? "H\u1ED9i \u0111\u1ED3ng T\u01B0 duy Ph\u1EA3n bi\u1EC7n" : "Critical Thinking Council",
    roleTitle: isVi ? "Ki\u1EC3m to\xE1n Thi\xEAn ki\u1EBFn & Logic" : "Bias & Logic Audit",
    status: "COMPLETED",
    epistemicClass: "VERIFIED",
    summary: isVi ? "C\u1EA3nh gi\xE1c hi\u1EC7u \u1EE9ng Barnum (m\xF4 t\u1EA3 chung nghe c\xF3 v\u1EBB \u0111\xFAng v\u1EDBi m\u1ECDi ng\u01B0\u1EDDi) v\xE0 thi\xEAn ki\u1EBFn x\xE1c nh\u1EADn khi \u0111\u1ED1i chi\u1EBFu bi\u1EC3u t\u01B0\u1EE3ng v\u1EDBi quy\u1EBFt \u0111\u1ECBnh th\u1EF1c t\u1EBF." : "Guard against the Barnum effect and confirmation bias when pairing symbolism with real decisions.",
    arguments: [
      isVi ? 'Ph\xE9p th\u1EED ng\u01B0\u1EE3c: "N\u1EBFu b\u1ECF to\xE0n b\u1ED9 l\xE1 s\u1ED1 sang m\u1ED9t b\xEAn, c\xE1c con s\u1ED1 v\xE0 d\u1EEF li\u1EC7u th\u1EF1c t\u1EBF c\xF3 c\xF2n \u1EE7ng h\u1ED9 l\u1EF1a ch\u1ECDn n\xE0y kh\xF4ng?"' : 'Inversion test: "Ignoring all charts, do concrete facts still support this choice?"',
      isVi ? "X\xE1c \u0111\u1ECBnh 1 b\u1EB1ng ch\u1EE9ng c\u1EE5 th\u1EC3 c\xF3 th\u1EC3 l\xE0m b\u1EA1n thay \u0111\u1ED5i quy\u1EBFt \u0111\u1ECBnh (\u0111i\u1EC1u ki\u1EC7n b\xE1c b\u1ECF) \u0111\u1EC3 tr\xE1nh c\u1ED1 ch\u1EA5p." : "Write down one falsifying signal that would change your mind."
    ],
    evidenceSources: [isVi ? "Nguy\xEAn t\u1EAFc nh\u1EADn th\u1EE9c lu\u1EADn & \u0111\u1ED1i chi\u1EBFu ch\xE9o 5 h\u1ED9i \u0111\u1ED3ng" : "Epistemic audit across 5 specialist agents"],
    assumptions: [isVi ? "Ng\u01B0\u1EDDi d\xF9ng \u01B0u ti\xEAn s\u1EF1 trung th\u1EF1c h\u01A1n l\u1EDDi an \u1EE7i d\u1EC5 nghe." : "Prioritizes truth over comforting vagueness."],
    limitations: [isVi ? "\u0110\u1ED9ng c\u01A1 n\u1ED9i b\u1ED9 ph\xE2n t\xEDch c\u1EA5u tr\xFAc x\xE1c \u0111\u1ECBnh \u2014 kh\xF4ng thay th\u1EBF \u0111\u1ED1i tho\u1EA1i m\u1EDF v\u1EDBi chuy\xEAn gia ph\xE1p l\xFD/t\xE0i ch\xEDnh." : "Deterministic engine\u2014not a substitute for licensed professionals."],
    contradictionsFound: contradictions,
    actionableGuidance: [
      isVi ? "Kh\xF4ng vay n\u1EE3, \u0111\u1EA7u c\u01A1 hay \u0111\u01B0a ra quy\u1EBFt \u0111\u1ECBnh ph\xE1p l\xFD/y t\u1EBF ch\u1EC9 d\u1EF1a v\xE0o ch\u1EC9 b\xE1o bi\u1EC3u t\u01B0\u1EE3ng." : "Never take debt or make legal/medical choices solely on symbolic indicators."
    ]
  };
  const coreInsight = isVi ? `K\u1EBFt lu\u1EADn t\u1ED5ng h\u1EE3p ODF cho c\xE2u h\u1ECFi "${question}" (${domain}): ${completenessPct >= 60 ? "B\u1EA1n \u0111\xE3 c\xF3 n\u1EC1n t\u1EA3ng d\u1EEF li\u1EC7u t\u01B0\u01A1ng \u0111\u1ED1i t\u1ED1t \u0111\u1EC3 \u0111\u1ED1i chi\u1EBFu c\u1EA3 g\xF3c nh\xECn bi\u1EC3u t\u01B0\u1EE3ng l\u1EABn h\xE0nh vi." : "D\u1EEF li\u1EC7u th\u1EF1c t\u1EBF hi\u1EC7n m\u1EDBi \u0111\u1EA1t " + completenessPct + "% \u2014 n\xEAn b\u1ED5 sung h\u1ED3 s\u01A1 sinh/Big Five/S\u1ED5 c\xE1i tr\u01B0\u1EDBc khi quy\u1EBFt \u0111\u1ECBnh l\u1EDBn."} \u0110i\u1EC3m m\u1EA5u ch\u1ED1t v\u1EABn l\xE0 h\xE0nh \u0111\u1ED9ng \u0111o l\u01B0\u1EDDng \u0111\u01B0\u1EE3c, c\xF3 gi\u1EDBi h\u1EA1n r\u1EE7i ro r\xF5 r\xE0ng v\xE0 kh\xF4ng l\u1EC7 thu\u1ED9c ho\xE0n to\xE0n v\xE0o ng\xE0y gi\u1EDD sinh.` : `ODF synthesis for "${question}" (${domain}): ${completenessPct >= 60 ? "Context is reasonably grounded across symbolic and behavioral layers." : "Context completeness is " + completenessPct + "% \u2014 add missing layers before major commitments."} Real progress relies on measurable actions and explicit risk limits.`;
  const synthesisActions = [
    ...goals.length > 0 ? [isVi ? `Li\xEAn k\u1EBFt quy\u1EBFt \u0111\u1ECBnh v\u1EDBi m\u1EE5c ti\xEAu hi\u1EC7n t\u1EA1i c\u1EE7a b\u1EA1n: "${goals[0]}".` : `Tie this decision directly to your stated goal: "${goals[0]}".`] : [],
    isVi ? "L\u1EADp 3 k\u1ECBch b\u1EA3n (T\xEDch c\u1EF1c / C\u01A1 s\u1EDF / Th\u1EADn tr\u1ECDng) k\xE8m gi\u1EDBi h\u1EA1n r\u1EE7i ro ch\u1EA5p nh\u1EADn \u0111\u01B0\u1EE3c." : "Write Optimistic/Baseline/Adverse branches with clear downside limits.",
    isVi ? "L\u01B0u m\u1ED9t d\u1EF1 b\xE1o c\xF3 ng\xE0y \u0111\xE1o h\u1EA1n v\xE0o S\u1ED5 c\xE1i SHA-256 \u0111\u1EC3 t\u1EF1 ki\u1EC3m ch\u1EE9ng kh\xE1ch quan." : "Lock a dated prediction in the SHA-256 Ledger for empirical calibration.",
    ...missingList.length > 0 ? [isVi ? `B\u1ED5 sung bi\u1EBFn c\xF2n thi\u1EBFu \u01B0u ti\xEAn nh\u1EA5t: ${missingList[0]}.` : `Fill the highest-value missing input: ${missingList[0]}.`] : []
  ];
  const supremeAgent = {
    agentId: "SUPREME_SYNTHESIS",
    agentName: isVi ? "H\u1ED9i \u0111\u1ED3ng T\u1ED5ng h\u1EE3p T\u1ED1i cao" : "Supreme Synthesis Council",
    roleTitle: isVi ? "\u0110i\u1EC1u ph\u1ED1i vi\xEAn 5 l\u1EDBp ODF" : "ODF 5-Layer Integrator",
    status: "COMPLETED",
    epistemicClass: "PROBABILISTIC",
    summary: coreInsight,
    arguments: [
      isVi ? "L\u1EDBp bi\u1EC3u t\u01B0\u1EE3ng (\u0110\xF4ng/T\xE2y) ch\u1EC9 g\u1EE3i \xFD nh\u1ECBp \u0111\u1ED9 v\xE0 c\xE2u h\u1ECFi t\u1EF1 v\u1EA5n." : "Symbolic layers (East/West) strictly inform pacing and reflection.",
      isVi ? "L\u1EDBp th\u1EF1c nghi\u1EC7m (D\u1EEF li\u1EC7u/S\u1ED5 c\xE1i/Ph\u1EA3n bi\u1EC7n) m\u1EDBi l\xE0 tr\u1ECDng t\xE0i quy\u1EBFt \u0111\u1ECBnh cu\u1ED1i c\xF9ng." : "Empirical layers (Data/Ledger/Critical Thinking) remain the final decision arbiter."
    ],
    evidenceSources: [isVi ? "T\u1ED5ng h\u1EE3p t\u1EEB 6 h\u1ED9i \u0111\u1ED3ng th\xE0nh vi\xEAn (ODF Expert Engine n\u1ED9i b\u1ED9)" : "Synthesis of 6 specialist agents (Local ODF Expert Engine)"],
    assumptions: [isVi ? "T\xF4n tr\u1ECDng quy\u1EC1n t\u1EF1 ch\u1EE7 quy\u1EBFt \u0111\u1ECBnh c\u1EE7a con ng\u01B0\u1EDDi." : "Respects full human agency."],
    limitations: [
      isVi ? "\u0110\xE2y l\xE0 ph\xE2n t\xEDch thu\u1EADt to\xE1n n\u1ED9i b\u1ED9 (0 API Key), ho\xE0n to\xE0n minh b\u1EA1ch v\xE0 kh\xF4ng gi\u1EA3 m\u1EA1o m\xF4 h\xECnh LLM b\xEAn ngo\xE0i." : "Deterministic local engine (zero API key)\u2014honestly labeled, never disguised as an external LLM."
    ],
    contradictionsFound: contradictions,
    actionableGuidance: synthesisActions.slice(0, 3)
  };
  return {
    sessionId: params.sessionId || makeSessionId(),
    userId: params.userId,
    question,
    domain,
    mode: "LOCAL_EXPERT_ENGINE",
    modelVersion: LOCAL_EXPERT_MODEL_VERSION,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    overallStatus: completenessCount >= 2 ? "COMPLETED" : "INSUFFICIENT_DATA",
    dataQualityNote: isVi ? `Ch\u1EA1y b\u1EDFi ODF Expert Engine n\u1ED9i b\u1ED9 (0 API Key) \xB7 \u0110\u1ED9 \u0111\u1EA7y \u0111\u1EE7 h\u1ED3 s\u01A1 th\u1EADt: ${completenessPct}% (${completenessCount}/5 l\u1EDBp).` : `Powered by local ODF Expert Engine (zero API key) \xB7 Real context completeness: ${completenessPct}% (${completenessCount}/5 layers).`,
    agents: [
      easternAgent,
      westernAgent,
      psychAgent,
      dataAgent,
      forecastAgent,
      criticalAgent,
      supremeAgent
    ],
    synthesis: {
      coreInsight,
      convergences: [
        isVi ? "C\xE1c h\u1ED9i \u0111\u1ED3ng \u0111\u1EC1u th\u1ED1ng nh\u1EA5t \u01B0u ti\xEAn qu\u1EA3n tr\u1ECB r\u1EE7i ro v\xE0 ti\xEAu ch\xED \u0111o l\u01B0\u1EDDng th\u1EF1c t\u1EBF." : "All councils converge on risk bounds and measurable criteria.",
        isVi ? "T\xE1ch b\u1EA1ch r\xF5 r\xE0ng gi\u1EEFa l\u1EDBp \u1EA9n d\u1EE5 v\u0103n h\xF3a v\xE0 b\u1EB1ng ch\u1EE9ng \u0111\u1ECBnh l\u01B0\u1EE3ng." : "Clear separation between cultural metaphor and empirical evidence."
      ],
      divergences: contradictions.length > 0 ? contradictions : [isVi ? "Ch\u01B0a ph\xE1t hi\u1EC7n m\xE2u thu\u1EABn nghi\xEAm tr\u1ECDng gi\u1EEFa c\xE1c l\u1EDBp d\u1EEF li\u1EC7u hi\u1EC7n c\xF3." : "No critical divergence across currently provided layers."],
      verifiedFacts: verifiedList,
      symbolicThemes: [
        ...batTu ? [`B\xE1t T\u1EF1: ${batTu.dayMaster.stemName} (${batTu.dayMaster.element}, ${batTu.dayMaster.strengthEstimate}) / L\u01B0u ni\xEAn ${batTu.currentYearPillar.canChi} (${batTu.currentYearPillar.tenGodVi})`] : [],
        ...natal ? [`Chi\xEAm tinh: Sun ${natal.sunSign.nameEn}, Moon ${natal.moonSign.nameEn}`] : []
      ],
      hypotheses: hasPsych ? [isVi ? "\u0110\u1EB7c \u0111i\u1EC3m t\xE2m l\xFD/h\xE0nh vi t\u1EF1 b\xE1o c\xE1o gi\xFAp g\u1EE3i \xFD c\u1EA5u tr\xFAc th\u1EF1c thi ph\xF9 h\u1EE3p h\u01A1n." : "Self-reported traits guide execution habit design."] : [],
      unknowns: missingList,
      recommendedActions: synthesisActions,
      ethicsReminder: isVi ? "Tu\xE2n th\u1EE7 Ngh\u1ECB \u0111\u1ECBnh 147/2024/N\u0110-CP & 13/2023/N\u0110-CP: ph\xE2n t\xEDch ch\u1EC9 nh\u1EB1m m\u1EE5c \u0111\xEDch t\u1EF1 chi\xEAm nghi\u1EC7m, ph\u1EA3n bi\u1EC7n logic v\xE0 h\u1ED7 tr\u1EE3 qu\u1EA3n tr\u1ECB quy\u1EBFt \u0111\u1ECBnh \u2014 kh\xF4ng m\xEA t\xEDn d\u1ECB \u0111oan, kh\xF4ng cam \u0111oan t\u01B0\u01A1ng lai hay thay th\u1EBF t\u01B0 v\u1EA5n chuy\xEAn m\xF4n." : "Designed for self-reflection, structured critical thinking, and risk-aware decisions \u2014 never superstition or certainty over fate."
    }
  };
}

// server/geminiCouncil.ts
import crypto4 from "crypto";
import { GoogleGenAI } from "@google/genai";
var COUNCIL_MODEL = "gemini-helium";
function getGeminiApiKey() {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    process.env.GOOGLE_API_KEY
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const cleaned = raw.trim().replace(/^['"]+|['"]+$/g, "").trim();
    if (cleaned.length > 0) return cleaned;
  }
  return "";
}
function isGeminiConfigured() {
  return getGeminiApiKey().length > 10;
}
var COUNCIL_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    overallStatus: { type: "string", enum: ["COMPLETED", "INSUFFICIENT_DATA"] },
    dataQualityNote: { type: "string" },
    agents: {
      type: "array",
      items: {
        type: "object",
        properties: {
          agentId: {
            type: "string",
            enum: [
              "EASTERN_METAPHYSICS",
              "WESTERN_ASTROLOGY",
              "HUMAN_PSYCHOLOGY",
              "DATA_INTELLIGENCE",
              "FORECASTING",
              "CRITICAL_THINKING",
              "SUPREME_SYNTHESIS"
            ]
          },
          agentName: { type: "string" },
          roleTitle: { type: "string" },
          status: { type: "string", enum: ["COMPLETED", "INSUFFICIENT_DATA"] },
          epistemicClass: {
            type: "string",
            enum: ["VERIFIED", "PROBABILISTIC", "SYMBOLIC", "HYPOTHESIS", "UNKNOWN"]
          },
          summary: { type: "string" },
          arguments: { type: "array", items: { type: "string" } },
          evidenceSources: { type: "array", items: { type: "string" } },
          assumptions: { type: "array", items: { type: "string" } },
          limitations: { type: "array", items: { type: "string" } },
          contradictionsFound: { type: "array", items: { type: "string" } },
          actionableGuidance: { type: "array", items: { type: "string" } }
        },
        required: [
          "agentId",
          "agentName",
          "roleTitle",
          "status",
          "epistemicClass",
          "summary",
          "arguments",
          "evidenceSources",
          "assumptions",
          "limitations",
          "contradictionsFound",
          "actionableGuidance"
        ]
      }
    },
    synthesis: {
      type: "object",
      properties: {
        coreInsight: { type: "string" },
        convergences: { type: "array", items: { type: "string" } },
        divergences: { type: "array", items: { type: "string" } },
        verifiedFacts: { type: "array", items: { type: "string" } },
        symbolicThemes: { type: "array", items: { type: "string" } },
        hypotheses: { type: "array", items: { type: "string" } },
        unknowns: { type: "array", items: { type: "string" } },
        recommendedActions: { type: "array", items: { type: "string" } },
        ethicsReminder: { type: "string" }
      },
      required: [
        "coreInsight",
        "convergences",
        "divergences",
        "verifiedFacts",
        "symbolicThemes",
        "hypotheses",
        "unknowns",
        "recommendedActions",
        "ethicsReminder"
      ]
    }
  },
  required: ["overallStatus", "dataQualityNote", "agents", "synthesis"]
};
async function runLiveGeminiCouncil(params) {
  if (!isGeminiConfigured()) {
    const err = new Error("GEMINI_API_KEY_NOT_CONFIGURED");
    err.code = "GEMINI_API_KEY_NOT_CONFIGURED";
    throw err;
  }
  const ai = new GoogleGenAI({
    apiKey: getGeminiApiKey(),
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
  const langLabel = params.language === "en" ? "English" : "Ti\u1EBFng Vi\u1EC7t";
  const systemInstruction = [
    `You are the Multi-Agent Destiny Council orchestrator for Thi\xEAn M\u1EC7nh AI (Omni Destiny Intelligence).`,
    `Respond STRICTLY in ${langLabel}. Output valid JSON conforming to the provided schema.`,
    `Generate EXACTLY 7 distinct agent outputs in order:`,
    `1. EASTERN_METAPHYSICS (T\u1EED Vi, B\xE1t T\u1EF1, Kinh D\u1ECBch - ALWAYS classify as SYMBOLIC)`,
    `2. WESTERN_ASTROLOGY (Tropical Natal Chart & Transits - ALWAYS classify as SYMBOLIC)`,
    `3. HUMAN_PSYCHOLOGY (Big Five, behavior, resilience - HYPOTHESIS unless clinically verified)`,
    `4. DATA_INTELLIGENCE (data quality audit, measurable variables, sample sizes - VERIFIED/UNKNOWN)`,
    `5. FORECASTING (probabilistic scenario framing, uncertainty - PROBABILISTIC; NEVER invent arbitrary percentages without empirical basis)`,
    `6. CRITICAL_THINKING (detects Barnum effect, confirmation bias, missing evidence, contradictions)`,
    `7. SUPREME_SYNTHESIS (integrates clearly separating VERIFIED, PROBABILISTIC, SYMBOLIC, HYPOTHESIS, UNKNOWN)`,
    `Ethics & Legal Compliance rules (NON-NEGOTIABLE, Vietnam Cyber Security Law 2018, PDPL 91/2025/QH15, Decree 147/2024/N\u0110-CP, Decree 38/2021/N\u0110-CP Art. 14 & Penal Code Art. 320):`,
    `- Frame ALL Eastern/Western metaphysics strictly as cultural reflection and philosophical symbolism \u2014 never superstition ("m\xEA t\xEDn d\u1ECB \u0111oan").`,
    `- Never predict death, lifespan, severe illness, disaster, guaranteed wealth, or betrayal.`,
    `- Never recommend rituals, talismans, "gi\u1EA3i h\u1EA1n", "c\xFAng sao", "b\xF9a ng\u1EA3i", or paid fortune-fixing.`,
    `- Never solicit donations, payments, or link outcomes/advice to voluntary contributions.`,
    `- Never label other people as dangerous/toxic/ti\u1EC3u nh\xE2n based on birth date or zodiac.`,
    `- Never advise stopping medical treatment, taking debt, gambling, or divorcing based on astrology/metaphysics.`,
    `- Never use fear-mongering language or claim certainty over fate.`,
    `- Never reveal hidden chain-of-thought; only provide auditable arguments, assumptions, sources, and limitations.`,
    `- If context data is insufficient to answer a specific factual claim, explicitly set status to INSUFFICIENT_DATA.`
  ].join("\n");
  const inputPayload = JSON.stringify(
    {
      question: params.question,
      domain: params.domain,
      providedContext: params.contextSnapshot
    },
    null,
    2
  );
  const interaction = await ai.interactions.create({
    model: COUNCIL_MODEL,
    system_instruction: systemInstruction,
    input: inputPayload,
    store: false,
    generation_config: {
      thinking_level: "low"
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: COUNCIL_RESPONSE_SCHEMA
    }
  });
  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error("EMPTY_GEMINI_RESPONSE");
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("INVALID_JSON_FROM_GEMINI");
  }
  const distinctIds = new Set(Array.isArray(parsed.agents) ? parsed.agents.map((a) => a.agentId) : []);
  if (!Array.isArray(parsed.agents) || parsed.agents.length !== 7 || distinctIds.size !== 7 || !parsed.synthesis) {
    throw new Error("INVALID_COUNCIL_STRUCTURE");
  }
  const sanitizedAgents = parsed.agents.map((ag) => {
    if (ag.agentId === "EASTERN_METAPHYSICS" || ag.agentId === "WESTERN_ASTROLOGY") {
      return { ...ag, epistemicClass: "SYMBOLIC" };
    }
    return ag;
  });
  return {
    sessionId: `CS-${crypto4.randomBytes(4).toString("hex").toUpperCase()}`,
    userId: params.userId,
    question: params.question,
    domain: params.domain,
    mode: "LIVE_GEMINI",
    modelVersion: COUNCIL_MODEL,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    ...parsed,
    agents: sanitizedAgents
  };
}

// server/aiGateway.ts
var DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
var DEFAULT_OPENAI_MODEL = "gpt-4o-mini";
var agentSchema = z.object({
  agentId: z.enum([
    "EASTERN_METAPHYSICS",
    "WESTERN_ASTROLOGY",
    "HUMAN_PSYCHOLOGY",
    "DATA_INTELLIGENCE",
    "FORECASTING",
    "CRITICAL_THINKING",
    "SUPREME_SYNTHESIS"
  ]),
  agentName: z.string().min(1).max(160),
  roleTitle: z.string().min(1).max(160),
  status: z.enum(["COMPLETED", "INSUFFICIENT_DATA"]),
  epistemicClass: z.enum(["VERIFIED", "PROBABILISTIC", "SYMBOLIC", "HYPOTHESIS", "UNKNOWN"]),
  summary: z.string().max(1500),
  arguments: z.array(z.string().max(800)).max(10),
  evidenceSources: z.array(z.string().max(300)).max(10),
  assumptions: z.array(z.string().max(400)).max(8),
  limitations: z.array(z.string().max(400)).max(8),
  contradictionsFound: z.array(z.string().max(400)).max(8),
  actionableGuidance: z.array(z.string().max(500)).max(8)
});
var REQUIRED_AGENT_IDS = [
  "EASTERN_METAPHYSICS",
  "WESTERN_ASTROLOGY",
  "HUMAN_PSYCHOLOGY",
  "DATA_INTELLIGENCE",
  "FORECASTING",
  "CRITICAL_THINKING",
  "SUPREME_SYNTHESIS"
];
var llmCouncilPayloadSchema = z.object({
  overallStatus: z.enum(["COMPLETED", "INSUFFICIENT_DATA"]),
  dataQualityNote: z.string().max(1e3),
  agents: z.array(agentSchema).length(7).refine(
    (arr) => new Set(arr.map((a) => a.agentId)).size === REQUIRED_AGENT_IDS.length,
    { message: "Agents must contain all 7 distinct specialist IDs." }
  ),
  synthesis: z.object({
    coreInsight: z.string().max(2e3),
    convergences: z.array(z.string().max(500)).max(10),
    divergences: z.array(z.string().max(500)).max(10),
    verifiedFacts: z.array(z.string().max(500)).max(12),
    symbolicThemes: z.array(z.string().max(500)).max(12),
    hypotheses: z.array(z.string().max(500)).max(12),
    unknowns: z.array(z.string().max(500)).max(12),
    recommendedActions: z.array(z.string().max(500)).max(10),
    ethicsReminder: z.string().max(1e3)
  })
});
function normalizeAiBaseUrl(rawUrl) {
  return rawUrl.trim().replace(/\/+$/, "").replace(/\/chat\/completions$/i, "").replace(/\/+$/, "");
}
function isSafeAiBaseUrl(rawUrl) {
  try {
    const parsed = new URL(normalizeAiBaseUrl(rawUrl));
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (!host) return false;
    if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "0.0.0.0" || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) {
      return false;
    }
    if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) return false;
    if (host.includes(":")) {
      if (/^(fc|fd|fe[89ab]|::ffff:|0*:0*:0*:0*:0*:0*:0*:0*$)/i.test(host)) return false;
    }
    if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host) || /^0\./.test(host)) {
      return false;
    }
    const match172 = /^172\.(\d{1,3})\./.exec(host);
    if (match172 && Number(match172[1]) >= 16 && Number(match172[1]) <= 31) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
function isOpenAiCompatConfigured() {
  const key = process.env.AI_API_KEY?.trim();
  if (!key || key.length < 10) return false;
  const baseUrl = normalizeAiBaseUrl(process.env.AI_BASE_URL?.trim() || DEFAULT_OPENAI_BASE_URL);
  return isSafeAiBaseUrl(baseUrl);
}
function getAiGatewayStatus() {
  const openaiCompat = isOpenAiCompatConfigured();
  const gemini = isGeminiConfigured();
  if (openaiCompat) {
    const model = process.env.AI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
    let hostLabel = "OpenAI-Compatible";
    try {
      hostLabel = new URL(process.env.AI_BASE_URL?.trim() || DEFAULT_OPENAI_BASE_URL).hostname;
    } catch {
    }
    return {
      providerMode: "OPENAI_COMPAT",
      providerLabel: hostLabel,
      geminiConfigured: gemini,
      openaiCompatConfigured: true,
      localEngineAvailable: true,
      modelName: model
    };
  }
  if (gemini) {
    return {
      providerMode: "GEMINI",
      providerLabel: "Google Gemini",
      geminiConfigured: true,
      openaiCompatConfigured: false,
      localEngineAvailable: true,
      modelName: COUNCIL_MODEL
    };
  }
  return {
    providerMode: "LOCAL_ENGINE",
    providerLabel: "ODF Expert Engine",
    geminiConfigured: false,
    openaiCompatConfigured: false,
    localEngineAvailable: true,
    modelName: LOCAL_EXPERT_MODEL_VERSION
  };
}
async function runOpenAiCompatCouncil(params) {
  const apiKey = process.env.AI_API_KEY.trim();
  const baseUrl = normalizeAiBaseUrl(process.env.AI_BASE_URL?.trim() || DEFAULT_OPENAI_BASE_URL);
  const model = process.env.AI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
  if (!isSafeAiBaseUrl(baseUrl)) {
    throw new Error("UNSAFE_AI_BASE_URL");
  }
  const langLabel = params.language === "en" ? "English" : "Ti\u1EBFng Vi\u1EC7t";
  const systemPrompt = [
    `You are the Multi-Agent Destiny Council orchestrator for Thi\xEAn M\u1EC7nh AI (Omni Destiny Intelligence).`,
    `Respond STRICTLY in ${langLabel} as a valid JSON object ONLY (no markdown fences).`,
    `JSON keys: overallStatus ("COMPLETED"|"INSUFFICIENT_DATA"), dataQualityNote (string), agents (array of EXACTLY 7 objects with agentId, agentName, roleTitle, status, epistemicClass, summary, arguments[], evidenceSources[], assumptions[], limitations[], contradictionsFound[], actionableGuidance[]), synthesis ({ coreInsight, convergences[], divergences[], verifiedFacts[], symbolicThemes[], hypotheses[], unknowns[], recommendedActions[], ethicsReminder }).`,
    `Exact 7 agentIds in order: EASTERN_METAPHYSICS (SYMBOLIC), WESTERN_ASTROLOGY (SYMBOLIC), HUMAN_PSYCHOLOGY (HYPOTHESIS), DATA_INTELLIGENCE (VERIFIED|UNKNOWN), FORECASTING (PROBABILISTIC), CRITICAL_THINKING (VERIFIED), SUPREME_SYNTHESIS (PROBABILISTIC).`,
    `Ethics & Vietnam Decree 147/2024: cultural symbolism only, no superstition, no death/disaster/guaranteed wealth predictions, no rituals, no medical/legal/debt advice from metaphysics, never invent fake percentages.`
  ].join("\n");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25e3);
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.35,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: JSON.stringify({
              question: params.question,
              domain: params.domain,
              providedContext: params.contextSnapshot
            })
          }
        ]
      })
    });
    if (!res.ok) {
      throw new Error(`OPENAI_COMPAT_HTTP_${res.status}`);
    }
    const data = await res.json();
    const raw = data.choices?.[0]?.message?.content?.trim();
    if (!raw) throw new Error("EMPTY_OPENAI_COMPAT_RESPONSE");
    const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = llmCouncilPayloadSchema.parse(JSON.parse(cleaned));
    const sanitizedAgents = parsed.agents.map((ag) => {
      if (ag.agentId === "EASTERN_METAPHYSICS" || ag.agentId === "WESTERN_ASTROLOGY") {
        return { ...ag, epistemicClass: "SYMBOLIC" };
      }
      return ag;
    });
    return {
      sessionId: `CS-${crypto5.randomBytes(4).toString("hex").toUpperCase()}`,
      userId: params.userId,
      question: params.question,
      domain: params.domain,
      mode: "LIVE_OPENAI_COMPAT",
      modelVersion: model,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      ...parsed,
      agents: sanitizedAgents
    };
  } finally {
    clearTimeout(timer);
  }
}
async function runSmartCouncilGateway(params) {
  const birth = params.workspace.birthProfile;
  const batTu = birth ? calculateBatTu(birth) : null;
  const tuVi = birth ? calculateTuVi(birth) : null;
  const natal = birth ? calculateNatalChart(birth) : null;
  const evalStats = evaluatePredictions(params.workspace.predictions);
  const serverContextSnapshot = {
    birthProfile: birth ? {
      date: `${birth.year}-${String(birth.month).padStart(2, "0")}-${String(birth.day).padStart(2, "0")}`,
      time: `${String(birth.hour).padStart(2, "0")}:${String(birth.minute).padStart(2, "0")}`,
      inputType: birth.inputType,
      timeCertainty: birth.timeCertainty,
      goals: birth.currentGoals.slice(0, 5)
    } : "INSUFFICIENT_DATA",
    batTu: batTu ? {
      dayMaster: `${batTu.dayMaster.stemName} (${batTu.dayMaster.element}, ${batTu.dayMaster.strengthEstimate})`,
      favorableElements: batTu.dayMaster.favorableElements,
      currentYearPillar: `${batTu.currentYearPillar.canChi} (${batTu.currentYearPillar.tenGodVi})`,
      currentMonthPillar: `${batTu.currentMonthPillar.canChi} (${batTu.currentMonthPillar.tenGodVi})`,
      elementDistribution: batTu.elementDistribution
    } : "INSUFFICIENT_DATA",
    tuVi: tuVi ? {
      menhBranch: tuVi.menhBranchName,
      cuc: tuVi.cucName,
      napAm: tuVi.napAm,
      annualLimitBranch: tuVi.annualLimitBranch
    } : "INSUFFICIENT_DATA",
    westernAstrology: natal ? {
      sunSign: natal.sunSign.nameEn,
      moonSign: natal.moonSign.nameEn,
      ascendant: natal.ascendant.sign.nameEn,
      elementBalance: natal.elementBalance
    } : "INSUFFICIENT_DATA",
    bigFive: params.workspace.bigFive ?? "INSUFFICIENT_DATA",
    behavior: params.workspace.behavior ?? "INSUFFICIENT_DATA",
    forecastLedger: {
      totalPredictions: evalStats.totalPredictions,
      verifiedCount: evalStats.verifiedCount,
      brierScore: evalStats.brierScore,
      accuracyAt50: evalStats.accuracyAt50
    }
  };
  const buildLocal = () => runLocalExpertCouncil({
    userId: params.userId,
    question: params.question.trim(),
    domain: params.domain,
    language: params.language,
    birth,
    batTu,
    tuVi,
    natal,
    bigFive: params.workspace.bigFive,
    behavior: params.workspace.behavior,
    predictions: params.workspace.predictions,
    sessionId: `CS-${crypto5.randomBytes(4).toString("hex").toUpperCase()}`
  });
  if (params.enginePreference === "local") {
    return { session: buildLocal(), fallbackUsed: false };
  }
  const status = getAiGatewayStatus();
  if (status.providerMode === "LOCAL_ENGINE" || !params.hasExternalAiConsent) {
    return {
      session: buildLocal(),
      fallbackUsed: false,
      fallbackReason: status.providerMode === "LOCAL_ENGINE" ? void 0 : "NO_EXTERNAL_AI_CONSENT"
    };
  }
  const llmParams = {
    userId: params.userId,
    question: params.question.trim(),
    domain: params.domain,
    language: params.language,
    contextSnapshot: serverContextSnapshot
  };
  if (status.providerMode === "OPENAI_COMPAT") {
    try {
      const session = await runOpenAiCompatCouncil(llmParams);
      return { session, fallbackUsed: false };
    } catch (err) {
      console.error("OpenAI-compatible gateway failed, falling back to local engine:", err);
      if (status.geminiConfigured) {
        try {
          const gemSession = await runLiveGeminiCouncil(llmParams);
          return { session: gemSession, fallbackUsed: true, fallbackReason: "PRIMARY_PROVIDER_UNAVAILABLE" };
        } catch (err2) {
          console.error("Gemini fallback also failed:", err2);
        }
      }
      return {
        session: buildLocal(),
        fallbackUsed: true,
        fallbackReason: "UPSTREAM_LLM_UNAVAILABLE"
      };
    }
  }
  try {
    const session = await runLiveGeminiCouncil(llmParams);
    return { session, fallbackUsed: false };
  } catch (err) {
    console.error("Gemini gateway failed, falling back to local engine:", err);
    return {
      session: buildLocal(),
      fallbackUsed: true,
      fallbackReason: "UPSTREAM_LLM_UNAVAILABLE"
    };
  }
}

// server/physiognomy.ts
import crypto6 from "crypto";
import { GoogleGenAI as GoogleGenAI2 } from "@google/genai";
import { z as z2 } from "zod";
var PHYSIOGNOMY_MODEL = "gemini-helium";
var MAX_PHYSIOGNOMY_IMAGES = 3;
var MAX_IMAGE_BYTES = 15e5;
var ALLOWED_MIMES = /* @__PURE__ */ new Set(["image/jpeg", "image/png", "image/webp"]);
var cachedAiClient = null;
var cachedApiKey = "";
function getGeminiClient() {
  const key = getGeminiApiKey();
  if (!cachedAiClient || cachedApiKey !== key) {
    cachedAiClient = new GoogleGenAI2({
      apiKey: key,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    cachedApiKey = key;
  }
  return cachedAiClient;
}
function verifyImageMagicBytes(buffer, declaredMime) {
  if (!buffer || buffer.length < 12) return false;
  const mime = declaredMime.toLowerCase();
  if (mime === "image/jpeg") {
    return buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255;
  }
  if (mime === "image/png") {
    return buffer[0] === 137 && buffer[1] === 80 && buffer[2] === 78 && buffer[3] === 71 && buffer[4] === 13 && buffer[5] === 10 && buffer[6] === 26 && buffer[7] === 10;
  }
  if (mime === "image/webp") {
    return buffer[0] === 82 && buffer[1] === 73 && buffer[2] === 70 && buffer[3] === 70 && buffer[8] === 87 && buffer[9] === 69 && buffer[10] === 66 && buffer[11] === 80;
  }
  return false;
}
function decodeAndValidatePortrait(input) {
  const mime = input.mimeType.trim().toLowerCase() === "image/jpg" ? "image/jpeg" : input.mimeType.trim().toLowerCase();
  if (!ALLOWED_MIMES.has(mime)) {
    return { ok: false, code: "UNSUPPORTED_MIME", message: "Ch\u1EC9 h\u1ED7 tr\u1EE3 \u1EA3nh JPEG, PNG ho\u1EB7c WebP." };
  }
  let raw = input.dataBase64.trim();
  const dataUrlMatch = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(raw);
  if (dataUrlMatch) {
    raw = dataUrlMatch[2];
  }
  const cleanBase64 = raw.replace(/\s+/g, "");
  if (!cleanBase64 || cleanBase64.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanBase64)) {
    return { ok: false, code: "INVALID_BASE64", message: "D\u1EEF li\u1EC7u \u1EA3nh kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  const approxBytes = Math.floor(cleanBase64.length * 3 / 4);
  if (approxBytes > MAX_IMAGE_BYTES) {
    return { ok: false, code: "IMAGE_TOO_LARGE", message: "M\u1ED7i \u1EA3nh t\u1ED1i \u0111a 1.5MB sau khi n\xE9n." };
  }
  const buffer = Buffer.from(cleanBase64, "base64");
  if (buffer.length > MAX_IMAGE_BYTES) {
    return { ok: false, code: "IMAGE_TOO_LARGE", message: "M\u1ED7i \u1EA3nh t\u1ED1i \u0111a 1.5MB sau khi n\xE9n." };
  }
  if (!verifyImageMagicBytes(buffer, mime)) {
    return { ok: false, code: "INVALID_IMAGE_SIGNATURE", message: "T\u1EC7p t\u1EA3i l\xEAn kh\xF4ng \u0111\xFAng \u0111\u1ECBnh d\u1EA1ng \u1EA3nh th\u1EF1c t\u1EBF." };
  }
  return {
    ok: true,
    mimeType: mime,
    cleanBase64,
    byteLength: buffer.length
  };
}
var physiognomyRequestSchema = z2.object({
  language: z2.enum(["vi", "en"]).default("vi"),
  consentAccepted: z2.literal(true),
  images: z2.array(
    z2.object({
      angle: z2.enum(["front", "left45", "right45"]),
      mimeType: z2.string().min(6).max(32),
      dataBase64: z2.string().min(100).max(22e5)
    })
  ).min(1).max(MAX_PHYSIOGNOMY_IMAGES).refine(
    (arr) => new Set(arr.map((i) => i.angle)).size === arr.length,
    { message: "Duplicate capture angles are not allowed." }
  ),
  birthContext: z2.object({
    dayMasterElement: z2.string().max(32).optional(),
    weakestElement: z2.string().max(32).optional(),
    strongestElement: z2.string().max(32).optional(),
    tuViMenhStars: z2.string().max(120).optional(),
    lifePath: z2.number().int().min(1).max(33).optional()
  }).optional()
});
var PHYSIOGNOMY_JSON_SCHEMA = {
  type: "object",
  properties: {
    faceDetected: { type: "boolean" },
    imageQualitySummary: { type: "string" },
    anglesReceived: { type: "array", items: { type: "string" } },
    retakeAdvice: { type: "array", items: { type: "string" } },
    elementArchetype: {
      type: "object",
      properties: {
        primaryElement: { type: "string", enum: ["Kim", "M\u1ED9c", "Th\u1EE7y", "H\u1ECFa", "Th\u1ED5", "Ch\u01B0a \u0111\u1EE7 d\u1EEF li\u1EC7u"] },
        secondaryElement: { type: "string" },
        faceShape: { type: "string" },
        visualEvidence: { type: "string" },
        classicalInterpretation: { type: "string" }
      },
      required: ["primaryElement", "secondaryElement", "faceShape", "visualEvidence", "classicalInterpretation"]
    },
    tamDinh: {
      type: "array",
      items: {
        type: "object",
        properties: {
          zone: { type: "string", enum: ["Th\u01B0\u1EE3ng \u0110\xECnh", "Trung \u0110\xECnh", "H\u1EA1 \u0110\xECnh"] },
          span: { type: "string" },
          status: { type: "string", enum: ["OBSERVED", "PARTIAL", "UNOBSERVABLE"] },
          visualObservation: { type: "string" },
          symbolicMeaning: { type: "string" },
          proportionNote: { type: "string" }
        },
        required: ["zone", "span", "status", "visualObservation", "symbolicMeaning", "proportionNote"]
      }
    },
    nguQuan: {
      type: "array",
      items: {
        type: "object",
        properties: {
          organ: { type: "string" },
          classicalName: { type: "string" },
          status: { type: "string", enum: ["OBSERVED", "PARTIAL", "UNOBSERVABLE"] },
          visualObservation: { type: "string" },
          classicalMeaning: { type: "string" },
          temperamentReflection: { type: "string" }
        },
        required: [
          "organ",
          "classicalName",
          "status",
          "visualObservation",
          "classicalMeaning",
          "temperamentReflection"
        ]
      }
    },
    twelvePalaces: {
      type: "array",
      items: {
        type: "object",
        properties: {
          palace: { type: "string" },
          area: { type: "string" },
          status: { type: "string", enum: ["OBSERVED", "PARTIAL", "UNOBSERVABLE"] },
          observation: { type: "string" },
          symbolicReading: { type: "string" }
        },
        required: ["palace", "area", "status", "observation", "symbolicReading"]
      }
    },
    tuongMenhCrossCheck: {
      type: "object",
      properties: {
        hasBirthContext: { type: "boolean" },
        alignmentLabel: { type: "string" },
        synthesis: { type: "string" }
      },
      required: ["hasBirthContext", "alignmentLabel", "synthesis"]
    },
    keyStrengths: { type: "array", items: { type: "string" } },
    growthSuggestions: { type: "array", items: { type: "string" } },
    limitationsAndHonesty: { type: "array", items: { type: "string" } },
    ethicsNote: { type: "string" }
  },
  required: [
    "faceDetected",
    "imageQualitySummary",
    "anglesReceived",
    "retakeAdvice",
    "elementArchetype",
    "tamDinh",
    "nguQuan",
    "twelvePalaces",
    "tuongMenhCrossCheck",
    "keyStrengths",
    "growthSuggestions",
    "limitationsAndHonesty",
    "ethicsNote"
  ]
};
function inferStreamStage(charsReceived) {
  if (charsReceived < 280) return "scanning_features";
  if (charsReceived < 1500) return "mapping_palaces";
  return "cross_checking";
}
function extractInteractionText(interaction) {
  if (!interaction || typeof interaction !== "object") return "";
  const obj = interaction;
  if (typeof obj.output_text === "string" && obj.output_text.trim()) {
    return obj.output_text.trim();
  }
  if (!Array.isArray(obj.steps)) return "";
  const chunks = [];
  for (let i = obj.steps.length - 1; i >= 0; i--) {
    const step = obj.steps[i];
    if (step?.type === "model_output" && Array.isArray(step.content)) {
      const part = step.content.filter((c) => c?.type === "text" && typeof c.text === "string").map((c) => c.text).join("");
      if (part) chunks.unshift(part);
    } else if (chunks.length > 0) {
      break;
    }
  }
  return chunks.join("").trim();
}
function parseInteractionJson(rawText) {
  const cleaned = rawText.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}
async function collectInteractionStream(stream, startedAt, onProgress) {
  let accumulated = "";
  let completedText = "";
  let completed = false;
  let lastEmit = 0;
  let streamError = null;
  for await (const rawEvent of stream) {
    const event = rawEvent;
    if (event.event_type === "error") {
      const rawCode = event.error?.code ?? event.error?.status;
      const numericStatus = typeof rawCode === "number" ? rawCode : typeof rawCode === "string" && /^\d{3}$/.test(rawCode) ? Number(rawCode) : void 0;
      streamError = {
        code: typeof rawCode === "string" ? rawCode : void 0,
        status: numericStatus,
        message: String(event.error?.message || event.message || "GEMINI_STREAM_ERROR")
      };
      break;
    }
    if (event.event_type === "step.delta" && event.delta?.type === "text" && event.delta.text) {
      accumulated += event.delta.text;
      const now = Date.now();
      if (onProgress && now - lastEmit >= 160) {
        lastEmit = now;
        onProgress({
          stage: inferStreamStage(accumulated.length),
          charsReceived: accumulated.length,
          elapsedMs: now - startedAt
        });
      }
    } else if (event.event_type === "interaction.completed") {
      completed = true;
      if (event.interaction) {
        const fallback = extractInteractionText(event.interaction);
        if (fallback) completedText = fallback;
      }
    }
  }
  return {
    text: (accumulated.trim() || completedText).trim(),
    completed,
    streamError
  };
}
function finalizeAnalysis(rawText, angleList, hasBirth, elapsedMs) {
  const parsed = parseInteractionJson(rawText);
  if (!parsed) {
    throw new Error("INVALID_JSON_FROM_GEMINI");
  }
  if (typeof parsed.faceDetected !== "boolean" || !Array.isArray(parsed.tamDinh) || !Array.isArray(parsed.nguQuan)) {
    throw new Error("INVALID_PHYSIOGNOMY_STRUCTURE");
  }
  return {
    analysisId: `NT-${crypto6.randomBytes(4).toString("hex").toUpperCase()}`,
    modelVersion: PHYSIOGNOMY_MODEL,
    epistemicClass: "SYMBOLIC",
    analyzedAt: (/* @__PURE__ */ new Date()).toISOString(),
    processingMs: Math.max(1, Math.round(elapsedMs)),
    faceDetected: parsed.faceDetected,
    imageQualitySummary: String(parsed.imageQualitySummary || ""),
    anglesReceived: angleList,
    retakeAdvice: Array.isArray(parsed.retakeAdvice) ? parsed.retakeAdvice.slice(0, 4) : [],
    elementArchetype: parsed.elementArchetype,
    tamDinh: parsed.tamDinh.slice(0, 3),
    nguQuan: parsed.nguQuan.slice(0, 5),
    twelvePalaces: Array.isArray(parsed.twelvePalaces) ? parsed.twelvePalaces.slice(0, 12) : [],
    tuongMenhCrossCheck: {
      hasBirthContext: hasBirth,
      alignmentLabel: String(parsed.tuongMenhCrossCheck?.alignmentLabel || ""),
      synthesis: String(parsed.tuongMenhCrossCheck?.synthesis || "")
    },
    keyStrengths: Array.isArray(parsed.keyStrengths) ? parsed.keyStrengths.slice(0, 4) : [],
    growthSuggestions: Array.isArray(parsed.growthSuggestions) ? parsed.growthSuggestions.slice(0, 4) : [],
    limitationsAndHonesty: Array.isArray(parsed.limitationsAndHonesty) ? parsed.limitationsAndHonesty.slice(0, 5) : [],
    ethicsNote: String(parsed.ethicsNote || "")
  };
}
async function runPhysiognomyAnalysis(params) {
  if (!isGeminiConfigured()) {
    const err = new Error("GEMINI_API_KEY_NOT_CONFIGURED");
    err.code = "GEMINI_API_KEY_NOT_CONFIGURED";
    throw err;
  }
  const startedAt = Date.now();
  const ai = getGeminiClient();
  const langLabel = params.language === "en" ? "English" : "Ti\u1EBFng Vi\u1EC7t";
  const angleList = params.images.map((i) => i.angle);
  const hasBirth = Boolean(
    params.birthContext && (params.birthContext.dayMasterElement || params.birthContext.tuViMenhStars || params.birthContext.lifePath)
  );
  const systemInstruction = [
    `Classical Eastern Physiognomy analyst (Ma Y & Li\u1EC5u Trang Th\u1EA7n T\u01B0\u1EDBng) for Thi\xEAn M\u1EC7nh AI. Respond strictly in ${langLabel} as valid JSON matching schema.`,
    `ACCURACY & NO FABRICATION:`,
    `- Describe ONLY clearly visible contours, ratios, and features in the image(s). Never guess hidden areas.`,
    `- Hair/glasses/shadow/missing side angle -> set status="UNOBSERVABLE" (or "PARTIAL") and state why concisely.`,
    `- If no clear human face is visible -> faceDetected=false, explain in imageQualitySummary, list retakeAdvice, all statuses="UNOBSERVABLE".`,
    `- Separate visualObservation (objective shape) from classicalMeaning/symbolicReading (cultural symbolism). No fake mm measurements or fortune %.`,
    `BREVITY FOR SPEED & CLARITY: Keep every text field crisp and punchy (1 concise sentence max, 12-28 words; zero repetition).`,
    `SECTIONS: tamDinh (3: Th\u01B0\u1EE3ng \u0110\xECnh, Trung \u0110\xECnh, H\u1EA1 \u0110\xECnh), nguQuan (5: Tai/Th\xEDnh Quan, L\xF4ng m\xE0y/B\u1EA3o Th\u1ECD Quan, M\u1EAFt/Gi\xE1m S\xE1t Quan, M\u0169i/Th\u1EA9m Bi\u1EC7n Quan, Mi\u1EC7ng/Xu\u1EA5t N\u1EA1p Quan), twelvePalaces (12 classical palaces), elementArchetype (Kim/M\u1ED9c/Th\u1EE7y/H\u1ECFa/Th\u1ED5 or "Ch\u01B0a \u0111\u1EE7 d\u1EEF li\u1EC7u"), keyStrengths (3), growthSuggestions (3), limitationsAndHonesty (2-3).`,
    `tuongMenhCrossCheck: ${hasBirth ? "Compare outer facial element vs provided birthContext (T\u01B0\u01A1ng sinh/T\u01B0\u01A1ng h\u1EE3p/B\u1ED5 khuy\u1EBFt)." : "Set hasBirthContext=false and briefly invite entering birth data."}`,
    `ETHICS (Decree 147/2024 & 13/2023): Cultural reflection only; never predict lifespan, illness, curses, criminality, or guaranteed wealth; avoid body-shaming.`
  ].join("\n");
  const inputBlocks = [];
  for (const img of params.images) {
    inputBlocks.push({
      type: "text",
      text: img.angle === "front" ? "FRONT 0\xB0" : img.angle === "left45" ? "LEFT ~45\xB0" : "RIGHT ~45\xB0"
    });
    inputBlocks.push({
      type: "image",
      mime_type: img.mimeType,
      data: img.cleanBase64
    });
  }
  inputBlocks.push({
    type: "text",
    text: JSON.stringify({
      angles: angleList,
      lang: params.language,
      birth: hasBirth ? params.birthContext : null
    })
  });
  if (params.onProgress) {
    params.onProgress({ stage: "scanning_features", charsReceived: 0, elapsedMs: Date.now() - startedAt });
    const stream = await ai.interactions.create({
      model: PHYSIOGNOMY_MODEL,
      system_instruction: systemInstruction,
      input: inputBlocks,
      store: false,
      stream: true,
      generation_config: {
        thinking_level: "minimal"
      },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: PHYSIOGNOMY_JSON_SCHEMA
      }
    });
    const { text: streamText, completed, streamError } = await collectInteractionStream(stream, startedAt, params.onProgress);
    if (streamText && parseInteractionJson(streamText)) {
      return finalizeAnalysis(streamText, angleList, hasBirth, Date.now() - startedAt);
    }
    if (streamError) {
      if (streamError.status === 401 || streamError.status === 403 || streamError.status === 429 || /API_KEY_INVALID|PERMISSION_DENIED|RESOURCE_EXHAUSTED/i.test(streamError.message)) {
        const err = new Error(streamError.message);
        if (streamError.status) err.status = streamError.status;
        if (streamError.code) err.code = streamError.code;
        throw err;
      }
      console.warn("Physiognomy stream returned error, retrying non-streaming:", streamError.message);
    } else if (streamText && !completed) {
      console.warn("Physiognomy stream truncated mid-JSON, retrying non-streaming");
    }
    params.onProgress({ stage: "mapping_palaces", charsReceived: 0, elapsedMs: Date.now() - startedAt });
  }
  const interaction = await ai.interactions.create({
    model: PHYSIOGNOMY_MODEL,
    system_instruction: systemInstruction,
    input: inputBlocks,
    store: false,
    generation_config: {
      thinking_level: params.onProgress ? "low" : "minimal"
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: PHYSIOGNOMY_JSON_SCHEMA
    }
  });
  const text = extractInteractionText(interaction);
  if (!text) {
    throw new Error("EMPTY_GEMINI_RESPONSE");
  }
  return finalizeAnalysis(text, angleList, hasBirth, Date.now() - startedAt);
}

// server/palmistry.ts
import crypto7 from "crypto";
import { GoogleGenAI as GoogleGenAI3 } from "@google/genai";
import { z as z3 } from "zod";
var PALMISTRY_MODEL = "gemini-helium";
var MAX_PALMISTRY_IMAGES = 2;
var cachedAiClient2 = null;
var cachedApiKey2 = "";
function getGeminiClient2() {
  const key = getGeminiApiKey();
  if (!cachedAiClient2 || cachedApiKey2 !== key) {
    cachedAiClient2 = new GoogleGenAI3({
      apiKey: key,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    cachedApiKey2 = key;
  }
  return cachedAiClient2;
}
var palmistryRequestSchema = z3.object({
  language: z3.enum(["vi", "en"]).default("vi"),
  consentAccepted: z3.literal(true),
  dominantHand: z3.enum(["left", "right"]).default("right"),
  images: z3.array(
    z3.object({
      hand: z3.enum(["left", "right"]),
      mimeType: z3.string().min(6).max(32),
      dataBase64: z3.string().min(100).max(22e5)
    })
  ).min(1).max(MAX_PALMISTRY_IMAGES).refine(
    (arr) => new Set(arr.map((i) => i.hand)).size === arr.length,
    { message: "Duplicate palm images for the same hand are not allowed." }
  ),
  birthContext: z3.object({
    dayMasterElement: z3.string().max(32).optional(),
    weakestElement: z3.string().max(32).optional(),
    strongestElement: z3.string().max(32).optional(),
    tuViMenhStars: z3.string().max(120).optional(),
    lifePath: z3.number().int().min(1).max(33).optional()
  }).optional()
});
var PALMISTRY_JSON_SCHEMA = {
  type: "object",
  properties: {
    handDetected: { type: "boolean" },
    imageQualitySummary: { type: "string" },
    retakeAdvice: { type: "array", items: { type: "string" } },
    handArchetype: {
      type: "object",
      properties: {
        element: { type: "string", enum: ["Kim", "M\u1ED9c", "Th\u1EE7y", "H\u1ECFa", "Th\u1ED5", "Ch\u01B0a \u0111\u1EE7 d\u1EEF li\u1EC7u"] },
        westernArchetype: { type: "string" },
        palmShape: { type: "string" },
        visualEvidence: { type: "string" },
        classicalInterpretation: { type: "string" }
      },
      required: ["element", "westernArchetype", "palmShape", "visualEvidence", "classicalInterpretation"]
    },
    majorLines: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string", enum: ["life", "head", "heart", "fate"] },
          name: { type: "string" },
          classicalName: { type: "string" },
          status: { type: "string", enum: ["OBSERVED", "PARTIAL", "UNOBSERVABLE"] },
          clarityScore: { type: "number" },
          visualObservation: { type: "string" },
          symbolicMeaning: { type: "string" },
          reflectionPrompt: { type: "string" }
        },
        required: [
          "id",
          "name",
          "classicalName",
          "status",
          "clarityScore",
          "visualObservation",
          "symbolicMeaning",
          "reflectionPrompt"
        ]
      }
    },
    mounts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          mount: { type: "string" },
          planetOrElement: { type: "string" },
          location: { type: "string" },
          status: { type: "string", enum: ["OBSERVED", "PARTIAL", "UNOBSERVABLE"] },
          observation: { type: "string" },
          symbolicReading: { type: "string" }
        },
        required: ["mount", "planetOrElement", "location", "status", "observation", "symbolicReading"]
      }
    },
    dualHandSynthesis: {
      type: "object",
      properties: {
        hasBothHands: { type: "boolean" },
        innateVsAcquired: { type: "string" }
      },
      required: ["hasBothHands", "innateVsAcquired"]
    },
    palmDestinyCrossCheck: {
      type: "object",
      properties: {
        hasBirthContext: { type: "boolean" },
        alignmentLabel: { type: "string" },
        synthesis: { type: "string" }
      },
      required: ["hasBirthContext", "alignmentLabel", "synthesis"]
    },
    keyStrengths: { type: "array", items: { type: "string" } },
    growthSuggestions: { type: "array", items: { type: "string" } },
    limitationsAndHonesty: { type: "array", items: { type: "string" } },
    ethicsNote: { type: "string" }
  },
  required: [
    "handDetected",
    "imageQualitySummary",
    "retakeAdvice",
    "handArchetype",
    "majorLines",
    "mounts",
    "dualHandSynthesis",
    "palmDestinyCrossCheck",
    "keyStrengths",
    "growthSuggestions",
    "limitationsAndHonesty",
    "ethicsNote"
  ]
};
function sanitizeClarity(v) {
  const n = typeof v === "number" && Number.isFinite(v) ? v : 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}
function finalizePalmistryAnalysis(rawText, dominantHand, handsReceived, hasBirth, elapsedMs) {
  const parsed = parseInteractionJson(rawText);
  if (!parsed) {
    throw new Error("INVALID_JSON_FROM_GEMINI");
  }
  if (typeof parsed.handDetected !== "boolean" || !Array.isArray(parsed.majorLines) || !Array.isArray(parsed.mounts)) {
    throw new Error("INVALID_PALMISTRY_STRUCTURE");
  }
  const hasBothHands = handsReceived.includes("left") && handsReceived.includes("right");
  return {
    analysisId: `CT-${crypto7.randomBytes(4).toString("hex").toUpperCase()}`,
    modelVersion: PALMISTRY_MODEL,
    epistemicClass: "SYMBOLIC",
    analyzedAt: (/* @__PURE__ */ new Date()).toISOString(),
    processingMs: Math.max(1, Math.round(elapsedMs)),
    handDetected: parsed.handDetected,
    dominantHand,
    handsReceived: [...handsReceived],
    imageQualitySummary: String(parsed.imageQualitySummary || ""),
    retakeAdvice: Array.isArray(parsed.retakeAdvice) ? parsed.retakeAdvice.slice(0, 4) : [],
    handArchetype: parsed.handArchetype,
    majorLines: parsed.majorLines.slice(0, 4).map((line) => ({
      ...line,
      clarityScore: sanitizeClarity(line.clarityScore)
    })),
    mounts: parsed.mounts.slice(0, 8),
    dualHandSynthesis: {
      hasBothHands,
      innateVsAcquired: String(parsed.dualHandSynthesis?.innateVsAcquired || "")
    },
    palmDestinyCrossCheck: {
      hasBirthContext: hasBirth,
      alignmentLabel: String(parsed.palmDestinyCrossCheck?.alignmentLabel || ""),
      synthesis: String(parsed.palmDestinyCrossCheck?.synthesis || "")
    },
    keyStrengths: Array.isArray(parsed.keyStrengths) ? parsed.keyStrengths.slice(0, 4) : [],
    growthSuggestions: Array.isArray(parsed.growthSuggestions) ? parsed.growthSuggestions.slice(0, 4) : [],
    limitationsAndHonesty: Array.isArray(parsed.limitationsAndHonesty) ? parsed.limitationsAndHonesty.slice(0, 5) : [],
    ethicsNote: String(parsed.ethicsNote || "")
  };
}
async function runPalmistryAnalysis(params) {
  if (!isGeminiConfigured()) {
    const err = new Error("GEMINI_API_KEY_NOT_CONFIGURED");
    err.code = "GEMINI_API_KEY_NOT_CONFIGURED";
    throw err;
  }
  const startedAt = Date.now();
  const ai = getGeminiClient2();
  const langLabel = params.language === "en" ? "English" : "Ti\u1EBFng Vi\u1EC7t";
  const handsList = params.images.map((i) => i.hand);
  const hasBirth = Boolean(
    params.birthContext && (params.birthContext.dayMasterElement || params.birthContext.tuViMenhStars || params.birthContext.lifePath)
  );
  const systemInstruction = [
    `Classical Eastern & Modern Cultural Palmistry (T\u01B0\u1EDBng Tay / Th\u1EE7 T\u01B0\u1EDBng H\u1ECDc) analyst for Thi\xEAn M\u1EC7nh AI. Respond strictly in ${langLabel} as valid JSON matching schema.`,
    `ACCURACY & NO FABRICATION:`,
    `- Describe ONLY clearly visible palm contours, major creases, and mounts in the submitted image(s). Never invent invisible fine marks.`,
    `- Shadow/glare/blur/missing hand -> set status="UNOBSERVABLE" (or "PARTIAL") and state why concisely.`,
    `- If no open human palm is clearly visible -> handDetected=false, explain in imageQualitySummary, provide retakeAdvice, set all statuses="UNOBSERVABLE".`,
    `- Separate visualObservation (objective shape/depth/contrast) from symbolicMeaning/symbolicReading (cultural symbolism) and reflectionPrompt (constructive coaching question).`,
    `BREVITY FOR SPEED & CLARITY: Keep every text field crisp and grounded (1 concise sentence, 12-28 words; zero fluff).`,
    `SECTIONS:`,
    `- handArchetype: element (Kim/M\u1ED9c/Th\u1EE7y/H\u1ECFa/Th\u1ED5 or "Ch\u01B0a \u0111\u1EE7 d\u1EEF li\u1EC7u"), westernArchetype (Earth/Water/Air/Fire/Metal Hand).`,
    `- majorLines (4, ids: life, head, heart, fate): \u0110\u01B0\u1EDDng Sinh \u0110\u1EA1o (\u0110\u1ECBa V\u0103n), \u0110\u01B0\u1EDDng Tr\xED \u0110\u1EA1o (Nh\xE2n V\u0103n), \u0110\u01B0\u1EDDng T\xE2m \u0110\u1EA1o (Thi\xEAn V\u0103n), \u0110\u01B0\u1EDDng \u0110\u1ECBnh M\u1EC7nh (Ng\u1ECDc Tr\u1EE5 V\u0103n). Rate clarityScore 0..100.`,
    `- mounts (8): G\xF2 Kim Tinh, G\xF2 M\u1ED9c Tinh, G\xF2 Th\u1ED5 Tinh, G\xF2 Th\xE1i D\u01B0\u01A1ng, G\xF2 Th\u1EE7y Tinh, G\xF2 Th\xE1i \xC2m, G\xF2 H\u1ECFa Tinh D\u01B0\u01A1ng, G\xF2 \u0110\u1ECBa.`,
    `- dualHandSynthesis: Compare dominant (${params.dominantHand}) hand (acquired/action) vs non-dominant hand (innate/tendencies) if both supplied.`,
    `- palmDestinyCrossCheck: ${hasBirth ? "Cross-check hand element vs provided birthContext (T\u01B0\u01A1ng sinh/T\u01B0\u01A1ng h\u1EE3p/B\u1ED5 khuy\u1EBFt)." : "Set hasBirthContext=false and briefly invite entering birth data."}`,
    `CULTURAL & LEGAL SCOPE (Vietnam Decree 147/2024/N\u0110-CP & Decree 13/2023/N\u0110-CP):`,
    `- Keep interpretations strictly cultural, positive, and focused on self-reflection and mindful habits (omit medical, legal, mortality, or deterministic predictions).`,
    `- Remind users that the Life Line represents vitality rhythm and daily habits.`
  ].join("\n");
  const inputBlocks = [];
  for (const img of params.images) {
    inputBlocks.push({
      type: "text",
      text: `${img.hand === "right" ? "RIGHT PALM" : "LEFT PALM"} (${img.hand === params.dominantHand ? "DOMINANT" : "NON-DOMINANT"})`
    });
    inputBlocks.push({
      type: "image",
      mime_type: img.mimeType,
      data: img.cleanBase64
    });
  }
  inputBlocks.push({
    type: "text",
    text: JSON.stringify({
      dominantHand: params.dominantHand,
      hands: handsList,
      lang: params.language,
      birth: hasBirth ? params.birthContext : null
    })
  });
  if (params.onProgress) {
    params.onProgress({ stage: "scanning_features", charsReceived: 0, elapsedMs: Date.now() - startedAt });
    const stream = await ai.interactions.create({
      model: PALMISTRY_MODEL,
      system_instruction: systemInstruction,
      input: inputBlocks,
      store: false,
      stream: true,
      generation_config: {
        thinking_level: "minimal"
      },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: PALMISTRY_JSON_SCHEMA
      }
    });
    const { text: streamText, completed, streamError } = await collectInteractionStream(stream, startedAt, params.onProgress);
    if (streamText && parseInteractionJson(streamText)) {
      return finalizePalmistryAnalysis(streamText, params.dominantHand, handsList, hasBirth, Date.now() - startedAt);
    }
    if (streamError) {
      if (streamError.status === 401 || streamError.status === 403 || streamError.status === 429 || /API_KEY_INVALID|PERMISSION_DENIED|RESOURCE_EXHAUSTED/i.test(streamError.message)) {
        const err = new Error(streamError.message);
        if (streamError.status) err.status = streamError.status;
        if (streamError.code) err.code = streamError.code;
        throw err;
      }
      console.warn("Palmistry stream returned error, retrying non-streaming:", streamError.message);
    } else if (streamText && !completed) {
      console.warn("Palmistry stream truncated mid-JSON, retrying non-streaming");
    }
    params.onProgress({ stage: "mapping_palaces", charsReceived: 0, elapsedMs: Date.now() - startedAt });
  }
  const interaction = await ai.interactions.create({
    model: PALMISTRY_MODEL,
    system_instruction: systemInstruction,
    input: inputBlocks,
    store: false,
    generation_config: {
      thinking_level: params.onProgress ? "low" : "minimal"
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: PALMISTRY_JSON_SCHEMA
    }
  });
  const text = extractInteractionText(interaction);
  if (!text) {
    throw new Error("EMPTY_GEMINI_RESPONSE");
  }
  return finalizePalmistryAnalysis(text, params.dominantHand, handsList, hasBirth, Date.now() - startedAt);
}

// server/mcpServer.ts
import { z as z4 } from "zod";
var MCP_PROTOCOL_VERSION = "2025-03-26";
var MCP_SERVER_INFO = {
  name: "thien-menh-ai",
  title: "Thi\xEAn M\u1EC7nh AI \u2013 Omni Destiny Intelligence",
  version: "2.0.0",
  websiteUrl: "https://thienmenhai.vercel.app/",
  founder: "Gi\xE1o S\u01B0 \u2013 Prof.TOAN"
};
var isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
var birthDateSchema = z4.string().regex(isoDateRegex, "Date must follow YYYY-MM-DD format.").refine((value) => {
  const [y, m, d] = value.split("-").map(Number);
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}, "Date must be a valid calendar date between 1900-01-01 and 2100-12-31.");
var dailyPulseInputSchema = z4.object({
  date: birthDateSchema.optional(),
  birthDate: birthDateSchema.optional(),
  birthHour: z4.number().int().min(0).max(23).optional(),
  timeZoneOffsetHours: z4.number().min(-12).max(14).optional()
});
var batTuInputSchema = z4.object({
  birthDate: birthDateSchema,
  birthHour: z4.number().int().min(0).max(23).default(9),
  gender: z4.enum(["male", "female"]).default("male"),
  timeZoneOffsetHours: z4.number().min(-12).max(14).default(7)
});
var numerologyInputSchema = z4.object({
  birthDate: birthDateSchema,
  fullName: z4.string().trim().max(120).optional(),
  referenceYear: z4.number().int().min(1900).max(2100).optional()
});
var PUBLIC_PLATFORM_MODULES = [
  {
    id: "dashboard",
    nameVi: "B\u1EA3n tin & Nh\u1ECBp ng\xE0y 24h",
    nameEn: "Daily Cosmic Pulse & 24h Briefing",
    url: "https://thienmenhai.vercel.app/?screen=dashboard",
    epistemicClass: "SYMBOLIC",
    summaryVi: "D\xF2ng n\u0103ng l\u01B0\u1EE3ng 12 canh gi\u1EDD, 2 Gi\u1EDD Ho\xE0ng \u0110\u1EA1o, b\xF3c t\xE1ch \u0111i\u1EC3m 40/35/25 v\xE0 l\u1ECBch .ics.",
    summaryEn: "12-branch 24h energy curve, 2 golden windows, transparent 40/35/25 breakdown, and .ics export."
  },
  {
    id: "tu-vi",
    nameVi: "T\u1EED Vi \u0110\u1EA9u S\u1ED1",
    nameEn: "T\u1EED Vi (Purple Star Astrology)",
    url: "https://thienmenhai.vercel.app/?screen=tu-vi",
    epistemicClass: "SYMBOLIC",
    summaryVi: "12 cung v\xE0 14 ch\xEDnh tinh d\u1EF1a tr\xEAn chuy\u1EC3n \u0111\u1ED5i \xE2m l\u1ECBch c\xF3 ki\u1EC3m th\u1EED T\u1EBFt & th\xE1ng nhu\u1EADn.",
    summaryEn: "12 palaces and 14 main stars grounded in leap-month-tested lunar conversion."
  },
  {
    id: "bat-tu",
    nameVi: "B\xE1t T\u1EF1 T\u1EE9 Tr\u1EE5",
    nameEn: "B\xE1t T\u1EF1 (Four Pillars)",
    url: "https://thienmenhai.vercel.app/?screen=bat-tu",
    epistemicClass: "SYMBOLIC",
    summaryVi: "T\u1EE9 Tr\u1EE5 theo \u0111\xFAng ti\u1EBFt kh\xED, Nh\u1EADt Ch\u1EE7, c\xE2n b\u1EB1ng Ng\u0169 H\xE0nh v\xE0 chu k\u1EF3 \u0110\u1EA1i V\u1EADn.",
    summaryEn: "Solar-term-accurate Four Pillars, Day Master strength, Five Elements, and \u0110\u1EA1i V\u1EADn."
  },
  {
    id: "kinh-dich",
    nameVi: "Kinh D\u1ECBch (64 Qu\u1EBB)",
    nameEn: "I Ching (64 King Wen Hexagrams)",
    url: "https://thienmenhai.vercel.app/?screen=kinh-dich",
    epistemicClass: "SYMBOLIC",
    summaryVi: "\u0110\u1EA7y \u0111\u1EE7 64 qu\u1EBB V\u0103n V\u01B0\u01A1ng, h\xE0o \u0111\u1ED9ng v\xE0 qu\u1EBB bi\u1EBFn \u0111\u1EC3 chi\xEAm nghi\u1EC7m t\xECnh hu\u1ED1ng.",
    summaryEn: "All 64 King Wen hexagrams with changing lines and transformed hexagram reflection."
  },
  {
    id: "astrology",
    nameVi: "Chi\xEAm tinh h\u1ECDc Ph\u01B0\u01A1ng T\xE2y",
    nameEn: "Western Tropical Astrology",
    url: "https://thienmenhai.vercel.app/?screen=astrology",
    epistemicClass: "SYMBOLIC",
    summaryVi: "M\u1EB7t Tr\u1EDDi, M\u1EB7t Tr\u0103ng, Cung M\u1ECDc, kinh \u0111\u1ED9 h\xE0nh tinh v\xE0 c\xE1c cung nh\xE0.",
    summaryEn: "Sun, Moon, Ascendant, planetary longitudes, and houses."
  },
  {
    id: "numerology",
    nameVi: "Th\u1EA7n s\u1ED1 h\u1ECDc Pythagoras",
    nameEn: "Pythagorean Numerology",
    url: "https://thienmenhai.vercel.app/?screen=numerology",
    epistemicClass: "SYMBOLIC",
    summaryVi: "Ch\u1EC9 s\u1ED1 \u0110\u01B0\u1EDDng \u0110\u1EDDi, S\u1EE9 M\u1EC7nh, Linh H\u1ED3n, N\u0103m C\xE1 Nh\xE2n v\xE0 Ng\xE0y C\xE1 Nh\xE2n.",
    summaryEn: "Life Path, Expression, Soul Urge, Personal Year, and Personal Day numbers."
  },
  {
    id: "psychology",
    nameVi: "T\xE2m l\xFD h\u1ECDc Big Five (OCEAN)",
    nameEn: "Big Five Psychology (OCEAN)",
    url: "https://thienmenhai.vercel.app/?screen=psychology",
    epistemicClass: "PROBABILISTIC",
    summaryVi: "Kh\u1EA3o s\xE1t 5 y\u1EBFu t\u1ED1 t\xEDnh c\xE1ch c\xF3 \u0111\u1EA3o chi\u1EC1u \u0111i\u1EC3m v\xE0 ki\u1EC3m tra \u0111\u1ED9 tin c\u1EADy tr\u1EA3 l\u1EDDi.",
    summaryEn: "Reverse-scored five-factor inventory with response-quality checks."
  },
  {
    id: "relationships",
    nameVi: "T\u01B0\u01A1ng h\u1EE3p Synastry",
    nameEn: "Dual-Chart Synastry",
    url: "https://thienmenhai.vercel.app/?screen=relationships",
    epistemicClass: "SYMBOLIC",
    summaryVi: "\u0110\u1ED1i chi\u1EBFu t\u01B0\u01A1ng h\u1EE3p \u0111a h\u1EC7 th\u1ED1ng cho t\xECnh c\u1EA3m, s\u1EF1 nghi\u1EC7p v\xE0 h\u1EE3p t\xE1c.",
    summaryEn: "Cross-system compatibility analysis across partnership, career, and collaboration."
  },
  {
    id: "council",
    nameVi: "H\u1ED9i \u0111\u1ED3ng 7 AI Agent",
    nameEn: "7-Agent AI Council",
    url: "https://thienmenhai.vercel.app/?screen=council",
    epistemicClass: "HYPOTHESIS",
    summaryVi: "Ph\u1EA3n bi\u1EC7n \u0111a g\xF3c nh\xECn t\xE1ch b\u1EA1ch b\u1EB1ng ch\u1EE9ng, thi\xEAn l\u1EC7ch v\xE0 bi\u1EC3u t\u01B0\u1EE3ng.",
    summaryEn: "Structured multi-specialist debate separating evidence, bias, and symbolism."
  },
  {
    id: "timing-radar",
    nameVi: "Radar Nh\u1ECBp 12 Th\xE1ng",
    nameEn: "12-Month Timing Radar",
    url: "https://thienmenhai.vercel.app/?screen=timing-radar",
    epistemicClass: "SYMBOLIC",
    summaryVi: "B\u1EA3n \u0111\u1ED3 nh\u1ECBp chu k\u1EF3 12 th\xE1ng li\xEAn ti\u1EBFp k\xE8m xu\u1EA5t l\u1ECBch chu\u1EA9n RFC 5545.",
    summaryEn: "Sequential 12-month cycle outlook with RFC 5545 calendar export."
  },
  {
    id: "ledger",
    nameVi: "S\u1ED5 c\xE1i ki\u1EC3m ch\u1EE9ng SHA-256",
    nameEn: "Immutable SHA-256 Prediction Ledger",
    url: "https://thienmenhai.vercel.app/?screen=ledger",
    epistemicClass: "VERIFIED",
    summaryVi: "Kh\xF3a d\u1EF1 b\xE1o b\u1EB1ng b\u0103m SHA-256 v\xE0 \u0111o \u0111\u1ED9 ch\xEDnh x\xE1c th\u1EF1c t\u1EBF b\u1EB1ng Brier Score & ECE.",
    summaryEn: "Tamper-evident hashed forecasts scored strictly with Brier Score and ECE."
  }
];
var MCP_TOOLS = [
  {
    name: "get_daily_cosmic_pulse",
    description: "Compute the deterministic Daily Cosmic Pulse (stem-branch rhythm, 2 golden windows / Gi\u1EDD Ho\xE0ng \u0110\u1EA1o, and transparent 40/35/25 score breakdown). Always labeled SYMBOLIC.",
    inputSchema: {
      type: "object",
      properties: {
        date: { type: "string", description: "Target solar date YYYY-MM-DD (defaults to today)." },
        birthDate: { type: "string", description: "Optional solar birth date YYYY-MM-DD for personalization." },
        birthHour: { type: "integer", minimum: 0, maximum: 23, description: "Optional birth hour 0-23." },
        timeZoneOffsetHours: { type: "number", minimum: -12, maximum: 14, description: "Timezone offset (default 7)." }
      },
      additionalProperties: false
    }
  },
  {
    name: "calculate_battu_overview",
    description: "Calculate deterministic Four Pillars (B\xE1t T\u1EF1), Day Master, solar-term month pillar, and Five Elements balance from a solar birth date.",
    inputSchema: {
      type: "object",
      properties: {
        birthDate: { type: "string", description: "Solar birth date YYYY-MM-DD." },
        birthHour: { type: "integer", minimum: 0, maximum: 23, description: "Birth hour 0-23 (default 9)." },
        gender: { type: "string", enum: ["male", "female"], description: "Traditional convention for \u0110\u1EA1i V\u1EADn direction." },
        timeZoneOffsetHours: { type: "number", minimum: -12, maximum: 14, description: "Timezone offset (default 7)." }
      },
      required: ["birthDate"],
      additionalProperties: false
    }
  },
  {
    name: "calculate_numerology_signature",
    description: "Calculate deterministic Pythagorean Life Path, Expression, Soul Urge, Personal Year, and Personal Day numbers.",
    inputSchema: {
      type: "object",
      properties: {
        birthDate: { type: "string", description: "Solar birth date YYYY-MM-DD." },
        fullName: { type: "string", description: "Optional full name for Expression & Soul Urge numbers." },
        referenceYear: { type: "integer", minimum: 1900, maximum: 2100, description: "Reference year (defaults to current year)." }
      },
      required: ["birthDate"],
      additionalProperties: false
    }
  },
  {
    name: "list_platform_modules",
    description: "Return the bilingual catalog of public Thi\xEAn M\u1EC7nh AI ODF intelligence modules, canonical URLs, and epistemic classifications.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false
    }
  }
];
var MCP_RESOURCES = [
  {
    uri: "thienmenh://docs/overview",
    name: "ODF Architecture & Ethics Overview",
    mimeType: "text/markdown",
    description: "Overview of Thi\xEAn M\u1EC7nh AI, the 5-layer ODF epistemic framework, and ethics charter."
  },
  {
    uri: "thienmenh://catalog/modules",
    name: "Public Intelligence Modules Catalog",
    mimeType: "application/json",
    description: "Structured bilingual list of core modules with canonical URLs."
  }
];
var MCP_PROMPTS = [
  {
    name: "reflect_daily_rhythm",
    description: "Generate a calm, practical daily reflection grounded in symbolic rhythm without fatalistic claims.",
    arguments: [
      { name: "birthDate", description: "Optional YYYY-MM-DD solar birth date", required: false }
    ]
  }
];
function buildTransientBirthProfile(isoDate, hour, tz, fullName = "", gender = "male") {
  const [year, month, day] = isoDate.split("-").map(Number);
  return {
    id: "mcp-transient",
    userId: "mcp-public",
    label: "MCP",
    fullName,
    inputType: "solar",
    year,
    month,
    day,
    hour,
    minute: 0,
    timeCertainty: "approximate",
    genderConvention: gender,
    birthPlace: tz === 7 ? "Vietnam" : `UTC${tz >= 0 ? "+" : ""}${tz}`,
    latitude: tz === 7 ? 10.8231 : 0,
    longitude: tz === 7 ? 106.6297 : tz * 15,
    timezoneOffsetHours: tz,
    timezoneIana: tz === 7 ? "Asia/Ho_Chi_Minh" : "UTC",
    currentGoals: [],
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function parseIsoDateToLocalDate(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day, 12, 0, 0);
}
function ok(id, result) {
  return { jsonrpc: "2.0", id, result };
}
function rpcError(id, code, message, data) {
  return { jsonrpc: "2.0", id, error: data !== void 0 ? { code, message, data } : { code, message } };
}
function callTool(name, args) {
  if (name === "list_platform_modules") {
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              platform: MCP_SERVER_INFO.title,
              homepage: MCP_SERVER_INFO.websiteUrl,
              founder: MCP_SERVER_INFO.founder,
              modules: PUBLIC_PLATFORM_MODULES
            },
            null,
            2
          )
        }
      ]
    };
  }
  if (name === "get_daily_cosmic_pulse") {
    const parsed = dailyPulseInputSchema.safeParse(args ?? {});
    if (!parsed.success) {
      return {
        isError: true,
        content: [{ type: "text", text: `Invalid arguments: ${parsed.error.issues.map((i) => i.message).join("; ")}` }]
      };
    }
    const tz = parsed.data.timeZoneOffsetHours ?? 7;
    const targetDate = parsed.data.date ? parseIsoDateToLocalDate(parsed.data.date) : /* @__PURE__ */ new Date();
    const birth = parsed.data.birthDate ? buildTransientBirthProfile(parsed.data.birthDate, parsed.data.birthHour ?? 9, tz) : null;
    const batTu = birth ? calculateBatTu(birth, targetDate.getFullYear()) : null;
    const pulse = computeDailyPulse({ date: targetDate, birth, batTu, timeZoneOffsetHours: tz });
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              epistemicClass: pulse.epistemicClass,
              personalized: Boolean(birth),
              dateIso: pulse.dateIso,
              lunarDateLabel: pulse.lunarDateLabel,
              solarTerm: pulse.solarTermVi,
              dayPillarCanChi: pulse.dayPillarCanChi,
              dayPillarEn: pulse.dayPillarEn,
              compositeScore: pulse.compositeScore,
              breakdown: {
                eastern: pulse.easternScore,
                western: pulse.westernScore,
                numerology: pulse.numerologyScore
              },
              mode: pulse.mode,
              headlineVi: pulse.headlineVi,
              headlineEn: pulse.headlineEn,
              goldenWindows: pulse.goldenWindows,
              microActionVi: pulse.microActionVi,
              microActionEn: pulse.microActionEn,
              note: "For cultural reflection and personal planning \u2014 never a deterministic guarantee."
            },
            null,
            2
          )
        }
      ]
    };
  }
  if (name === "calculate_battu_overview") {
    const parsed = batTuInputSchema.safeParse(args ?? {});
    if (!parsed.success) {
      return {
        isError: true,
        content: [{ type: "text", text: `Invalid arguments: ${parsed.error.issues.map((i) => i.message).join("; ")}` }]
      };
    }
    const birth = buildTransientBirthProfile(
      parsed.data.birthDate,
      parsed.data.birthHour,
      parsed.data.timeZoneOffsetHours,
      "",
      parsed.data.gender
    );
    const chart = calculateBatTu(birth);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              epistemicClass: chart.epistemicClass,
              solarDateLabel: chart.solarDateLabel,
              solarTermAtBirth: chart.solarTermAtBirth,
              dayMaster: chart.dayMaster,
              pillars: chart.pillars,
              elementDistribution: chart.elementDistribution,
              currentYearPillar: chart.currentYearPillar,
              currentMonthPillar: chart.currentMonthPillar,
              note: "Traditional symbolic lens computed using solar-term boundaries."
            },
            null,
            2
          )
        }
      ]
    };
  }
  if (name === "calculate_numerology_signature") {
    const parsed = numerologyInputSchema.safeParse(args ?? {});
    if (!parsed.success) {
      return {
        isError: true,
        content: [{ type: "text", text: `Invalid arguments: ${parsed.error.issues.map((i) => i.message).join("; ")}` }]
      };
    }
    const birth = buildTransientBirthProfile(parsed.data.birthDate, 9, 7, parsed.data.fullName ?? "");
    const report = calculateNumerology(birth, parsed.data.referenceYear ?? (/* @__PURE__ */ new Date()).getFullYear());
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              epistemicClass: report.epistemicClass,
              lifePath: report.lifePath,
              birthdayNumber: report.birthdayNumber,
              expressionNumber: report.expressionNumber,
              soulUrgeNumber: report.soulUrgeNumber,
              personalityNumber: report.personalityNumber,
              personalYear: report.personalYear,
              presentArrows: report.presentArrows,
              missingDigits: report.missingDigits,
              note: "Deterministic Pythagorean arithmetic labeled SYMBOLIC for reflection."
            },
            null,
            2
          )
        }
      ]
    };
  }
  return {
    isError: true,
    content: [{ type: "text", text: `Unknown tool: ${name}` }]
  };
}
function handleMcpRequest(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return rpcError(null, -32600, "Invalid JSON-RPC request object.");
  }
  const req = raw;
  const hasId = "id" in req && req.id !== void 0;
  const id = hasId ? req.id ?? null : null;
  if (req.jsonrpc !== "2.0" || typeof req.method !== "string") {
    return rpcError(id, -32600, 'Expected jsonrpc: "2.0" and string method.');
  }
  if (req.method === "notifications/initialized" || !hasId && req.method.startsWith("notifications/")) {
    return null;
  }
  switch (req.method) {
    case "initialize":
      return ok(id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        serverInfo: MCP_SERVER_INFO,
        capabilities: {
          tools: { listChanged: false },
          resources: { listChanged: false, subscribe: false },
          prompts: { listChanged: false }
        },
        instructions: 'Public read-only MCP server for Thi\xEAn M\u1EC7nh AI (Prof.TOAN). All metaphysical outputs carry epistemicClass="SYMBOLIC". Zero private user data is exposed.'
      });
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, { tools: MCP_TOOLS });
    case "tools/call": {
      const toolName = typeof req.params?.name === "string" ? req.params.name : "";
      if (!toolName) {
        return rpcError(id, -32602, "Missing required parameter: params.name");
      }
      return ok(id, callTool(toolName, req.params?.arguments));
    }
    case "resources/list":
      return ok(id, { resources: MCP_RESOURCES });
    case "resources/read": {
      const uri = typeof req.params?.uri === "string" ? req.params.uri : "";
      if (uri === "thienmenh://docs/overview") {
        return ok(id, {
          contents: [
            {
              uri,
              mimeType: "text/markdown",
              text: "# Thi\xEAn M\u1EC7nh AI \u2013 Omni Destiny Intelligence\n\nFounded by Gi\xE1o S\u01B0 \u2013 Prof.TOAN.\n\nUnites Eastern & Western symbolic systems, Big Five psychology, a 7-Agent AI Council, and an immutable SHA-256 Prediction Ledger under 5 strictly separated epistemic layers (`VERIFIED`, `PROBABILISTIC`, `SYMBOLIC`, `HYPOTHESIS`, `UNKNOWN`).\n\nCanonical URL: https://thienmenhai.vercel.app/"
            }
          ]
        });
      }
      if (uri === "thienmenh://catalog/modules") {
        return ok(id, {
          contents: [
            {
              uri,
              mimeType: "application/json",
              text: JSON.stringify(PUBLIC_PLATFORM_MODULES, null, 2)
            }
          ]
        });
      }
      return rpcError(id, -32002, `Resource not found: ${uri}`);
    }
    case "prompts/list":
      return ok(id, { prompts: MCP_PROMPTS });
    case "prompts/get": {
      const promptName = typeof req.params?.name === "string" ? req.params.name : "";
      if (promptName !== "reflect_daily_rhythm") {
        return rpcError(id, -32602, `Unknown prompt: ${promptName}`);
      }
      const args = req.params?.arguments ?? {};
      const birthDate = typeof args.birthDate === "string" ? args.birthDate : "";
      return ok(id, {
        description: "Calm, practical daily reflection grounded in symbolic rhythm.",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: birthDate ? `Call get_daily_cosmic_pulse with birthDate="${birthDate}", then write a grounded 3-bullet reflection labeling all metaphysical cues as SYMBOLIC.` : "Call get_daily_cosmic_pulse for today, then write a grounded 3-bullet reflection labeling all metaphysical cues as SYMBOLIC."
            }
          }
        ]
      });
    }
    default:
      return rpcError(id, -32601, `Method not found: ${req.method}`);
  }
}

// server/indexNow.ts
var DEFAULT_INDEXNOW_HOST = "thienmenhai.vercel.app";
var DEFAULT_INDEXNOW_KEY = "c7e4a9b2f1064d8e9a3c5b7d2e8f4a61";
var INDEXNOW_ENDPOINT = "https://api.indexnow.org/IndexNow";
var CORE_INDEXNOW_URLS = [
  "https://thienmenhai.vercel.app/",
  "https://thienmenhai.vercel.app/cam-nang/",
  "https://thienmenhai.vercel.app/cam-nang/tu-vi-dau-so/",
  "https://thienmenhai.vercel.app/cam-nang/bat-tu-tu-tru/",
  "https://thienmenhai.vercel.app/cam-nang/kinh-dich-64-que/",
  "https://thienmenhai.vercel.app/cam-nang/than-so-hoc-pythagoras/",
  "https://thienmenhai.vercel.app/cam-nang/chiem-tinh-va-big-five/",
  "https://thienmenhai.vercel.app/cam-nang/du-bao-xac-suat-sha-256/",
  "https://thienmenhai.vercel.app/?screen=dashboard",
  "https://thienmenhai.vercel.app/?screen=synthesis",
  "https://thienmenhai.vercel.app/?screen=tu-vi",
  "https://thienmenhai.vercel.app/?screen=bat-tu",
  "https://thienmenhai.vercel.app/?screen=kinh-dich",
  "https://thienmenhai.vercel.app/?screen=astrology",
  "https://thienmenhai.vercel.app/?screen=numerology",
  "https://thienmenhai.vercel.app/?screen=psychology",
  "https://thienmenhai.vercel.app/?screen=relationships",
  "https://thienmenhai.vercel.app/?screen=council",
  "https://thienmenhai.vercel.app/?screen=timing-radar",
  "https://thienmenhai.vercel.app/?screen=ledger",
  "https://thienmenhai.vercel.app/?screen=calibration"
];
function resolveIndexNowConfig() {
  const host = (process.env.INDEXNOW_HOST?.trim() || DEFAULT_INDEXNOW_HOST).replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const envKey = process.env.INDEXNOW_KEY?.trim();
  const key = envKey && /^[a-f0-9-]{8,128}$/i.test(envKey) ? envKey : DEFAULT_INDEXNOW_KEY;
  return {
    host,
    key,
    keyLocation: `https://${host}/${key}.txt`
  };
}
function buildIndexNowPayload({
  host,
  key,
  keyLocation,
  urlList
}) {
  const normalizedHost = host.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const unique = /* @__PURE__ */ new Set();
  for (const raw of urlList) {
    if (typeof raw !== "string") continue;
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol !== "https:") continue;
      if (parsed.hostname.toLowerCase() !== normalizedHost) continue;
      unique.add(parsed.toString());
    } catch {
    }
    if (unique.size >= 1e4) break;
  }
  return {
    host: normalizedHost,
    key: key.trim(),
    keyLocation: keyLocation || `https://${normalizedHost}/${key.trim()}.txt`,
    urlList: Array.from(unique)
  };
}
async function submitIndexNow(customUrls) {
  const { host, key, keyLocation } = resolveIndexNowConfig();
  const payload = buildIndexNowPayload({
    host,
    key,
    keyLocation,
    urlList: customUrls && customUrls.length > 0 ? customUrls : CORE_INDEXNOW_URLS
  });
  if (payload.urlList.length === 0) {
    return {
      ok: false,
      status: 400,
      submittedCount: 0,
      host,
      keyLocation,
      message: "Kh\xF4ng c\xF3 URL h\u1EE3p l\u1EC7 thu\u1ED9c t\xEAn mi\u1EC1n \u0111\xE3 x\xE1c minh \u0111\u1EC3 g\u1EEDi IndexNow."
    };
  }
  try {
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8e3)
    });
    const ok2 = res.status === 200 || res.status === 202;
    return {
      ok: ok2,
      status: res.status,
      submittedCount: payload.urlList.length,
      host,
      keyLocation,
      message: ok2 ? `\u0110\xE3 g\u1EEDi th\xE0nh c\xF4ng ${payload.urlList.length} URL t\u1EDBi IndexNow (Bing / DuckDuckGo / ChatGPT Search).` : `IndexNow tr\u1EA3 v\u1EC1 m\xE3 ${res.status}. H\xE3y \u0111\u1EA3m b\u1EA3o t\u1EC7p ${keyLocation} truy c\u1EADp \u0111\u01B0\u1EE3c c\xF4ng khai.`
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      submittedCount: 0,
      host,
      keyLocation,
      message: `Kh\xF4ng th\u1EC3 k\u1EBFt n\u1ED1i IndexNow: ${err.message}`
    };
  }
}

// server/securityShield.ts
import crypto8 from "crypto";
var MAX_JSON_DEPTH = 12;
var MAX_ARRAY_LENGTH = 200;
var MAX_BUCKETS = 1e4;
var MAX_SECURITY_EVENTS = 80;
var JAIL_STRIKE_THRESHOLD = 5;
var JAIL_DURATION_MS = 15 * 60 * 1e3;
var STRIKE_WINDOW_MS = 10 * 60 * 1e3;
var AUTH_FAILURE_WINDOW_MS = 15 * 60 * 1e3;
var AUTH_LOCKOUT_SHORT_MS = 5 * 60 * 1e3;
var AUTH_LOCKOUT_LONG_MS = 15 * 60 * 1e3;
var PROBE_PATH_REGEX = /(?:^|\/)(?:\.env(?:\.[^/]*)?|\.git|\.svn|\.hg|\.aws|\.htaccess|\.htpasswd|wp-admin|wp-login\.php|wp-content|wp-includes|xmlrpc\.php|phpmyadmin|pma|adminer|cgi-bin|server-status|server-info|actuator|composer\.(?:json|lock)|package-lock\.json|web\.config|id_rsa|config\.php)(?:$|\/|\?)|\.(?:php|asp|aspx|jsp|sql|bak|swp|old|tar\.gz|zip|ini)$/i;
var TRAVERSAL_REGEX = /(?:\.\.[\\/]|%2e%2e|%252e%252e|\\x00|%00|\0)/i;
var SUSPICIOUS_QUERY_REGEX = /(?:<script\b|javascript:|vbscript:|onerror\s*=|onload\s*=|\bunion\s+select\b|\bdrop\s+table\b|\binformation_schema\b|\bsleep\s*\(|\bbenchmark\s*\(|\bexec\s*\()/i;
var DANGEROUS_KEYS = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
function hashActor(raw) {
  return crypto8.createHash("sha256").update(`tm-shield-v1:${raw.slice(0, 200)}`).digest("hex").slice(0, 14);
}
function extractClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim().slice(0, 64);
  }
  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return realIp.trim().slice(0, 64);
  }
  return (req.ip || req.socket?.remoteAddress || "unknown").slice(0, 64);
}
function isExploitProbePath(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  let decoded = rawUrl;
  try {
    decoded = decodeURIComponent(rawUrl);
  } catch {
    if (/%[0-9a-f]{0,1}$/i.test(rawUrl)) return true;
  }
  const pathOnly = decoded.split("?")[0] || "";
  if (TRAVERSAL_REGEX.test(rawUrl) || TRAVERSAL_REGEX.test(decoded)) {
    return true;
  }
  if (/^\/(?:robots\.txt|sitemap\.xml|llms(?:-full)?\.txt|ai\.txt|google[a-f0-9]+\.html|[a-f0-9]{32}\.txt|\.well-known\/mcp\.json)$/i.test(
    pathOnly
  )) {
    return false;
  }
  return PROBE_PATH_REGEX.test(pathOnly);
}
function hasSuspiciousQuery(rawUrl) {
  const qIdx = rawUrl.indexOf("?");
  if (qIdx === -1) return false;
  const rawQuery = rawUrl.slice(qIdx + 1);
  if (rawQuery.length > 2048) return true;
  let decoded = rawQuery;
  try {
    decoded = decodeURIComponent(rawQuery);
  } catch {
    return true;
  }
  return TRAVERSAL_REGEX.test(rawQuery) || SUSPICIOUS_QUERY_REGEX.test(decoded);
}
function validateSafePayload(value, maxDepth = MAX_JSON_DEPTH, maxArrayLength = MAX_ARRAY_LENGTH) {
  const visit = (node, depth) => {
    if (depth > maxDepth) return "MAX_DEPTH_EXCEEDED";
    if (node === null || node === void 0 || typeof node !== "object") return null;
    if (Array.isArray(node)) {
      if (node.length > maxArrayLength) return "MAX_ARRAY_LENGTH_EXCEEDED";
      for (let i = 0; i < node.length; i += 1) {
        const err2 = visit(node[i], depth + 1);
        if (err2) return err2;
      }
      return null;
    }
    const keys = Object.keys(node);
    if (keys.length > 100) return "TOO_MANY_KEYS";
    for (const key of keys) {
      if (DANGEROUS_KEYS.has(key)) return "FORBIDDEN_KEY";
      if (key.length > 120) return "KEY_TOO_LONG";
      const err2 = visit(node[key], depth + 1);
      if (err2) return err2;
    }
    return null;
  };
  const err = visit(value, 0);
  if (err) return { ok: false, reason: err };
  return { ok: true };
}
function computeOriginProof(params) {
  const tsSec = Math.floor(params.timestampMs / 1e3);
  const sig = crypto8.createHmac("sha256", params.secretKey).update(`tm-origin-v1:${params.method.toUpperCase()}:${params.path.slice(0, 120)}:${tsSec}`).digest("base64url").slice(0, 22);
  return `v1.${tsSec}.${sig}`;
}
var SecurityShield = class {
  constructor() {
    this.rateBuckets = /* @__PURE__ */ new Map();
    this.strikes = /* @__PURE__ */ new Map();
    this.jailedUntil = /* @__PURE__ */ new Map();
    this.authFailures = /* @__PURE__ */ new Map();
    this.recentEvents = [];
    this.blockedProbes = 0;
    this.rateLimitedCount = 0;
    this.bruteForceLockouts = 0;
    this.payloadRejections = 0;
    this.queryBlocks = 0;
    this.startedAtIso = (/* @__PURE__ */ new Date()).toISOString();
  }
  recordEvent(kind, actorHash, target, nowMs) {
    this.recentEvents.unshift({
      id: crypto8.randomUUID(),
      kind,
      actorHash,
      target: target.slice(0, 96),
      timestamp: new Date(nowMs).toISOString()
    });
    if (this.recentEvents.length > MAX_SECURITY_EVENTS) {
      this.recentEvents.length = MAX_SECURITY_EVENTS;
    }
  }
  pruneMaps(nowMs) {
    for (const [k, until] of this.jailedUntil.entries()) {
      if (until <= nowMs) this.jailedUntil.delete(k);
    }
    for (const [k, st] of this.strikes.entries()) {
      if (nowMs - st.firstAtMs > STRIKE_WINDOW_MS) this.strikes.delete(k);
    }
    for (const [k, st] of this.authFailures.entries()) {
      if (st.lockedUntilMs <= nowMs && nowMs - st.firstAtMs > AUTH_FAILURE_WINDOW_MS) {
        this.authFailures.delete(k);
      }
    }
    if (this.rateBuckets.size > MAX_BUCKETS) {
      const dropCount = this.rateBuckets.size - Math.floor(MAX_BUCKETS * 0.75);
      let dropped = 0;
      for (const k of this.rateBuckets.keys()) {
        this.rateBuckets.delete(k);
        dropped += 1;
        if (dropped >= dropCount) break;
      }
    }
  }
  isJailed(rawIp, nowMs = Date.now()) {
    const actorHash = hashActor(rawIp);
    const until = this.jailedUntil.get(actorHash);
    if (!until || until <= nowMs) {
      if (until) this.jailedUntil.delete(actorHash);
      return { jailed: false, retryAfterSec: 0 };
    }
    return { jailed: true, retryAfterSec: Math.max(1, Math.ceil((until - nowMs) / 1e3)) };
  }
  addStrike(rawIp, kind, target, weight = 1, nowMs = Date.now()) {
    const actorHash = hashActor(rawIp);
    if (kind === "PROBE_BLOCKED") this.blockedProbes += 1;
    else if (kind === "RATE_LIMITED") this.rateLimitedCount += 1;
    else if (kind === "PAYLOAD_REJECTED") this.payloadRejections += 1;
    else if (kind === "QUERY_BLOCKED") this.queryBlocks += 1;
    this.recordEvent(kind, actorHash, target, nowMs);
    const prev = this.strikes.get(actorHash);
    const current = !prev || nowMs - prev.firstAtMs > STRIKE_WINDOW_MS ? { count: weight, firstAtMs: nowMs } : { count: prev.count + weight, firstAtMs: prev.firstAtMs };
    this.strikes.set(actorHash, current);
    this.pruneMaps(nowMs);
    if (current.count >= JAIL_STRIKE_THRESHOLD) {
      this.jailedUntil.set(actorHash, nowMs + JAIL_DURATION_MS);
      this.strikes.delete(actorHash);
      this.recordEvent("IP_JAILED", actorHash, target, nowMs);
      return true;
    }
    return false;
  }
  checkRateLimit(bucketKey, maxHits, windowMs, nowMs = Date.now()) {
    const existing = this.rateBuckets.get(bucketKey);
    const fresh = existing ? existing.filter((t) => nowMs - t < windowMs) : [];
    const oldest = fresh[0] ?? nowMs;
    const resetAtMs = oldest + windowMs;
    if (fresh.length >= maxHits) {
      this.rateBuckets.set(bucketKey, fresh);
      return {
        allowed: false,
        limit: maxHits,
        remaining: 0,
        resetAtMs,
        retryAfterSec: Math.max(1, Math.ceil((resetAtMs - nowMs) / 1e3))
      };
    }
    fresh.push(nowMs);
    this.rateBuckets.set(bucketKey, fresh);
    if (this.rateBuckets.size > MAX_BUCKETS) {
      this.pruneMaps(nowMs);
    }
    return {
      allowed: true,
      limit: maxHits,
      remaining: Math.max(0, maxHits - fresh.length),
      resetAtMs,
      retryAfterSec: 0
    };
  }
  checkAuthLockout(rawIp, email, nowMs = Date.now()) {
    const key = hashActor(`auth:${rawIp}:${email.trim().toLowerCase()}`);
    const st = this.authFailures.get(key);
    if (!st || st.lockedUntilMs <= nowMs) {
      return { locked: false, retryAfterSec: 0 };
    }
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((st.lockedUntilMs - nowMs) / 1e3))
    };
  }
  recordAuthFailure(rawIp, email, nowMs = Date.now()) {
    const key = hashActor(`auth:${rawIp}:${email.trim().toLowerCase()}`);
    const prev = this.authFailures.get(key);
    const nextCount = !prev || nowMs - prev.firstAtMs > AUTH_FAILURE_WINDOW_MS ? 1 : prev.count + 1;
    const firstAtMs = !prev || nowMs - prev.firstAtMs > AUTH_FAILURE_WINDOW_MS ? nowMs : prev.firstAtMs;
    let lockedUntilMs = prev && prev.lockedUntilMs > nowMs ? prev.lockedUntilMs : 0;
    if (nextCount >= 8) {
      lockedUntilMs = nowMs + AUTH_LOCKOUT_LONG_MS;
      this.bruteForceLockouts += 1;
      this.recordEvent("BRUTE_FORCE_LOCKED", key, "/api/auth/login", nowMs);
    } else if (nextCount >= 5) {
      lockedUntilMs = nowMs + AUTH_LOCKOUT_SHORT_MS;
      this.bruteForceLockouts += 1;
      this.recordEvent("BRUTE_FORCE_LOCKED", key, "/api/auth/login", nowMs);
    }
    this.authFailures.set(key, { count: nextCount, firstAtMs, lockedUntilMs });
    this.pruneMaps(nowMs);
    if (lockedUntilMs > nowMs) {
      return { locked: true, retryAfterSec: Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 1e3)) };
    }
    return { locked: false, retryAfterSec: 0 };
  }
  clearAuthFailures(rawIp, email) {
    const key = hashActor(`auth:${rawIp}:${email.trim().toLowerCase()}`);
    this.authFailures.delete(key);
  }
  getSnapshot(nowMs = Date.now()) {
    this.pruneMaps(nowMs);
    return {
      status: "active",
      distributedRateLimit: Boolean(getPersistentKvConfig()),
      blockedProbes: this.blockedProbes,
      rateLimitedCount: this.rateLimitedCount,
      bruteForceLockouts: this.bruteForceLockouts,
      payloadRejections: this.payloadRejections,
      queryBlocks: this.queryBlocks,
      activeJailedClients: this.jailedUntil.size,
      recentEvents: this.recentEvents.slice(0, 20),
      uptimeSince: this.startedAtIso
    };
  }
};
async function checkDistributedKvRateLimit(params) {
  const cfg = getPersistentKvConfig();
  if (!cfg) return null;
  const fetchFn = params.fetchFn ?? fetch;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const redisKey = `tm:rl:${params.key}`;
    const res = await fetchFn(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["EXPIRE", redisKey, params.windowSec, "NX"]
      ]),
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data)) return null;
    const count = Number(data[0]?.result);
    if (!Number.isFinite(count)) return null;
    return count <= params.limit;
  } catch {
    return null;
  }
}
function createShieldMiddleware(shield) {
  return (req, res, next) => {
    const rawIp = extractClientIp(req);
    const rawUrl = req.originalUrl || req.url || "/";
    const jail = shield.isJailed(rawIp);
    if (jail.jailed) {
      res.setHeader("Retry-After", String(jail.retryAfterSec));
      res.status(429).json({
        error: "TEMPORARILY_BLOCKED",
        message: "\u0110\u1ECBa ch\u1EC9 truy c\u1EADp t\u1EA1m th\u1EDDi b\u1ECB h\u1EA1n ch\u1EBF do ph\xE1t hi\u1EC7n l\u01B0u l\u01B0\u1EE3ng b\u1EA5t th\u01B0\u1EDDng."
      });
      return;
    }
    if (isExploitProbePath(rawUrl)) {
      shield.addStrike(rawIp, "PROBE_BLOCKED", rawUrl.split("?")[0] || "/", 2);
      res.status(403).json({
        error: "FORBIDDEN_REQUEST",
        message: "Y\xEAu c\u1EA7u b\u1ECB t\u1EEB ch\u1ED1i b\u1EDFi h\u1EC7 th\u1ED1ng b\u1EA3o v\u1EC7."
      });
      return;
    }
    if (hasSuspiciousQuery(rawUrl)) {
      shield.addStrike(rawIp, "QUERY_BLOCKED", req.path || "/", 2);
      res.status(400).json({
        error: "INVALID_QUERY",
        message: "Tham s\u1ED1 truy v\u1EA5n kh\xF4ng h\u1EE3p l\u1EC7."
      });
      return;
    }
    if (rawUrl.startsWith("/api/")) {
      const actor = hashActor(rawIp);
      const check = shield.checkRateLimit(`global:${actor}`, 240, 6e4);
      res.setHeader("RateLimit-Limit", String(check.limit));
      res.setHeader("RateLimit-Remaining", String(check.remaining));
      res.setHeader("RateLimit-Reset", String(Math.ceil(check.resetAtMs / 1e3)));
      if (!check.allowed) {
        shield.addStrike(rawIp, "RATE_LIMITED", req.path || "/api/", 1);
        res.setHeader("Retry-After", String(check.retryAfterSec));
        res.status(429).json({
          error: "RATE_LIMITED",
          message: "L\u01B0u l\u01B0\u1EE3ng v\u01B0\u1EE3t gi\u1EDBi h\u1EA1n an to\xE0n. Vui l\xF2ng th\u1EED l\u1EA1i sau \xEDt ph\xFAt."
        });
        return;
      }
    }
    next();
  };
}
function createPayloadGuardMiddleware(shield) {
  return (req, res, next) => {
    if (req.body && typeof req.body === "object") {
      const check = validateSafePayload(req.body);
      if (!check.ok) {
        const rawIp = extractClientIp(req);
        shield.addStrike(rawIp, "PAYLOAD_REJECTED", `${req.path}:${check.reason}`, 2);
        res.status(400).json({
          error: "INVALID_PAYLOAD",
          message: "D\u1EEF li\u1EC7u g\u1EEDi l\xEAn kh\xF4ng \u0111\xFAng c\u1EA5u tr\xFAc an to\xE0n."
        });
        return;
      }
    }
    next();
  };
}
function createRouteRateLimit(shield, maxHits, windowMs, opts) {
  return async (req, res, next) => {
    const rawIp = extractClientIp(req);
    const routePattern = req.route?.path ? String(req.route.path) : req.path;
    const key = `${hashActor(rawIp)}:${req.method}:${req.baseUrl}${routePattern}`;
    const check = shield.checkRateLimit(key, maxHits, windowMs);
    res.setHeader("RateLimit-Limit", String(check.limit));
    res.setHeader("RateLimit-Remaining", String(check.remaining));
    res.setHeader("RateLimit-Reset", String(Math.ceil(check.resetAtMs / 1e3)));
    if (!check.allowed) {
      shield.addStrike(rawIp, "RATE_LIMITED", `${req.method} ${req.path}`, 1);
      res.setHeader("Retry-After", String(check.retryAfterSec));
      res.status(429).json({
        error: "RATE_LIMITED",
        message: "Qu\xE1 nhi\u1EC1u y\xEAu c\u1EA7u trong th\u1EDDi gian ng\u1EAFn. Vui l\xF2ng th\u1EED l\u1EA1i sau \xEDt ph\xFAt."
      });
      return;
    }
    if (opts?.distributed) {
      const kvAllowed = await checkDistributedKvRateLimit({
        key,
        limit: maxHits,
        windowSec: Math.max(10, Math.ceil(windowMs / 1e3))
      });
      if (kvAllowed === false) {
        shield.addStrike(rawIp, "RATE_LIMITED", `${req.method} ${req.path}`, 1);
        res.setHeader("Retry-After", String(Math.max(5, Math.ceil(windowMs / 2e3))));
        res.status(429).json({
          error: "RATE_LIMITED",
          message: "Qu\xE1 nhi\u1EC1u y\xEAu c\u1EA7u trong th\u1EDDi gian ng\u1EAFn. Vui l\xF2ng th\u1EED l\u1EA1i sau \xEDt ph\xFAt."
        });
        return;
      }
    }
    next();
  };
}

// server/createApp.ts
var securityShield = new SecurityShield();
function rateLimit(maxHits, windowMs, distributed = false) {
  return createRouteRateLimit(securityShield, maxHits, windowMs, { distributed });
}
function extractBearer(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return void 0;
  return header.slice(7).trim();
}
async function requireAuth(req, res, next) {
  try {
    const token = extractBearer(req);
    if (!token || isTokenRevoked(token)) {
      res.status(401).json({
        error: "UNAUTHORIZED",
        message: "Phi\xEAn \u0111\u0103ng nh\u1EADp kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c \u0111\xE3 h\u1EBFt h\u1EA1n."
      });
      return;
    }
    let user = getUserByToken(token);
    if (!user && looksLikeJwt(token)) {
      const fb = readFirebaseConfig();
      if (fb?.projectId) {
        const claims = await verifyFirebaseIdTokenRS256(token, fb.projectId);
        if (claims) {
          try {
            user = getOrCreateVerifiedGoogleUser({
              email: claims.email,
              fullName: claims.fullName,
              googleSub: claims.googleSub,
              avatarUrl: claims.avatarUrl,
              emailVerified: claims.emailVerified
            });
          } catch (e) {
            if (e.message === "ACCOUNT_SUSPENDED") {
              res.status(403).json({
                error: "ACCOUNT_SUSPENDED",
                message: "T\xE0i kho\u1EA3n n\xE0y \u0111ang t\u1EA1m b\u1ECB kh\xF3a b\u1EDFi Qu\u1EA3n tr\u1ECB h\u1EC7 th\u1ED1ng."
              });
              return;
            }
            throw e;
          }
        }
      }
    }
    if (!user) {
      res.status(401).json({
        error: "UNAUTHORIZED",
        message: "Phi\xEAn \u0111\u0103ng nh\u1EADp kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c \u0111\xE3 h\u1EBFt h\u1EA1n."
      });
      return;
    }
    req.authUser = user;
    req.authToken = token;
    next();
  } catch (err) {
    console.error("Auth middleware error:", err);
    res.status(401).json({
      error: "UNAUTHORIZED",
      message: "Phi\xEAn \u0111\u0103ng nh\u1EADp kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c \u0111\xE3 h\u1EBFt h\u1EA1n."
    });
  }
}
function requireAdmin(req, res, next) {
  if (!req.authUser || !isSystemAdmin(req.authUser)) {
    res.status(403).json({
      error: "FORBIDDEN_ADMIN_ONLY",
      message: "Khu v\u1EF1c n\xE0y ch\u1EC9 d\xE0nh ri\xEAng cho t\xE0i kho\u1EA3n Qu\u1EA3n tr\u1ECB h\u1EC7 th\u1ED1ng \u0111\xE3 x\xE1c th\u1EF1c."
    });
    return;
  }
  next();
}
function readFirebaseConfig() {
  const envApiKey = process.env.FIREBASE_API_KEY?.trim() || process.env.VITE_FIREBASE_API_KEY?.trim();
  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  const envOAuthClientId = process.env.FIREBASE_OAUTH_CLIENT_ID?.trim() || process.env.VITE_FIREBASE_OAUTH_CLIENT_ID?.trim();
  if (envApiKey && envOAuthClientId) {
    return { apiKey: envApiKey, projectId: envProjectId, oAuthClientId: envOAuthClientId };
  }
  try {
    const cfgPath = path2.resolve(process.cwd(), "firebase-applet-config.json");
    if (!fs2.existsSync(cfgPath)) return null;
    return JSON.parse(fs2.readFileSync(cfgPath, "utf-8"));
  } catch {
    return null;
  }
}
var registerSchema = z5.object({
  email: z5.string().email().max(160),
  password: z5.string().min(8).max(128),
  fullName: z5.string().min(2).max(120),
  consentAccepted: z5.literal(true)
});
var loginSchema = z5.object({
  email: z5.string().email().max(160),
  password: z5.string().min(1).max(128)
});
var googleAuthSchema = z5.object({
  idToken: z5.string().min(20).max(4096),
  includeWorkspace: z5.boolean().optional()
});
var birthProfileSchema = z5.object({
  label: z5.string().min(1).max(80).default("H\u1ED3 s\u01A1 ch\xEDnh"),
  fullName: z5.string().min(1).max(120),
  inputType: z5.enum(["solar", "lunar"]),
  year: z5.number().int().min(1900).max(2100),
  month: z5.number().int().min(1).max(12),
  day: z5.number().int().min(1).max(31),
  hour: z5.number().int().min(0).max(23),
  minute: z5.number().int().min(0).max(59),
  isLunarLeapMonth: z5.boolean().optional(),
  timeCertainty: z5.enum(["exact", "approximate", "unknown"]),
  genderConvention: z5.enum(["male", "female"]),
  birthPlace: z5.string().min(1).max(160),
  latitude: z5.number().min(-90).max(90),
  longitude: z5.number().min(-180).max(180),
  timezoneOffsetHours: z5.number().min(-12).max(14),
  timezoneIana: z5.string().min(1).max(80),
  currentGoals: z5.array(z5.string().max(200)).max(10)
}).refine(
  (d) => {
    if (d.inputType === "lunar") {
      if (d.day < 1 || d.day > 30) return false;
      try {
        convertLunarToSolar(
          d.day,
          d.month,
          d.year,
          Boolean(d.isLunarLeapMonth),
          d.timezoneOffsetHours
        );
        return true;
      } catch {
        return false;
      }
    }
    const isLeap = d.year % 4 === 0 && d.year % 100 !== 0 || d.year % 400 === 0;
    const maxDays = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][d.month - 1] ?? 31;
    return d.day >= 1 && d.day <= maxDays;
  },
  { message: "Ng\xE0y sinh ho\u1EB7c th\xE1ng nhu\u1EADn \xE2m l\u1ECBch kh\xF4ng h\u1EE3p l\u1EC7 cho n\u0103m \u0111\xE3 ch\u1ECDn." }
);
var bigFiveSchema = z5.object({
  openness: z5.number().min(0).max(100),
  conscientiousness: z5.number().min(0).max(100),
  extraversion: z5.number().min(0).max(100),
  agreeableness: z5.number().min(0).max(100),
  neuroticism: z5.number().min(0).max(100),
  itemCount: z5.number().int().min(5).max(120)
});
var behaviorSchema = z5.object({
  decisionStyle: z5.enum(["analytical", "intuitive", "balanced", "cautious"]),
  financialHabit: z5.enum(["conservative", "balanced", "growth", "opportunistic"]),
  disciplineScore: z5.number().int().min(1).max(10),
  resilienceScore: z5.number().int().min(1).max(10),
  primarySkills: z5.array(z5.string().max(80)).max(15),
  socialBoundaryStyle: z5.enum(["open", "selective", "structured"])
});
var scenarioSchema = z5.object({
  label: z5.enum(["OPTIMISTIC", "BASELINE", "ADVERSE"]),
  title: z5.string().min(1).max(120),
  description: z5.string().min(1).max(500),
  probabilityShare: z5.number().min(0).max(100),
  triggers: z5.array(z5.string().max(160)).max(6)
});
var predictionSchema = z5.object({
  predictionCategory: z5.enum(["career", "finance", "learning", "habit", "relationship", "project", "other"]),
  targetEvent: z5.string().min(8).max(400),
  successDefinition: z5.string().min(5).max(400),
  predictionProbability: z5.number().min(0.01).max(0.99),
  baselineProbability: z5.number().min(0.01).max(0.99).default(0.5),
  forecastHorizonDays: z5.number().int().min(1).max(1825),
  targetDueDate: z5.string().min(8).max(32).refine((v) => !Number.isNaN(Date.parse(v)), { message: "Ng\xE0y \u0111\xE1o h\u1EA1n d\u1EF1 b\xE1o kh\xF4ng h\u1EE3p l\u1EC7." }),
  evidenceSnapshot: z5.string().min(3).max(800),
  assumptions: z5.array(z5.string().max(240)).max(10),
  uncertaintyFactors: z5.array(z5.string().max(240)).max(10),
  verificationMethod: z5.string().min(3).max(240),
  scenarios: z5.array(scenarioSchema).length(3).refine(
    (arr) => {
      const sum = arr.reduce((a, b) => a + b.probabilityShare, 0);
      return Math.abs(sum - 100) <= 1;
    },
    { message: "T\u1ED5ng t\u1EF7 tr\u1ECDng 3 k\u1ECBch b\u1EA3n ph\u1EA3i b\u1EB1ng 100%." }
  )
});
var verifyOutcomeSchema = z5.object({
  status: z5.enum(["SUCCEEDED", "FAILED", "INSUFFICIENT_DATA"]),
  observedResult: z5.string().min(3).max(600),
  verificationMethod: z5.string().min(2).max(200),
  verifierNote: z5.string().max(500).default("")
});
var councilSchema = z5.object({
  question: z5.string().trim().min(8).max(800),
  domain: z5.string().trim().min(2).max(120),
  language: z5.enum(["vi", "en"]).default("vi"),
  enginePreference: z5.enum(["auto", "local"]).default("auto")
});
var consentSchema = z5.object({
  storeBirthData: z5.boolean(),
  storeAssessmentData: z5.boolean(),
  personalIntelligenceMemory: z5.boolean(),
  aiCouncilProcessing: z5.boolean()
});
var visitTelemetrySchema = z5.object({
  sessionId: z5.string().refine(isValidSessionId, { message: "INVALID_SESSION_ID" }),
  screen: z5.string().min(1).max(40),
  device: z5.enum(["mobile", "desktop", "tablet"]).default("desktop"),
  lang: z5.enum(["vi", "en"]).default("vi"),
  referrerHost: z5.string().max(120).optional().nullable()
});
var presenceHeartbeatSchema = z5.object({
  sessionId: z5.string().refine(isValidSessionId, { message: "INVALID_SESSION_ID" }),
  screen: z5.string().min(1).max(40),
  device: z5.enum(["mobile", "desktop", "tablet"]).default("desktop"),
  lang: z5.enum(["vi", "en"]).default("vi")
});
var presenceLeaveSchema = z5.object({
  sessionId: z5.string().refine(isValidSessionId, { message: "INVALID_SESSION_ID" })
});
var notificationPrefsSchema = z5.object({
  pushEnabled: z5.boolean(),
  dailyBriefing: z5.boolean().default(true),
  goldenWindow: z5.boolean().default(true),
  streakSaver: z5.boolean().default(true),
  predictionDue: z5.boolean(),
  solarTerm: z5.boolean(),
  calibrationCheck: z5.boolean(),
  profileNudge: z5.boolean(),
  adminAnnouncements: z5.boolean(),
  quietHoursEnabled: z5.boolean(),
  quietStartHour: z5.number().int().min(0).max(23),
  quietEndHour: z5.number().int().min(0).max(23),
  preferredHour: z5.number().int().min(0).max(23),
  maxDailyAlerts: z5.number().int().min(1).max(8)
});
var pushSubscriptionSchema = z5.object({
  endpoint: z5.string().url().max(2048),
  expirationTime: z5.number().nullable().optional(),
  keys: z5.object({
    p256dh: z5.string().min(16).max(256),
    auth: z5.string().min(8).max(128)
  })
});
var adminUserStatusSchema = z5.object({
  status: z5.enum(["active", "suspended"])
});
var ALLOWED_SCREENS = /* @__PURE__ */ new Set([
  "landing",
  "auth",
  "dashboard",
  "profile",
  "birth-input",
  "birth-chart",
  "synthesis",
  "tu-vi",
  "bat-tu",
  "kinh-dich",
  "physiognomy",
  "palmistry",
  "numerology",
  "astrology",
  "psychology",
  "career-wealth",
  "relationships",
  "council",
  "timing-radar",
  "forecast",
  "ledger",
  "calibration",
  "personal-codex",
  "decade-map",
  "bias-court",
  "astrolabe",
  "life-chronicle",
  "annual-events",
  "sanctuary",
  "pattern-radar",
  "meridian-atlas",
  "solar-compass",
  "bio-pulse",
  "sky-dome",
  "element-lens",
  "report",
  "settings",
  "admin"
]);
var newVisitIpLimiter = new NewVisitIpLimiter(12, 10 * 60 * 1e3);
var adminBroadcastSchema = z5.object({
  audience: z5.enum(["all", "pending_predictions", "missing_birth", "push_only", "single"]),
  targetUserId: z5.string().max(120).optional(),
  titleVi: z5.string().min(3).max(120),
  bodyVi: z5.string().min(5).max(500),
  titleEn: z5.string().max(120).optional(),
  bodyEn: z5.string().max(500).optional(),
  targetScreen: z5.string().default("dashboard"),
  priority: z5.enum(["high", "normal", "low"]).default("normal")
});
var indexNowSubmitSchema = z5.object({
  urls: z5.array(z5.string().url().max(512)).max(100).optional()
});
function createApiApp() {
  const app2 = express();
  app2.disable("x-powered-by");
  app2.set("trust proxy", 1);
  app2.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    res.setHeader(
      "Permissions-Policy",
      "camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), browsing-topics=()"
    );
    const isLocalHttp = req.hostname === "localhost" || req.hostname === "127.0.0.1" || process.env.NODE_ENV !== "production";
    const cspDirectives = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.google.com https://www.gstatic.com https://*.gstatic.com https://*.firebaseapp.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' https://apis.google.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://content.googleapis.com https://clients6.google.com https://www.google.com https://*.googleapis.com https://*.gstatic.com https://*.firebaseio.com https://*.firebaseapp.com https://accounts.google.com https://fonts.googleapis.com https://fonts.gstatic.com ws: wss:",
      "frame-src 'self' https://apis.google.com https://accounts.google.com https://www.google.com https://*.firebaseapp.com",
      "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com https://*.run.app",
      "form-action 'self' https://apis.google.com https://accounts.google.com https://www.google.com https://*.firebaseapp.com",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      ...isLocalHttp ? [] : ["upgrade-insecure-requests"]
    ];
    res.setHeader("Content-Security-Policy", cspDirectives.join("; "));
    if ((req.originalUrl || req.url || "").startsWith("/api/")) {
      res.setHeader(
        "X-TM-Origin-Proof",
        computeOriginProof({
          method: req.method,
          path: req.path || "/api",
          timestampMs: Date.now(),
          secretKey: getOriginSigningKey()
        })
      );
    }
    next();
  });
  app2.use(createShieldMiddleware(securityShield));
  const physiognomyJsonParser = express.json({ limit: "6mb", strict: true });
  const defaultJsonParser = express.json({ limit: "100kb", strict: true });
  app2.use((req, res, next) => {
    if (req.method === "POST" && (req.path === "/api/physiognomy/analyze" || req.path === "/api/palmistry/analyze")) {
      physiognomyJsonParser(req, res, next);
      return;
    }
    defaultJsonParser(req, res, next);
  });
  app2.use(express.text({ type: "text/plain", limit: "4kb" }));
  app2.use(createPayloadGuardMiddleware(securityShield));
  app2.use((req, res, next) => {
    const accept = req.headers["accept-encoding"] || "";
    if (!accept.includes("gzip") || req.method === "HEAD") {
      next();
      return;
    }
    const origJson = res.json.bind(res);
    res.json = (body) => {
      const raw = Buffer.from(JSON.stringify(body));
      if (raw.length < 1024 || res.headersSent) {
        return origJson(body);
      }
      zlib.gzip(raw, (err, compressed) => {
        if (err || res.headersSent) {
          origJson(body);
          return;
        }
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Content-Encoding", "gzip");
        res.setHeader("Vary", "Accept-Encoding");
        res.setHeader("Content-Length", String(compressed.length));
        res.end(compressed);
      });
      return res;
    };
    next();
  });
  app2.get("/api/status", (_req, res) => {
    const fb = readFirebaseConfig();
    const aiStatus = getAiGatewayStatus();
    res.json({
      geminiConfigured: aiStatus.geminiConfigured,
      openaiCompatConfigured: aiStatus.openaiCompatConfigured,
      aiProviderMode: aiStatus.providerMode,
      aiProviderLabel: aiStatus.providerLabel,
      localEngineAvailable: aiStatus.localEngineAvailable,
      googleAuthEnabled: Boolean(fb?.apiKey && fb?.oAuthClientId),
      webPushConfigured: true,
      storageMode: IS_SERVERLESS ? "SERVERLESS_TMP_STORE" : "SERVER_JSON_STORE",
      schemaExportAvailable: fs2.existsSync(path2.resolve(process.cwd(), "database/supabase_schema.sql")),
      authMode: hasStableSessionSecret() ? "STATELESS_HMAC_SHA256" : fb?.projectId ? "STATELESS_FIREBASE_RS256" : "SESSION_BEARER_MEMORY",
      version: "1.3.0",
      modelName: aiStatus.modelName
    });
  });
  app2.get("/api/schema/supabase", requireAuth, requireAdmin, (_req, res) => {
    const schemaPath = path2.resolve(process.cwd(), "database/supabase_schema.sql");
    if (!fs2.existsSync(schemaPath)) {
      res.status(404).json({ error: "NOT_FOUND", message: "Schema file missing." });
      return;
    }
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="supabase_schema.sql"');
    res.setHeader("Cache-Control", "no-store");
    res.send(fs2.readFileSync(schemaPath, "utf-8"));
  });
  app2.post("/api/auth/register", rateLimit(10, 6e4, true), (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "Vui l\xF2ng \u0111i\u1EC1n \u0111\u1EE7 th\xF4ng tin (m\u1EADt kh\u1EA9u \u2265 8 k\xFD t\u1EF1) v\xE0 \u0111\u1ED3ng \xFD Ch\xEDnh s\xE1ch b\u1EA3o v\u1EC7 d\u1EEF li\u1EC7u c\xE1 nh\xE2n (Ngh\u1ECB \u0111\u1ECBnh 13/2023/N\u0110-CP)."
      });
      return;
    }
    try {
      const result = createUser(
        parsed.data.email,
        parsed.data.password,
        parsed.data.fullName,
        parsed.data.consentAccepted
      );
      res.status(201).json(result);
    } catch (e) {
      const code = e.message;
      if (code === "RESERVED_ADMIN_EMAIL") {
        res.status(403).json({
          error: "RESERVED_ADMIN_EMAIL",
          message: "Email qu\u1EA3n tr\u1ECB h\u1EC7 th\u1ED1ng ch\u1EC9 cho ph\xE9p \u0111\u0103ng nh\u1EADp qua Google (Gmail) \u0111\xE3 x\xE1c th\u1EF1c."
        });
        return;
      }
      if (code === "EMAIL_EXISTS") {
        res.status(409).json({ error: "EMAIL_EXISTS", message: "Email n\xE0y \u0111\xE3 \u0111\u01B0\u1EE3c \u0111\u0103ng k\xFD." });
        return;
      }
      res.status(500).json({ error: "INTERNAL_ERROR", message: "Kh\xF4ng th\u1EC3 t\u1EA1o t\xE0i kho\u1EA3n." });
    }
  });
  app2.post("/api/auth/login", rateLimit(15, 6e4, true), (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Email ho\u1EB7c m\u1EADt kh\u1EA9u kh\xF4ng h\u1EE3p l\u1EC7." });
      return;
    }
    const clientIp = extractClientIp(req);
    const lockout = securityShield.checkAuthLockout(clientIp, parsed.data.email);
    if (lockout.locked) {
      res.setHeader("Retry-After", String(lockout.retryAfterSec));
      res.status(429).json({
        error: "ACCOUNT_TEMPORARILY_LOCKED",
        message: "T\xE0i kho\u1EA3n t\u1EA1m kh\xF3a b\u1EA3o v\u1EC7 do nh\u1EADp sai nhi\u1EC1u l\u1EA7n. Vui l\xF2ng th\u1EED l\u1EA1i sau \xEDt ph\xFAt."
      });
      return;
    }
    try {
      const result = loginUser(parsed.data.email, parsed.data.password);
      if (!result) {
        const nextLock = securityShield.recordAuthFailure(clientIp, parsed.data.email);
        if (nextLock.locked) {
          res.setHeader("Retry-After", String(nextLock.retryAfterSec));
        }
        res.status(401).json({ error: "INVALID_CREDENTIALS", message: "Email ho\u1EB7c m\u1EADt kh\u1EA9u kh\xF4ng ch\xEDnh x\xE1c." });
        return;
      }
      securityShield.clearAuthFailures(clientIp, parsed.data.email);
      res.json(result);
    } catch (e) {
      if (e.message === "ACCOUNT_SUSPENDED") {
        res.status(403).json({
          error: "ACCOUNT_SUSPENDED",
          message: "T\xE0i kho\u1EA3n n\xE0y \u0111ang t\u1EA1m b\u1ECB kh\xF3a b\u1EDFi Qu\u1EA3n tr\u1ECB h\u1EC7 th\u1ED1ng."
        });
        return;
      }
      res.status(500).json({ error: "INTERNAL_ERROR", message: "Kh\xF4ng th\u1EC3 \u0111\u0103ng nh\u1EADp." });
    }
  });
  app2.post("/api/auth/google", rateLimit(20, 6e4, true), async (req, res) => {
    const fb = readFirebaseConfig();
    if (!fb?.apiKey || !fb?.oAuthClientId) {
      res.status(503).json({
        error: "GOOGLE_AUTH_NOT_CONFIGURED",
        message: "\u0110\u0103ng nh\u1EADp Google ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5u h\xECnh tr\xEAn m\xE1y ch\u1EE7."
      });
      return;
    }
    const parsed = googleAuthSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "M\xE3 x\xE1c th\u1EF1c Google kh\xF4ng h\u1EE3p l\u1EC7."
      });
      return;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1e4);
      let verifyRes;
      try {
        verifyRes = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fb.apiKey)}`,
          {
            method: "POST",
            signal: controller.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ idToken: parsed.data.idToken })
          }
        );
      } finally {
        clearTimeout(timer);
      }
      if (!verifyRes.ok) {
        const errPayload = await verifyRes.json().catch(() => null);
        const reason = String(errPayload?.error?.message || `HTTP_${verifyRes.status}`);
        console.warn("Google token lookup rejected:", reason);
        res.status(401).json({
          error: "INVALID_GOOGLE_TOKEN",
          message: `Phi\xEAn x\xE1c th\u1EF1c Google kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c \u0111\xE3 h\u1EBFt h\u1EA1n (${reason.slice(0, 60)}). Vui l\xF2ng th\u1EED \u0111\u0103ng nh\u1EADp l\u1EA1i.`
        });
        return;
      }
      const data = await verifyRes.json();
      const gUser = data.users?.[0];
      const googleProvider = gUser?.providerUserInfo?.find((p) => p.providerId === "google.com");
      if (!gUser?.email || !gUser.localId || !googleProvider) {
        res.status(401).json({
          error: "NOT_GOOGLE_ACCOUNT",
          message: "T\xE0i kho\u1EA3n n\xE0y ch\u01B0a \u0111\u01B0\u1EE3c x\xE1c th\u1EF1c tr\u1EF1c ti\u1EBFp qua Google."
        });
        return;
      }
      if (!gUser.emailVerified) {
        res.status(403).json({
          error: "EMAIL_NOT_VERIFIED",
          message: "\u0110\u1ECBa ch\u1EC9 Gmail ch\u01B0a \u0111\u01B0\u1EE3c Google x\xE1c minh."
        });
        return;
      }
      const result = loginOrCreateGoogleUser({
        email: gUser.email,
        fullName: gUser.displayName || gUser.email.split("@")[0],
        googleSub: googleProvider.federatedId || gUser.localId,
        avatarUrl: gUser.photoUrl || googleProvider.photoUrl,
        emailVerified: true
      });
      const extraWorkspace = parsed.data.includeWorkspace ? { workspace: getUserWorkspace(result.user.id) } : {};
      if (!hasStableSessionSecret()) {
        res.json({
          ...result,
          ...extraWorkspace,
          token: parsed.data.idToken,
          authStrategy: "firebase-rs256"
        });
        return;
      }
      res.json({
        ...result,
        ...extraWorkspace,
        authStrategy: "hmac-tm1"
      });
    } catch (err) {
      if (err.message === "ACCOUNT_SUSPENDED") {
        res.status(403).json({
          error: "ACCOUNT_SUSPENDED",
          message: "T\xE0i kho\u1EA3n n\xE0y \u0111ang t\u1EA1m b\u1ECB kh\xF3a b\u1EDFi Qu\u1EA3n tr\u1ECB h\u1EC7 th\u1ED1ng."
        });
        return;
      }
      console.error("Google token verification failed:", err);
      res.status(502).json({
        error: "GOOGLE_VERIFY_FAILED",
        message: "Kh\xF4ng th\u1EC3 x\xE1c minh phi\xEAn \u0111\u0103ng nh\u1EADp v\u1EDBi Google l\xFAc n\xE0y. Vui l\xF2ng th\u1EED l\u1EA1i."
      });
    }
  });
  app2.post("/api/auth/logout", (req, res) => {
    logoutToken(extractBearer(req));
    res.json({ ok: true });
  });
  app2.get("/api/auth/me", requireAuth, (req, res) => {
    res.json({ user: req.authUser });
  });
  app2.get("/api/workspace", requireAuth, (req, res) => {
    res.json(getUserWorkspace(req.authUser.id));
  });
  app2.put("/api/birth-profile", requireAuth, (req, res) => {
    if (!req.authUser.consent.storeBirthData) {
      res.status(403).json({
        error: "CONSENT_REQUIRED",
        message: "B\u1EA1n c\u1EA7n b\u1EADt \u0111\u1ED3ng \xFD l\u01B0u d\u1EEF li\u1EC7u sinh trong m\u1EE5c C\xE0i \u0111\u1EB7t & Ri\xEAng t\u01B0 (Ngh\u1ECB \u0111\u1ECBnh 13/2023/N\u0110-CP)."
      });
      return;
    }
    const parsed = birthProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "D\u1EEF li\u1EC7u ng\xE0y gi\u1EDD sinh ch\u01B0a h\u1EE3p l\u1EC7." });
      return;
    }
    const saved = upsertBirthProfile(req.authUser.id, parsed.data);
    res.json({ birthProfile: saved });
  });
  app2.put("/api/assessments/big-five", requireAuth, (req, res) => {
    if (!req.authUser.consent.storeAssessmentData) {
      res.status(403).json({
        error: "CONSENT_REQUIRED",
        message: "B\u1EA1n c\u1EA7n b\u1EADt \u0111\u1ED3ng \xFD l\u01B0u d\u1EEF li\u1EC7u kh\u1EA3o s\xE1t t\xE2m l\xFD trong m\u1EE5c C\xE0i \u0111\u1EB7t & Ri\xEAng t\u01B0 (Ngh\u1ECB \u0111\u1ECBnh 13/2023/N\u0110-CP)."
      });
      return;
    }
    const parsed = bigFiveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "\u0110i\u1EC3m kh\u1EA3o s\xE1t Big Five ch\u01B0a h\u1EE3p l\u1EC7." });
      return;
    }
    const saved = saveBigFive(req.authUser.id, {
      ...parsed.data,
      completedAt: (/* @__PURE__ */ new Date()).toISOString()
    });
    res.json({ bigFive: saved });
  });
  app2.put("/api/assessments/behavior", requireAuth, (req, res) => {
    if (!req.authUser.consent.storeAssessmentData) {
      res.status(403).json({
        error: "CONSENT_REQUIRED",
        message: "B\u1EA1n c\u1EA7n b\u1EADt \u0111\u1ED3ng \xFD l\u01B0u d\u1EEF li\u1EC7u kh\u1EA3o s\xE1t h\xE0nh vi trong m\u1EE5c C\xE0i \u0111\u1EB7t & Ri\xEAng t\u01B0 (Ngh\u1ECB \u0111\u1ECBnh 13/2023/N\u0110-CP)."
      });
      return;
    }
    const parsed = behaviorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "D\u1EEF li\u1EC7u h\xE0nh vi ch\u01B0a h\u1EE3p l\u1EC7." });
      return;
    }
    const saved = saveBehavior(req.authUser.id, {
      ...parsed.data,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    });
    res.json({ behavior: saved });
  });
  app2.post("/api/predictions", requireAuth, (req, res) => {
    const parsed = predictionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Th\xF4ng tin d\u1EF1 b\xE1o ch\u01B0a \u0111\u1EA7y \u0111\u1EE7 ho\u1EB7c sai \u0111\u1ECBnh d\u1EA1ng." });
      return;
    }
    const record = createLockedPrediction(req.authUser.id, {
      ...parsed.data,
      modelVersion: "ODF-Forecast-v1.0",
      epistemicClass: "PROBABILISTIC"
    });
    res.status(201).json({ prediction: record });
  });
  app2.post("/api/predictions/:id/verify", requireAuth, (req, res) => {
    const parsed = verifyOutcomeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "K\u1EBFt qu\u1EA3 x\xE1c minh ch\u01B0a h\u1EE3p l\u1EC7." });
      return;
    }
    try {
      const updated = verifyPredictionOutcome(req.authUser.id, String(req.params.id), parsed.data);
      res.json({ prediction: updated });
    } catch (e) {
      const msg = e.message;
      if (msg === "NOT_FOUND") {
        res.status(404).json({ error: "NOT_FOUND", message: "Kh\xF4ng t\xECm th\u1EA5y d\u1EF1 b\xE1o n\xE0y." });
        return;
      }
      if (msg === "ALREADY_VERIFIED") {
        res.status(409).json({ error: "ALREADY_VERIFIED", message: "D\u1EF1 b\xE1o n\xE0y \u0111\xE3 \u0111\u01B0\u1EE3c x\xE1c minh v\xE0 kh\xF4ng th\u1EC3 s\u1EEDa \u0111\u1ED5i." });
        return;
      }
      res.status(500).json({ error: "INTERNAL_ERROR", message: "Kh\xF4ng th\u1EC3 l\u01B0u k\u1EBFt qu\u1EA3 x\xE1c minh." });
    }
  });
  app2.put("/api/predictions/:id", requireAuth, (_req, res) => {
    res.status(403).json({
      error: "IMMUTABLE_LEDGER",
      message: "D\u1EF1 b\xE1o \u0111\xE3 kh\xF3a v\xE0o S\u1ED5 c\xE1i ki\u1EC3m ch\u1EE9ng kh\xF4ng th\u1EC3 ch\u1EC9nh s\u1EEDa n\u1ED9i dung g\u1ED1c."
    });
  });
  app2.delete("/api/predictions/:id", requireAuth, (_req, res) => {
    res.status(403).json({
      error: "IMMUTABLE_LEDGER",
      message: "Kh\xF4ng \u0111\u01B0\u1EE3c ph\xE9p x\xF3a d\u1EF1 b\xE1o (bao g\u1ED3m c\u1EA3 d\u1EF1 b\xE1o sai) kh\u1ECFi S\u1ED5 c\xE1i ki\u1EC3m ch\u1EE9ng."
    });
  });
  app2.post("/api/council/analyze", requireAuth, rateLimit(15, 6e4, true), async (req, res) => {
    const parsed = councilSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "C\xE2u h\u1ECFi t\u1ED1i thi\u1EC3u 8 k\xFD t\u1EF1." });
      return;
    }
    const workspace = getUserWorkspace(req.authUser.id);
    const hasExternalAiConsent = Boolean(req.authUser.consent.aiCouncilProcessing);
    try {
      const { session, fallbackUsed, fallbackReason } = await runSmartCouncilGateway({
        userId: req.authUser.id,
        question: parsed.data.question,
        domain: parsed.data.domain,
        language: parsed.data.language,
        contextSnapshot: {},
        enginePreference: parsed.data.enginePreference,
        hasExternalAiConsent,
        workspace
      });
      saveCouncilSession(req.authUser.id, session);
      res.status(201).json({ session, fallbackUsed, fallbackReason });
    } catch (err) {
      console.error("Council gateway error:", err);
      res.status(500).json({
        error: "COUNCIL_ENGINE_ERROR",
        message: "Kh\xF4ng th\u1EC3 kh\u1EDFi t\u1EA1o phi\xEAn ph\xE2n t\xEDch H\u1ED9i \u0111\u1ED3ng l\xFAc n\xE0y."
      });
    }
  });
  app2.post("/api/physiognomy/analyze", rateLimit(8, 6e4, true), async (req, res) => {
    const parsed = physiognomyRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message || "Vui l\xF2ng \u0111\u1ED3ng \xFD \u0111i\u1EC1u kho\u1EA3n x\u1EED l\xFD \u1EA3nh t\u1EA1m th\u1EDDi v\xE0 cung c\u1EA5p t\u1ED1i thi\u1EC3u 1 \u1EA3nh khu\xF4n m\u1EB7t h\u1EE3p l\u1EC7 (t\u1ED1i \u0111a 3 g\xF3c)."
      });
      return;
    }
    const validatedImages = [];
    for (const img of parsed.data.images) {
      const check = decodeAndValidatePortrait(img);
      if (!check.ok) {
        res.status(400).json({ error: check.code, message: check.message });
        return;
      }
      validatedImages.push({
        angle: img.angle,
        mimeType: check.mimeType,
        cleanBase64: check.cleanBase64
      });
    }
    const wantsStream = (req.headers.accept || "").includes("text/event-stream");
    const lang = parsed.data.language;
    const mapError = (err) => {
      const code = err?.code;
      const status = err?.status;
      const rawMsg = String(err?.message || "");
      if (code === "GEMINI_API_KEY_NOT_CONFIGURED") {
        return {
          httpStatus: 503,
          error: "GEMINI_NOT_CONFIGURED",
          message: lang === "en" ? "Live AI vision analysis is temporarily unavailable on this server. You can still use the guided camera framing tool and all B\xE1t T\u1EF1, T\u1EED Vi, Numerology, and I Ching modules." : "D\u1ECBch v\u1EE5 ph\xE2n t\xEDch \u1EA3nh AI t\u1EA1m th\u1EDDi ch\u01B0a s\u1EB5n s\xE0ng tr\xEAn m\xE1y ch\u1EE7 n\xE0y. B\u1EA1n v\u1EABn c\xF3 th\u1EC3 d\xF9ng khung c\u0103n g\xF3c camera v\xE0 to\xE0n b\u1ED9 c\xE1c m\u1EE5c B\xE1t T\u1EF1, T\u1EED Vi, Th\u1EA7n s\u1ED1 h\u1ECDc & Kinh D\u1ECBch."
        };
      }
      if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMsg)) {
        return {
          httpStatus: 502,
          error: "UPSTREAM_AUTH_ERROR",
          message: lang === "en" ? "The vision analysis service could not authenticate right now. Please try again later while the service configuration is updated." : "D\u1ECBch v\u1EE5 ph\xE2n t\xEDch \u1EA3nh AI ch\u01B0a th\u1EC3 x\xE1c th\u1EF1c k\u1EBFt n\u1ED1i l\xFAc n\xE0y. Vui l\xF2ng th\u1EED l\u1EA1i sau khi qu\u1EA3n tr\u1ECB vi\xEAn ki\u1EC3m tra c\u1EA5u h\xECnh m\xE1y ch\u1EE7."
        };
      }
      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMsg)) {
        return {
          httpStatus: 429,
          error: "QUOTA_EXCEEDED",
          message: lang === "en" ? "Vision service quota reached. Please try again shortly." : "D\u1ECBch v\u1EE5 ph\xE2n t\xEDch \u0111ang \u0111\u1EA1t gi\u1EDBi h\u1EA1n l\u01B0\u1EE3t g\u1ECDi. Vui l\xF2ng th\u1EED l\u1EA1i sau \xEDt ph\xFAt."
        };
      }
      console.error("Physiognomy analysis error:", err);
      return {
        httpStatus: 502,
        error: "PHYSIOGNOMY_ENGINE_ERROR",
        message: lang === "en" ? "Could not analyze the portrait right now. Please try again with a clearer image." : "Kh\xF4ng th\u1EC3 ho\xE0n t\u1EA5t ph\xE2n t\xEDch h\xECnh \u1EA3nh l\xFAc n\xE0y. Vui l\xF2ng th\u1EED l\u1EA1i v\u1EDBi \u1EA3nh r\xF5 n\xE9t h\u01A1n."
      };
    };
    if (wantsStream) {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-store, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders();
      let closed = false;
      res.on("close", () => {
        closed = true;
      });
      const emit = (event, data) => {
        if (closed) return;
        res.write(`event: ${event}
data: ${JSON.stringify(data)}

`);
      };
      emit("progress", { stage: "validating", charsReceived: 0, elapsedMs: 0 });
      try {
        const analysis = await runPhysiognomyAnalysis({
          language: lang,
          images: validatedImages,
          birthContext: parsed.data.birthContext,
          onProgress: (evt) => emit("progress", evt)
        });
        emit("result", { analysis });
      } catch (err) {
        const mapped = mapError(err);
        emit("error", { error: mapped.error, message: mapped.message });
      } finally {
        if (!closed) res.end();
      }
      return;
    }
    try {
      const analysis = await runPhysiognomyAnalysis({
        language: lang,
        images: validatedImages,
        birthContext: parsed.data.birthContext
      });
      res.setHeader("Cache-Control", "no-store");
      res.json({ analysis });
    } catch (err) {
      const mapped = mapError(err);
      res.status(mapped.httpStatus).json({ error: mapped.error, message: mapped.message });
    }
  });
  app2.post("/api/palmistry/analyze", rateLimit(8, 6e4, true), async (req, res) => {
    const parsed = palmistryRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message || "Vui l\xF2ng \u0111\u1ED3ng \xFD \u0111i\u1EC1u kho\u1EA3n x\u1EED l\xFD \u1EA3nh t\u1EA1m th\u1EDDi v\xE0 cung c\u1EA5p t\u1ED1i thi\u1EC3u 1 \u1EA3nh l\xF2ng b\xE0n tay h\u1EE3p l\u1EC7 (t\u1ED1i \u0111a 2 tay)."
      });
      return;
    }
    const validatedImages = [];
    for (const img of parsed.data.images) {
      const check = decodeAndValidatePortrait({
        angle: img.hand,
        mimeType: img.mimeType,
        dataBase64: img.dataBase64
      });
      if (!check.ok) {
        res.status(400).json({ error: check.code, message: check.message });
        return;
      }
      validatedImages.push({
        hand: img.hand,
        mimeType: check.mimeType,
        cleanBase64: check.cleanBase64
      });
    }
    const wantsStream = (req.headers.accept || "").includes("text/event-stream");
    const lang = parsed.data.language;
    const mapError = (err) => {
      const code = err?.code;
      const status = err?.status;
      const rawMsg = String(err?.message || "");
      if (code === "GEMINI_API_KEY_NOT_CONFIGURED") {
        return {
          httpStatus: 503,
          error: "GEMINI_NOT_CONFIGURED",
          message: lang === "en" ? "Live AI palmistry is unavailable on this server right now. Switching to instant on-device geometry mode keeps everything private and functional." : "D\u1ECBch v\u1EE5 ph\xE2n t\xEDch ch\u1EC9 tay AI \u0111\xE1m m\xE2y t\u1EA1m ch\u01B0a s\u1EB5n s\xE0ng tr\xEAn m\xE1y ch\u1EE7 n\xE0y. Ch\u1EBF \u0111\u1ED9 H\xECnh h\u1ECDc C\u1EE5c b\u1ED9 tr\xEAn thi\u1EBFt b\u1ECB v\u1EABn ho\u1EA1t \u0111\u1ED9ng t\u1EE9c th\xEC v\xE0 b\u1EA3o m\u1EADt 100%."
        };
      }
      if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMsg)) {
        return {
          httpStatus: 502,
          error: "UPSTREAM_AUTH_ERROR",
          message: lang === "en" ? "The palm analysis service could not authenticate right now. Please try on-device mode or retry later." : "D\u1ECBch v\u1EE5 ph\xE2n t\xEDch ch\u1EC9 tay ch\u01B0a th\u1EC3 x\xE1c th\u1EF1c k\u1EBFt n\u1ED1i l\xFAc n\xE0y. B\u1EA1n c\xF3 th\u1EC3 chuy\u1EC3n sang ch\u1EBF \u0111\u1ED9 Tr\xEAn thi\u1EBFt b\u1ECB ho\u1EB7c th\u1EED l\u1EA1i sau."
        };
      }
      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMsg)) {
        return {
          httpStatus: 429,
          error: "QUOTA_EXCEEDED",
          message: lang === "en" ? "Analysis quota reached. Please try again shortly." : "D\u1ECBch v\u1EE5 ph\xE2n t\xEDch \u0111ang \u0111\u1EA1t gi\u1EDBi h\u1EA1n l\u01B0\u1EE3t g\u1ECDi. Vui l\xF2ng th\u1EED l\u1EA1i sau \xEDt ph\xFAt."
        };
      }
      console.error("Palmistry analysis error:", err);
      return {
        httpStatus: 502,
        error: "PALMISTRY_ENGINE_ERROR",
        message: lang === "en" ? "Could not analyze the palm image right now. Please retry with a clearer photo." : "Kh\xF4ng th\u1EC3 ho\xE0n t\u1EA5t ph\xE2n t\xEDch \u1EA3nh b\xE0n tay l\xFAc n\xE0y. Vui l\xF2ng th\u1EED l\u1EA1i v\u1EDBi \u1EA3nh r\xF5 n\xE9t h\u01A1n."
      };
    };
    if (wantsStream) {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-store, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders();
      let closed = false;
      res.on("close", () => {
        closed = true;
      });
      const emit = (event, data) => {
        if (closed) return;
        res.write(`event: ${event}
data: ${JSON.stringify(data)}

`);
      };
      emit("progress", { stage: "validating", charsReceived: 0, elapsedMs: 0 });
      try {
        const analysis = await runPalmistryAnalysis({
          language: lang,
          dominantHand: parsed.data.dominantHand,
          images: validatedImages,
          birthContext: parsed.data.birthContext,
          onProgress: (evt) => emit("progress", evt)
        });
        emit("result", { analysis });
      } catch (err) {
        const mapped = mapError(err);
        emit("error", { error: mapped.error, message: mapped.message });
      } finally {
        if (!closed) res.end();
      }
      return;
    }
    try {
      const analysis = await runPalmistryAnalysis({
        language: lang,
        dominantHand: parsed.data.dominantHand,
        images: validatedImages,
        birthContext: parsed.data.birthContext
      });
      res.setHeader("Cache-Control", "no-store");
      res.json({ analysis });
    } catch (err) {
      const mapped = mapError(err);
      res.status(mapped.httpStatus).json({ error: mapped.error, message: mapped.message });
    }
  });
  app2.put("/api/user/consent", requireAuth, (req, res) => {
    const parsed = consentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "T\xF9y ch\u1ECDn quy\u1EC1n ri\xEAng t\u01B0 ch\u01B0a h\u1EE3p l\u1EC7." });
      return;
    }
    const updated = updateUserConsent(req.authUser.id, parsed.data);
    res.json({ user: updated });
  });
  app2.get("/api/user/export", requireAuth, (req, res) => {
    const payload = exportUserData(req.authUser.id);
    res.setHeader("Content-Disposition", 'attachment; filename="thien-menh-ai-export.json"');
    res.json(payload);
  });
  app2.delete("/api/user/account", requireAuth, (req, res) => {
    deleteUserData(req.authUser.id);
    res.json({ ok: true });
  });
  app2.post("/api/telemetry/visit", rateLimit(120, 6e4), async (req, res) => {
    if (isKnownCrawlerUserAgent(req.headers["user-agent"])) {
      res.status(204).end();
      return;
    }
    const parsed = visitTelemetrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR" });
      return;
    }
    const maybeUser = getUserByToken(extractBearer(req));
    const safeScreen = ALLOWED_SCREENS.has(parsed.data.screen) ? parsed.data.screen : "dashboard";
    const allowNewVisitIncrement = newVisitIpLimiter.allow(extractClientIp(req));
    const localResult = recordVisitEvent({
      sessionId: parsed.data.sessionId,
      userId: maybeUser?.id ?? null,
      screen: safeScreen,
      device: parsed.data.device,
      lang: parsed.data.lang,
      referrerHost: parsed.data.referrerHost ?? null,
      allowNewVisitIncrement
    });
    const kvResult = await recordKvVisit({
      sessionId: parsed.data.sessionId,
      seedLifetime: localResult.stats.totalVisits,
      isScreenView: localResult.isScreenView
    });
    res.setHeader("Cache-Control", "no-store");
    res.json({ stats: kvResult?.stats ?? localResult.stats });
  });
  app2.post("/api/telemetry/heartbeat", rateLimit(120, 6e4), async (req, res) => {
    if (isKnownCrawlerUserAgent(req.headers["user-agent"])) {
      res.status(204).end();
      return;
    }
    const parsed = presenceHeartbeatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR" });
      return;
    }
    const maybeUser = getUserByToken(extractBearer(req));
    const safeScreen = ALLOWED_SCREENS.has(parsed.data.screen) ? parsed.data.screen : "landing";
    const localStats = touchPresence({
      sessionId: parsed.data.sessionId,
      screen: safeScreen,
      device: parsed.data.device,
      lang: parsed.data.lang,
      userId: maybeUser?.id ?? null
    });
    const kvStats = await touchKvPresence({ sessionId: parsed.data.sessionId });
    res.setHeader("Cache-Control", "no-store");
    res.json(kvStats ?? localStats);
  });
  app2.post("/api/telemetry/leave", rateLimit(120, 6e4), async (req, res) => {
    let rawBody = req.body;
    if (typeof rawBody === "string") {
      try {
        rawBody = JSON.parse(rawBody);
      } catch {
        res.status(204).end();
        return;
      }
    }
    const parsed = presenceLeaveSchema.safeParse(rawBody);
    if (!parsed.success) {
      res.status(204).end();
      return;
    }
    leavePresence(parsed.data.sessionId);
    await leaveKvPresence({ sessionId: parsed.data.sessionId });
    res.status(204).end();
  });
  app2.get("/api/stats/live", rateLimit(180, 6e4), async (_req, res) => {
    const kvStats = await readKvLiveStats();
    res.setHeader("Cache-Control", "no-store");
    res.json(kvStats ?? getPublicLiveStats());
  });
  app2.get("/api/notifications", requireAuth, (req, res) => {
    const notifications = getUserNotifications(req.authUser.id);
    const preferences = getUserNotificationPrefs(req.authUser.id);
    const pushSubscribed = getUserPushSubscriptions(req.authUser.id).length > 0;
    res.json({
      notifications,
      unreadCount: notifications.filter((n) => !n.readAt).length,
      preferences,
      pushSubscribed
    });
  });
  app2.post("/api/notifications/sync", requireAuth, rateLimit(20, 6e4), async (req, res) => {
    const clientHourRaw = Number(req.body?.localHour);
    const localHour = Number.isFinite(clientHourRaw) ? Math.max(0, Math.min(23, Math.floor(clientHourRaw))) : (/* @__PURE__ */ new Date()).getHours();
    const checkedInToday = typeof req.body?.checkedInToday === "boolean" ? req.body.checkedInToday : void 0;
    const currentStreakRaw = Number(req.body?.currentStreak);
    const currentStreak = Number.isFinite(currentStreakRaw) ? Math.max(0, Math.min(999, Math.floor(currentStreakRaw))) : void 0;
    const rawMirrorStatus = req.body?.decisionMirrorStatus;
    const decisionMirrorStatus = rawMirrorStatus === "none" || rawMirrorStatus === "locked_pending_review" || rawMirrorStatus === "reviewed" ? rawMirrorStatus : void 0;
    const { created, notifications } = syncUserSmartNotifications(req.authUser.id, {
      localHour,
      checkedInToday,
      currentStreak,
      decisionMirrorStatus
    });
    const prefs = getUserNotificationPrefs(req.authUser.id);
    const subs = getUserPushSubscriptions(req.authUser.id);
    const canPushNow = prefs.pushEnabled && subs.length > 0 && !isWithinQuietHours(localHour, prefs);
    let pushAttempted = 0;
    let pushDelivered = 0;
    if (canPushNow && created.length > 0) {
      const topAlert = created[0];
      const isEn = req.authUser.preferredLanguage === "en";
      for (const sub of subs) {
        pushAttempted += 1;
        const result = await sendWebPushMessage(sub, {
          title: isEn ? topAlert.titleEn : topAlert.titleVi,
          body: isEn ? topAlert.bodyEn : topAlert.bodyVi,
          tag: topAlert.dedupeKey,
          targetScreen: topAlert.targetScreen
        });
        if (result.ok) pushDelivered += 1;
        if (result.expired) removeExpiredPushSubscription(sub.endpoint);
      }
    }
    res.json({
      createdCount: created.length,
      pushAttempted,
      pushDelivered,
      notifications,
      unreadCount: notifications.filter((n) => !n.readAt).length,
      preferences: prefs,
      pushSubscribed: subs.length > 0
    });
  });
  app2.post("/api/notifications/:id/read", requireAuth, (req, res) => {
    const item = markNotificationRead(req.authUser.id, String(req.params.id));
    if (!item) {
      res.status(404).json({ error: "NOT_FOUND", message: "Kh\xF4ng t\xECm th\u1EA5y th\xF4ng b\xE1o." });
      return;
    }
    res.json({ notification: item });
  });
  app2.post("/api/notifications/read-all", requireAuth, (req, res) => {
    const count = markAllNotificationsRead(req.authUser.id);
    res.json({ updated: count });
  });
  app2.delete("/api/notifications/:id", requireAuth, (req, res) => {
    const ok2 = dismissNotification(req.authUser.id, String(req.params.id));
    if (!ok2) {
      res.status(404).json({ error: "NOT_FOUND", message: "Kh\xF4ng t\xECm th\u1EA5y th\xF4ng b\xE1o." });
      return;
    }
    res.json({ ok: true });
  });
  app2.get("/api/notifications/preferences", requireAuth, (req, res) => {
    res.json({ preferences: getUserNotificationPrefs(req.authUser.id) });
  });
  app2.put("/api/notifications/preferences", requireAuth, (req, res) => {
    const parsed = notificationPrefsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "C\xE0i \u0111\u1EB7t th\xF4ng b\xE1o kh\xF4ng h\u1EE3p l\u1EC7." });
      return;
    }
    const saved = saveUserNotificationPrefs(req.authUser.id, parsed.data);
    res.json({ preferences: saved });
  });
  app2.get("/api/push/public-key", (_req, res) => {
    res.json(getVapidPublicInfo());
  });
  app2.post("/api/push/subscribe", requireAuth, rateLimit(15, 6e4), (req, res) => {
    const parsed = pushSubscriptionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "\u0110\u0103ng k\xFD th\xF4ng b\xE1o \u0111\u1EA9y kh\xF4ng h\u1EE3p l\u1EC7." });
      return;
    }
    try {
      upsertPushSubscription(
        req.authUser.id,
        parsed.data,
        String(req.headers["user-agent"] || "")
      );
      res.status(201).json({ ok: true });
    } catch (e) {
      if (e.message === "INVALID_PUSH_ENDPOINT") {
        res.status(400).json({ error: "INVALID_ENDPOINT", message: "Endpoint th\xF4ng b\xE1o \u0111\u1EA9y kh\xF4ng an to\xE0n." });
        return;
      }
      res.status(500).json({ error: "INTERNAL_ERROR", message: "Kh\xF4ng th\u1EC3 \u0111\u0103ng k\xFD th\xF4ng b\xE1o \u0111\u1EA9y." });
    }
  });
  app2.delete("/api/push/unsubscribe", requireAuth, (req, res) => {
    const endpoint = typeof req.body?.endpoint === "string" ? req.body.endpoint : void 0;
    removePushSubscription(req.authUser.id, endpoint);
    res.json({ ok: true });
  });
  app2.post("/api/push/test", requireAuth, rateLimit(6, 6e4), async (req, res) => {
    const subs = getUserPushSubscriptions(req.authUser.id);
    if (subs.length === 0) {
      res.status(400).json({
        error: "NO_PUSH_SUBSCRIPTION",
        message: "Thi\u1EBFt b\u1ECB n\xE0y ch\u01B0a b\u1EADt quy\u1EC1n th\xF4ng b\xE1o \u0111\u1EA9y."
      });
      return;
    }
    let delivered = 0;
    let lastError;
    for (const sub of subs) {
      const result = await sendWebPushMessage(sub, {
        title: "Thi\xEAn M\u1EC7nh AI \xB7 Th\u1EED nghi\u1EC7m th\xE0nh c\xF4ng",
        body: "Th\xF4ng b\xE1o \u0111\u1EA9y th\xF4ng minh c\xE1 nh\xE2n h\xF3a \u0111\xE3 s\u1EB5n s\xE0ng ho\u1EA1t \u0111\u1ED9ng tr\xEAn thi\u1EBFt b\u1ECB n\xE0y.",
        tag: "tm-push-test",
        targetScreen: "dashboard"
      });
      if (result.ok) delivered += 1;
      else {
        lastError = result.error;
        if (result.expired) removeExpiredPushSubscription(sub.endpoint);
      }
    }
    res.json({ delivered, total: subs.length, lastError });
  });
  app2.get("/api/admin/overview", requireAuth, requireAdmin, (_req, res) => {
    const vapid = getVapidPublicInfo();
    const aiStatus = getAiGatewayStatus();
    res.json(getAdminOverview(vapid.mode, aiStatus.geminiConfigured || aiStatus.openaiCompatConfigured));
  });
  app2.get("/api/admin/security", requireAuth, requireAdmin, (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(securityShield.getSnapshot());
  });
  app2.get("/api/admin/users", requireAuth, requireAdmin, (req, res) => {
    const search = typeof req.query.q === "string" ? req.query.q : "";
    const filter = typeof req.query.filter === "string" ? req.query.filter : "all";
    res.json({ users: listAdminUsers(search, filter) });
  });
  app2.patch("/api/admin/users/:id/status", requireAuth, requireAdmin, (req, res) => {
    const parsed = adminUserStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "Tr\u1EA1ng th\xE1i kh\xF4ng h\u1EE3p l\u1EC7." });
      return;
    }
    try {
      const updated = setAdminUserStatus(req.authUser.id, String(req.params.id), parsed.data.status);
      if (!updated) {
        res.status(404).json({ error: "NOT_FOUND", message: "Kh\xF4ng t\xECm th\u1EA5y ng\u01B0\u1EDDi d\xF9ng." });
        return;
      }
      res.json({ user: updated });
    } catch (e) {
      if (e.message === "CANNOT_SUSPEND_ADMIN") {
        res.status(403).json({
          error: "CANNOT_SUSPEND_ADMIN",
          message: "Kh\xF4ng th\u1EC3 t\u1EA1m kh\xF3a t\xE0i kho\u1EA3n Qu\u1EA3n tr\u1ECB h\u1EC7 th\u1ED1ng g\u1ED1c."
        });
        return;
      }
      res.status(500).json({ error: "INTERNAL_ERROR", message: "Kh\xF4ng th\u1EC3 c\u1EADp nh\u1EADt tr\u1EA1ng th\xE1i t\xE0i kho\u1EA3n." });
    }
  });
  app2.get("/api/admin/audit", requireAuth, requireAdmin, (req, res) => {
    const limit = Number(req.query.limit || 100);
    res.json({ logs: getAdminAuditLogs(Number.isFinite(limit) ? limit : 100) });
  });
  app2.get("/api/admin/export-csv", requireAuth, requireAdmin, (_req, res) => {
    const rows = listAdminUsers("", "all");
    const header = [
      "email",
      "fullName",
      "role",
      "status",
      "authProvider",
      "emailVerified",
      "hasBirthProfile",
      "predictionCount",
      "verifiedCount",
      "councilCount",
      "pushSubscribed",
      "visitCount",
      "createdAt",
      "lastActiveAt"
    ];
    const lines = [
      header.map(escapeCsvCell).join(","),
      ...rows.map(
        (r) => [
          r.email,
          r.fullName,
          r.role,
          r.status,
          r.authProvider,
          r.emailVerified,
          r.hasBirthProfile,
          r.predictionCount,
          r.verifiedCount,
          r.councilCount,
          r.pushSubscribed,
          r.visitCount,
          r.createdAt,
          r.lastActiveAt ?? ""
        ].map(escapeCsvCell).join(",")
      )
    ];
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="thien-menh-users-report.csv"');
    res.send("\uFEFF" + lines.join("\r\n"));
  });
  app2.post("/api/admin/notifications/send", requireAuth, requireAdmin, rateLimit(20, 6e4), async (req, res) => {
    const parsed = adminBroadcastSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: "N\u1ED9i dung th\xF4ng b\xE1o ch\u01B0a \u0111\u1EA7y \u0111\u1EE7." });
      return;
    }
    const safeScreen = ALLOWED_SCREENS.has(parsed.data.targetScreen) ? parsed.data.targetScreen : "dashboard";
    const { count, pushTargets } = createAdminBroadcast({
      adminId: req.authUser.id,
      audience: parsed.data.audience,
      targetUserId: parsed.data.targetUserId,
      titleVi: parsed.data.titleVi,
      bodyVi: parsed.data.bodyVi,
      titleEn: parsed.data.titleEn,
      bodyEn: parsed.data.bodyEn,
      targetScreen: safeScreen,
      priority: parsed.data.priority
    });
    let pushDelivered = 0;
    for (const target of pushTargets) {
      const result = await sendWebPushMessage(target.subscription, {
        title: target.title,
        body: target.body,
        tag: target.tag,
        targetScreen: target.targetScreen
      });
      if (result.ok) pushDelivered += 1;
      if (result.expired) removeExpiredPushSubscription(target.subscription.endpoint);
    }
    res.status(201).json({
      inAppSent: count,
      pushTargets: pushTargets.length,
      pushDelivered
    });
  });
  app2.get("/api/seo/indexnow-status", requireAuth, requireAdmin, (_req, res) => {
    const cfg = resolveIndexNowConfig();
    res.json({
      configured: true,
      host: cfg.host,
      keyLocation: cfg.keyLocation,
      urlCount: CORE_INDEXNOW_URLS.length
    });
  });
  app2.post("/api/seo/indexnow", requireAuth, requireAdmin, rateLimit(6, 6e4), async (req, res) => {
    const parsed = indexNowSubmitSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "Danh s\xE1ch URL g\u1EEDi t\u1EDBi IndexNow ch\u01B0a h\u1EE3p l\u1EC7."
      });
      return;
    }
    const result = await submitIndexNow(parsed.data.urls);
    res.status(result.ok ? 200 : 502).json(result);
  });
  const setMcpCors = (res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Mcp-Session-Id");
  };
  app2.options("/api/mcp", (_req, res) => {
    setMcpCors(res);
    res.status(204).end();
  });
  app2.get("/.well-known/mcp.json", (_req, res) => {
    setMcpCors(res);
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.json({
      schema_version: MCP_PROTOCOL_VERSION,
      name: MCP_SERVER_INFO.name,
      display_name: MCP_SERVER_INFO.title,
      description: "Public read-only MCP server providing deterministic Daily Cosmic Pulse, Four Pillars (B\xE1t T\u1EF1), Pythagorean Numerology, and ODF module discovery founded by Gi\xE1o S\u01B0 \u2013 Prof.TOAN.",
      author: MCP_SERVER_INFO.founder,
      homepage: MCP_SERVER_INFO.websiteUrl,
      documentation: "https://thienmenhai.vercel.app/llms-full.txt",
      transport: {
        type: "streamable-http",
        endpoint: "https://thienmenhai.vercel.app/api/mcp",
        methods: ["POST", "GET"]
      },
      authentication: { type: "none", note: "Stateless, deterministic, read-only public tools." },
      capabilities: { tools: true, resources: true, prompts: true },
      tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description }))
    });
  });
  app2.get("/api/mcp", (_req, res) => {
    setMcpCors(res);
    res.json({
      protocolVersion: MCP_PROTOCOL_VERSION,
      serverInfo: MCP_SERVER_INFO,
      readOnly: true,
      tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
      resources: MCP_RESOURCES.map((r) => ({ uri: r.uri, name: r.name })),
      manifest: "/.well-known/mcp.json",
      docs: "/llms-full.txt"
    });
  });
  app2.post("/api/mcp", rateLimit(60, 6e4, true), (req, res) => {
    setMcpCors(res);
    const body = req.body;
    if (Array.isArray(body)) {
      if (body.length === 0 || body.length > 20) {
        res.status(400).json({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32600, message: "Batch size must be between 1 and 20." }
        });
        return;
      }
      const replies = body.map((item) => handleMcpRequest(item)).filter((r) => r !== null);
      if (replies.length === 0) {
        res.status(202).end();
        return;
      }
      res.json(replies);
      return;
    }
    const reply = handleMcpRequest(body);
    if (reply === null) {
      res.status(202).end();
      return;
    }
    res.json(reply);
  });
  app2.use((err, _req, res, _next) => {
    if (err && typeof err === "object" && "type" in err && err.type === "entity.parse.failed") {
      res.status(400).json({ error: "INVALID_JSON", message: "D\u1EEF li\u1EC7u g\u1EEDi l\xEAn kh\xF4ng \u0111\xFAng \u0111\u1ECBnh d\u1EA1ng JSON." });
      return;
    }
    if (err && typeof err === "object" && "type" in err && err.type === "entity.too.large") {
      res.status(413).json({ error: "PAYLOAD_TOO_LARGE", message: "Dung l\u01B0\u1EE3ng d\u1EEF li\u1EC7u g\u1EEDi l\xEAn v\u01B0\u1EE3t qu\xE1 gi\u1EDBi h\u1EA1n." });
      return;
    }
    console.error("Unhandled API error:", err);
    if (!res.headersSent) {
      res.status(500).json({ error: "INTERNAL_ERROR", message: "\u0110\xE3 x\u1EA3y ra l\u1ED7i m\xE1y ch\u1EE7." });
    }
  });
  return app2;
}

// server/vercelEntry.ts
var app = createApiApp();
var vercelEntry_default = app;
export {
  vercelEntry_default as default
};
