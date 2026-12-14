import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

type AddressLookup = (
  hostname: string,
  options: { all: true; verbatim: true },
) => Promise<Array<{ address: string }>>;

const blockedHostnames = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata",
]);

function normalizedHost(value: string) {
  return value.trim().toLowerCase().replace(/^\[|\]$/gu, "").replace(/\.$/u, "");
}

export function isPublicIpAddress(value: string) {
  const address = normalizedHost(value);
  const family = isIP(address);

  if (family === 4) {
    const octets = address.split(".").map(Number);
    const [first, second] = octets;

    return !(
      first === 0 ||
      first === 10 ||
      first === 127 ||
      first >= 224 ||
      (first === 100 && second >= 64 && second <= 127) ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 0) ||
      (first === 192 && second === 168) ||
      (first === 198 && (second === 18 || second === 19))
    );
  }

  if (family === 6) {
    const lower = address.toLowerCase();
    const mappedIpv4 = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/u)?.[1];
    if (mappedIpv4) return isPublicIpAddress(mappedIpv4);

    return !(
      lower === "::" ||
      lower === "::1" ||
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      lower.startsWith("fe8") ||
      lower.startsWith("fe9") ||
      lower.startsWith("fea") ||
      lower.startsWith("feb")
    );
  }

  return false;
}

export function isSafeRemoteAssetHostname(hostname: string) {
  const host = normalizedHost(hostname);

  if (!host || blockedHostnames.has(host)) return false;
  if (host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return false;
  }

  return isIP(host) === 0 || isPublicIpAddress(host);
}

export async function assertSafeRemoteAssetUrl(
  value: URL,
  resolveAddresses: AddressLookup = lookup,
) {
  if (value.protocol !== "https:") {
    throw new Error("仅允许从 HTTPS 地址下载远程图片。");
  }

  if (!isSafeRemoteAssetHostname(value.hostname)) {
    throw new Error("远程图片地址不能指向本机或私有网络。");
  }

  if (isIP(normalizedHost(value.hostname)) !== 0) return;

  const addresses = await resolveAddresses(value.hostname, {
    all: true,
    verbatim: true,
  });

  if (addresses.length === 0 || addresses.some((entry) => !isPublicIpAddress(entry.address))) {
    throw new Error("远程图片地址解析到了不安全的网络地址。");
  }
}
