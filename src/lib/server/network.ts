import { networkInterfaces, type NetworkInterfaceInfo } from "node:os";

type NetworkInterfaceMap = Record<string, NetworkInterfaceInfo[] | undefined>;

export function createLanUrls({
  port,
  interfaces,
}: {
  port: number;
  interfaces: NetworkInterfaceMap;
}): string[] {
  const addresses = new Set<string>();

  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal && isHouseholdLan(entry.address)) {
        addresses.add(`http://${entry.address}:${port}`);
      }
    }
  }

  return Array.from(addresses).sort();
}

function isHouseholdLan(address: string) {
  const parts = address.split(".").map(Number);
  const [a, b] = parts;

  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) {
    return false;
  }

  return (
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

export function getServerInfo(port: number) {
  return {
    lanUrls: createLanUrls({
      port,
      interfaces: networkInterfaces(),
    }),
  };
}
