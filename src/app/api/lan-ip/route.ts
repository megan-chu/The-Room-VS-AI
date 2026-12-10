import { networkInterfaces } from "node:os";

export const dynamic = "force-dynamic";

/** Returns this machine's LAN IPv4 address so the stage QR works when opened via localhost. */
export function GET() {
  const candidates: string[] = [];
  for (const [name, addrs] of Object.entries(networkInterfaces())) {
    if (!addrs || /vethernet|virtualbox|vmware|docker|wsl|loopback/i.test(name)) continue;
    for (const a of addrs) {
      if (a.family === "IPv4" && !a.internal) candidates.push(a.address);
    }
  }
  const preferred =
    candidates.find((ip) => ip.startsWith("192.168.")) ??
    candidates.find((ip) => ip.startsWith("10.")) ??
    candidates.find((ip) => /^172\.(1[6-9]|2\d|3[01])\./.test(ip)) ??
    candidates[0] ??
    null;
  return Response.json({ ip: preferred, all: candidates });
}
