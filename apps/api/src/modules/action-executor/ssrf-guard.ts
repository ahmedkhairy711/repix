import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export class SsrfBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SsrfBlockedError';
  }
}

export type DnsResolverFn = (hostname: string) => Promise<string[]>;

export async function defaultDnsResolver(hostname: string): Promise<string[]> {
  const entries = await lookup(hostname, { all: true, verbatim: true });
  return entries.map((entry) => entry.address);
}

function parseIpv4(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) {
    return null;
  }
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null;
  }
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0, nums[3] ?? 0];
}

export function isBlockedIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();

  // IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1 or ::ffff:169.254.169.254
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    if (isIP(mapped) === 4) {
      return isBlockedIpAddress(mapped);
    }
    // Hex form e.g. ::ffff:7f00:1
    return true;
  }

  const family = isIP(ip);
  if (family === 4) {
    const octets = parseIpv4(ip);
    if (!octets) {
      return true;
    }
    const [a, b] = octets;
    return (
      a === 0 || // 0.0.0.0/8 unspecified
      a === 10 || // 10.0.0.0/8 private
      (a === 100 && b >= 64 && b <= 127) || // 100.64.0.0/10 CGNAT
      a === 127 || // 127.0.0.0/8 loopback
      (a === 169 && b === 254) || // 169.254.0.0/16 link-local & cloud metadata
      (a === 172 && b >= 16 && b <= 31) || // 172.16.0.0/12 private
      (a === 192 && b === 168) || // 192.168.0.0/16 private
      a >= 224 // multicast & reserved
    );
  }

  if (family === 6) {
    return (
      ip === '::' ||
      ip === '::1' ||
      ip.startsWith('fc') ||
      ip.startsWith('fd') ||
      ip.startsWith('fe8') ||
      ip.startsWith('fe9') ||
      ip.startsWith('fea') ||
      ip.startsWith('feb') ||
      ip.startsWith('ff')
    );
  }

  return true;
}

export function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (lower.length === 0) {
    return true;
  }
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal'
  ) {
    return true;
  }
  return false;
}

export interface ValidateUrlStaticOptions {
  requireHttps: boolean;
  allowedDomains?: readonly string[];
  /**
   * Local development/test opt-in ONLY (`NODE_ENV !== 'production'` and `ALLOW_LOCAL_DEV_EGRESS=true`).
   * Allows loopback targets (`localhost`, `127.0.0.1`, `::1`) while STILL blocking cloud metadata
   * (`169.254.169.254`) and RFC1918 private LAN ranges (`10.x`, `172.16.x`, `192.168.x`).
   */
  allowLocalLoopback?: boolean;
}

function isLoopbackHostOrIp(value: string): boolean {
  const lower = value.trim().toLowerCase().replace(/\.$/, '');
  return (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '::ffff:127.0.0.1'
  );
}

/**
 * Synchronous URL validation used on configuration save AND before DNS lookup.
 */
export function validateTargetUrlStatic(rawUrl: string, options: ValidateUrlStaticOptions): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SsrfBlockedError('Target URL is malformed');
  }

  if (options.requireHttps) {
    if (parsed.protocol !== 'https:') {
      throw new SsrfBlockedError('Only HTTPS target URLs are permitted');
    }
  } else if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new SsrfBlockedError('Only HTTP or HTTPS target URLs are permitted');
  }

  if (parsed.username.length > 0 || parsed.password.length > 0) {
    throw new SsrfBlockedError('Embedded URL credentials are not allowed');
  }

  const hostname = parsed.hostname.toLowerCase();
  const strippedIp =
    hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname;
  const allowThisLoopback =
    options.allowLocalLoopback === true && !options.requireHttps && isLoopbackHostOrIp(strippedIp);

  if (!allowThisLoopback && isBlockedHostname(hostname)) {
    throw new SsrfBlockedError('Local or internal hostnames are blocked');
  }

  if (!allowThisLoopback && isIP(strippedIp) !== 0 && isBlockedIpAddress(strippedIp)) {
    throw new SsrfBlockedError('Private, loopback, or metadata IP addresses are blocked');
  }

  if (options.allowedDomains && options.allowedDomains.length > 0) {
    const allowed = options.allowedDomains.some(
      (domain) => domain.trim().toLowerCase() === hostname,
    );
    if (!allowed) {
      throw new SsrfBlockedError('Target host is not in the system allowedDomains list');
    }
  }

  return parsed;
}

/**
 * Full SSRF validation including DNS resolution check to prevent DNS rebinding
 * and split-horizon private IP resolution.
 */
export async function assertSafeEgressUrl(
  rawUrl: string,
  options: ValidateUrlStaticOptions & { dnsResolver?: DnsResolverFn },
): Promise<URL> {
  const parsed = validateTargetUrlStatic(rawUrl, options);
  const hostname = parsed.hostname.toLowerCase();
  const strippedIp =
    hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname;
  const allowThisLoopback =
    options.allowLocalLoopback === true && !options.requireHttps && isLoopbackHostOrIp(strippedIp);

  if (isIP(strippedIp) !== 0) {
    if (!allowThisLoopback && isBlockedIpAddress(strippedIp)) {
      throw new SsrfBlockedError('Target IP address is blocked');
    }
    return parsed;
  }

  const resolve = options.dnsResolver ?? defaultDnsResolver;
  let addresses: string[];
  try {
    addresses = await resolve(hostname);
  } catch {
    throw new SsrfBlockedError('Could not resolve target hostname');
  }

  if (addresses.length === 0) {
    throw new SsrfBlockedError('Target hostname resolved to no IP addresses');
  }

  for (const ip of addresses) {
    const ipAllowedLoopback = allowThisLoopback && isLoopbackHostOrIp(ip);
    if (!ipAllowedLoopback && isBlockedIpAddress(ip)) {
      throw new SsrfBlockedError('Target hostname resolved to a blocked private or metadata IP');
    }
  }

  return parsed;
}
