/**
 * The caller's IP, for rate limiting.
 *
 * `X-Forwarded-For` is a list, and anyone can send their own copy of it. Each proxy appends the address it saw
 * to the END, so only the last entry (added by our own proxy, e.g. Vercel or nginx) can be trusted. Reading the
 * first entry would let an attacker pick a fresh "IP" on every request and dodge the per-IP limit.
 */
export function clientIpFrom(h: Pick<Headers, "get">): string {
  const forwarded = h.get("x-forwarded-for")?.split(",").map((part) => part.trim()).filter(Boolean);
  return forwarded?.at(-1) || h.get("x-real-ip")?.trim() || "unknown";
}
