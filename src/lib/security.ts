export const GEO_COOKIE = "xaomi_geo";

export const aiAndBadBotAgents = [
  "GPTBot",
  "ChatGPT-User",
  "OAI-SearchBot",
  "ClaudeBot",
  "Claude-Web",
  "anthropic-ai",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "Bytespider",
  "PerplexityBot",
  "Perplexity-User",
  "Meta-ExternalAgent",
  "Meta-ExternalFetcher",
  "FacebookBot",
  "Amazonbot",
  "cohere-ai",
  "Diffbot",
  "Omgilibot",
  "Omgili",
  "YouBot",
  "AI2Bot",
  "Ai2Bot-Dolma",
  "Timpibot",
  "Webzio-Extended",
  "ImagesiftBot",
  "VelenPublicWebCrawler",
  "Scrapy",
  "SemrushBot",
  "AhrefsBot",
  "MJ12bot",
  "DotBot",
  "BLEXBot",
  "DataForSeoBot",
  "PetalBot",
  "YandexBot",
  "Baiduspider",
  "Sogou",
] as const;

const aiAndBadBotPattern = new RegExp(
  aiAndBadBotAgents.map((agent) => agent.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
  "i",
);

const automationOrScannerPattern =
  /headlesschrome|phantomjs|playwright|puppeteer|selenium|python-requests|python-urllib|httpx|aiohttp|go-http-client|curl\/|wget\/|libwww-perl|apache-httpclient|okhttp|axios\/|sqlmap|nikto|nmap|wpscan|nuclei|zgrab|masscan|acunetix|nessus|gobuster|ffuf|dirbuster/i;

const searchOrSocialPreviewPattern =
  /googlebot|bingbot|facebookexternalhit|facebot|zalo|twitterbot|discordbot|slackbot|whatsapp|telegrambot|linkedinbot/i;

const genericBotPattern =
  /bot\b|crawler|spider|slurp|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|vercel-screenshot|headless/i;

const suspiciousExtPattern = /\.(php|asp|aspx|jsp|cgi|bak|old|sql|ini|yml|yaml|log)$/i;
const suspiciousSegmentPattern =
  /\/(\.env|\.git|\.svn|\.htaccess|\.htpasswd|\.ds_store|wp-admin|wp-login|wp-content|wp-includes|xmlrpc|phpmyadmin|pma|adminer|cgi-bin|actuator|vendor\/phpunit|backup)(\/|$|\.)/i;

export function isSearchOrSocialPreviewBot(ua: string | null): boolean {
  if (!ua) return false;
  if (/applebot-extended/i.test(ua)) return false;
  if (searchOrSocialPreviewPattern.test(ua)) return true;
  return /applebot/i.test(ua);
}

export function isAiOrBadBot(ua: string | null): boolean {
  const value = ua?.trim() ?? "";
  if (!value) return true;
  if (aiAndBadBotPattern.test(value)) return true;
  if (isSearchOrSocialPreviewBot(value)) return false;
  return automationOrScannerPattern.test(value);
}

export function isAnyBot(ua: string | null): boolean {
  const value = ua?.trim() ?? "";
  if (!value) return true;
  if (isAiOrBadBot(value)) return true;
  if (isSearchOrSocialPreviewBot(value)) return true;
  return genericBotPattern.test(value);
}

export function isSuspiciousProbePath(pathname: string): boolean {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return true;
  }
  const lower = decoded.toLowerCase();
  if (suspiciousExtPattern.test(lower)) return true;
  return suspiciousSegmentPattern.test(lower);
}

export function getClientIp(headers: Headers): string {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return "unknown";
}

export function getCountryCode(headers: Headers): string | null {
  const raw = headers.get("x-vercel-ip-country")?.trim().toUpperCase();
  if (!raw || !/^[A-Z]{2}$/.test(raw)) return null;
  return raw;
}

export function isAllowedCountry(country: string | null): boolean {
  if (country === null) return true;
  const configured = (process.env.ALLOWED_COUNTRIES ?? "VN")
    .split(",")
    .map((code) => code.trim().toUpperCase())
    .filter((code) => /^[A-Z]{2}$/.test(code));
  const allowed = configured.length > 0 ? configured : ["VN"];
  return allowed.includes(country.toUpperCase());
}

const RATE_LIMIT_MAX_KEYS = 2000;
const rateBuckets = new Map<string, number[]>();

function pruneRateBuckets(now: number, maxWindowMs: number) {
  for (const [key, timestamps] of rateBuckets) {
    const active = timestamps.filter((time) => now - time < maxWindowMs);
    if (active.length === 0) rateBuckets.delete(key);
    else rateBuckets.set(key, active);
  }
  while (rateBuckets.size > RATE_LIMIT_MAX_KEYS) {
    const oldestKey = rateBuckets.keys().next().value;
    if (oldestKey === undefined) break;
    rateBuckets.delete(oldestKey);
  }
}

export function isRateLimited(
  key: string,
  maxAttempts: number,
  windowMs: number,
): { limited: boolean; retryAfterSec: number } {
  const now = Date.now();
  const active = (rateBuckets.get(key) ?? []).filter((time) => now - time < windowMs);
  if (active.length === 0) {
    rateBuckets.delete(key);
    return { limited: false, retryAfterSec: 0 };
  }
  rateBuckets.set(key, active);
  if (active.length < maxAttempts) {
    return { limited: false, retryAfterSec: 0 };
  }
  const oldest = active[0];
  return { limited: true, retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)) };
}

export function recordRateLimitHit(
  key: string,
  maxAttempts: number,
  windowMs: number,
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (rateBuckets.size >= RATE_LIMIT_MAX_KEYS) {
    pruneRateBuckets(now, windowMs);
  }
  const active = (rateBuckets.get(key) ?? []).filter((time) => now - time < windowMs);
  if (active.length >= maxAttempts) {
    rateBuckets.set(key, active);
    const oldest = active[0];
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)) };
  }
  active.push(now);
  rateBuckets.set(key, active);
  return { allowed: true, retryAfterSec: 0 };
}

export function clearRateLimit(key: string): void {
  rateBuckets.delete(key);
}
