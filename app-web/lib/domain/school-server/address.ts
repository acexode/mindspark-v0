/**
 * Which of a computer's addresses the phones and laptops of a school can reach it on. A Windows computer often has several:
 * its Wi-Fi, a cable, and ones made up by other programs (virtual machines, VPNs) that nobody else can see.
 */
export interface NetworkCard {
  /** What Windows calls it: "Wi-Fi", "Ethernet", "vEthernet (WSL)". */
  name: string;
  address: string;
}

export interface ServerAddress extends NetworkCard {
  /** A card another program made up, or one given out by nobody: offered last, and only if there is nothing better. */
  doubtful: boolean;
}

const MADE_UP = /vethernet|virtual|vmware|vbox|hyper-v|docker|wsl|tailscale|zerotier|vpn|tunnel|tap-|wintun|wireguard|hamachi|loopback|bluetooth/i;
/** Windows' own mobile hotspot, and the name it gives the card behind it. A small school may well serve from that. */
const HOTSPOT = /^local area connection\* ?\d+$/i;

const parts = (address: string) => address.split(".").map(Number);

export function isNetworkAddress(address: string): boolean {
  const [a, b] = parts(address);
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(address) && a !== 127 && !(a === 169 && b === 254) && a !== 0;
}

function isPrivate(address: string): boolean {
  const [a, b] = parts(address) as [number, number];
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

/** Lower is likelier. */
function rank({ name, address }: NetworkCard): number {
  if (MADE_UP.test(name)) return 100;
  if (!isPrivate(address)) return 50;
  const kind = /wi-?fi|wireless|wlan/i.test(name) ? 0 : /ethernet|^eth|^en/i.test(name) ? 1 : HOTSPOT.test(name) ? 2 : 3;
  // Home and school routers nearly always give out 192.168; 172.16 to 172.31 is where virtual machines live.
  const range = address.startsWith("192.168.") ? 0 : address.startsWith("10.") ? 4 : 8;
  return range + kind;
}

/** Every address worth trying, likeliest first. */
export function serverAddresses(cards: readonly NetworkCard[]): ServerAddress[] {
  return cards
    .filter((c) => isNetworkAddress(c.address))
    .map((c) => ({ ...c, doubtful: rank(c) >= 50 }))
    .sort((a, b) => rank(a) - rank(b) || a.address.localeCompare(b.address, "en", { numeric: true }));
}

/** The address as it is typed: port 80 is left out, because browsers use it when nothing is said. */
export const addressUrl = (host: string, port: number): string => `http://${host}${port === 80 ? "" : `:${port}`}`;

/** For large type on a wall: nobody needs to type "http://". */
export const spoken = (url: string): string => url.replace(/^http:\/\//, "");

/** Keeps the address somebody picked for as long as the computer has it. */
export function chosenAddress(found: readonly ServerAddress[], picked: string | null): ServerAddress | null {
  return found.find((a) => a.address === picked) ?? found[0] ?? null;
}
