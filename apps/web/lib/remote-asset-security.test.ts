import { describe, expect, it } from "vitest";

import {
  assertSafeRemoteAssetUrl,
  isPublicIpAddress,
  isSafeRemoteAssetHostname,
} from "./remote-asset-security";

describe("remote asset security", () => {
  it("rejects private, loopback, and link-local IP addresses", () => {
    expect(isPublicIpAddress("8.8.8.8")).toBe(true);
    expect(isPublicIpAddress("127.0.0.1")).toBe(false);
    expect(isPublicIpAddress("10.0.0.8")).toBe(false);
    expect(isPublicIpAddress("169.254.169.254")).toBe(false);
    expect(isPublicIpAddress("::1")).toBe(false);
    expect(isPublicIpAddress("fd00::1")).toBe(false);
  });

  it("rejects local hostnames before any network lookup", () => {
    expect(isSafeRemoteAssetHostname("localhost")).toBe(false);
    expect(isSafeRemoteAssetHostname("metadata.google.internal")).toBe(false);
    expect(isSafeRemoteAssetHostname("assets.example.com")).toBe(true);
  });

  it("requires HTTPS and only accepts public DNS results", async () => {
    await expect(
      assertSafeRemoteAssetUrl(new URL("http://assets.example.com/image.png")),
    ).rejects.toThrow("HTTPS");
    await expect(
      assertSafeRemoteAssetUrl(
        new URL("https://assets.example.com/image.png"),
        async () => [{ address: "10.0.0.5" }],
      ),
    ).rejects.toThrow("不安全");
    await expect(
      assertSafeRemoteAssetUrl(
        new URL("https://assets.example.com/image.png"),
        async () => [{ address: "8.8.8.8" }],
      ),
    ).resolves.toBeUndefined();
  });
});
