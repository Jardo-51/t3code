import type { DesktopUpdateState } from "@t3tools/contracts/ipc";
import { describe, expect, it } from "vite-plus/test";
import {
  isServerNetworkAccessible,
  resolveServerPairingEndpoints,
  resolveLocalVersionStatusLabel,
} from "./ConnectionsSettings.logic";

describe("resolveServerPairingEndpoints", () => {
  const directEndpoints = [
    { kind: "tailnet", httpBaseUrl: "http://100.84.12.7:3773/" },
    { kind: "lan", httpBaseUrl: "http://192.168.1.42:3773/" },
  ] as const;

  it.each([
    { href: "http://localhost:3773/settings", servedByEnvironment: true, count: 2 },
    { href: "http://192.168.1.42:3773/settings", servedByEnvironment: true, count: 0 },
    { href: "http://192.168.1.42:3773/settings", servedByEnvironment: false, count: 2 },
  ])("$href served=$servedByEnvironment", ({ href, servedByEnvironment, count }) => {
    const endpoints = resolveServerPairingEndpoints({
      directEndpoints,
      servedByEnvironment,
      currentHref: href,
    });
    expect(endpoints).toHaveLength(count);
    if (count > 0) expect(endpoints[0]?.reachability).toBe("lan");
  });
});

describe("isServerNetworkAccessible", () => {
  const served = [{ kind: "tailnet", httpBaseUrl: "https://host.example.ts.net:8443/" }] as const;
  it.each([
    { authPolicy: "remote-reachable", directEndpoints: undefined, expected: true },
    { authPolicy: "loopback-browser", directEndpoints: undefined, expected: false },
    { authPolicy: "loopback-browser", directEndpoints: served, expected: true },
  ] as const)("$authPolicy with $directEndpoints.length endpoints", (row) => {
    expect(isServerNetworkAccessible(row)).toBe(row.expected);
  });
});

describe("resolveLocalVersionStatusLabel", () => {
  const baseState: DesktopUpdateState = {
    enabled: true,
    channel: "latest",
    status: "up-to-date",
    currentVersion: "0.1.16",
    hostArch: "arm64",
    appArch: "arm64",
    runningUnderArm64Translation: false,
    availableVersion: null,
    downloadedVersion: null,
    downloadPercent: null,
    checkedAt: "2026-12-17T00:00:00.000Z",
    message: null,
    errorContext: null,
    canRetry: false,
    releaseNotes: [],
    omittedReleaseCount: 0,
  };

  it.each([
    { errorContext: "check", availableVersion: null, expected: "Could not check for updates" },
    { errorContext: "download", availableVersion: null, expected: "Update failed" },
    { errorContext: "download", availableVersion: "0.1.17", expected: "Update 0.1.17 available" },
  ] as const)("labels a failed $errorContext with $availableVersion", (row) => {
    expect(
      resolveLocalVersionStatusLabel({
        ...baseState,
        status: "error",
        errorContext: row.errorContext,
        availableVersion: row.availableVersion,
        canRetry: row.availableVersion !== null,
      }),
    ).toBe(row.expected);
  });
});
