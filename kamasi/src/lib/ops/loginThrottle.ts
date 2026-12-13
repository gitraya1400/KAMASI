declare global {
  var __loginFailMap: Map<string, number[]> | undefined;
}

const WINDOW_MS = 15 * 60_000;
const MAX_FAILS = 10;

function map(): Map<string, number[]> {
  if (!globalThis.__loginFailMap) globalThis.__loginFailMap = new Map();
  return globalThis.__loginFailMap;
}

export function clientKey(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export function isLoginThrottled(key: string): boolean {
  const now = Date.now();
  const fails = (map().get(key) || []).filter((t) => now - t < WINDOW_MS);
  map().set(key, fails);
  return fails.length >= MAX_FAILS;
}

export function recordLoginFail(key: string): void {
  const fails = map().get(key) || [];
  fails.push(Date.now());
  map().set(key, fails);
}

export function clearLoginFails(key: string): void {
  map().delete(key);
}
