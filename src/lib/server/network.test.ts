import { describe, expect, it } from "vitest";
import { createLanUrls } from "./network";

describe("createLanUrls", () => {
  it("returns LAN URLs from non-internal IPv4 network interfaces", () => {
    expect(
      createLanUrls({
        port: 3000,
        interfaces: {
          lo0: [{ address: "127.0.0.1", family: "IPv4", internal: true }],
          en0: [{ address: "192.168.2.115", family: "IPv4", internal: false }],
          awdl0: [{ address: "fe80::1", family: "IPv6", internal: false }],
        },
      }),
    ).toEqual(["http://192.168.2.115:3000"]);
  });

  it("deduplicates repeated addresses", () => {
    expect(
      createLanUrls({
        port: 3000,
        interfaces: {
          en0: [
            { address: "192.168.2.115", family: "IPv4", internal: false },
            { address: "192.168.2.115", family: "IPv4", internal: false },
          ],
        },
      }),
    ).toEqual(["http://192.168.2.115:3000"]);
  });

  it("prefers household private LAN addresses over virtual network addresses", () => {
    expect(
      createLanUrls({
        port: 3000,
        interfaces: {
          utun4: [{ address: "100.98.30.98", family: "IPv4", internal: false }],
          en0: [{ address: "192.168.2.115", family: "IPv4", internal: false }],
        },
      }),
    ).toEqual(["http://192.168.2.115:3000"]);
  });
});
