import { describe, expect, it } from "vitest";
import { addressUrl, chosenAddress, serverAddresses, spoken } from "./address";
import { copiesToRemove, copyDue, copyName, firstToGo, lastNight, readCopyName, type CopyFile } from "./copies";
import { copyIsOld, roomState, sizeWords, tutorWords, whenWords } from "./words";

const card = (name: string, address: string) => ({ name, address });

describe("which address goes on the wall", () => {
  it("is the school's own Wi-Fi or cable, not a card another program made", () => {
    const found = serverAddresses([card("vEthernet (WSL (Hyper-V firewall))", "172.28.160.1"), card("VirtualBox Host-Only Network", "192.168.56.1"), card("Ethernet", "192.168.0.10"), card("Wi-Fi", "192.168.1.20"), card("Tailscale", "100.101.2.3")]);
    expect(found.map((a) => a.address).slice(0, 2)).toEqual(["192.168.1.20", "192.168.0.10"]);
    expect(found.filter((a) => a.doubtful).map((a) => a.name)).toHaveLength(3);
  });

  it("leaves out the numbers Windows gives itself when no router answers", () => {
    expect(serverAddresses([card("Wi-Fi", "169.254.10.2"), card("Loopback", "127.0.0.1")])).toEqual([]);
    expect(chosenAddress([], "192.168.1.2")).toBeNull();
  });

  it("offers a card with a public address or an odd name rather than nothing", () => {
    expect(serverAddresses([card("Ethernet 3", "41.58.10.9")])[0]).toMatchObject({ address: "41.58.10.9", doubtful: true });
    expect(serverAddresses([card("Local Area Connection* 10", "192.168.137.1")])[0]).toMatchObject({ doubtful: false });
  });

  it("keeps the one somebody chose for as long as the computer has it", () => {
    const found = serverAddresses([card("Wi-Fi", "192.168.1.20"), card("Ethernet", "10.0.0.4")]);
    expect(chosenAddress(found, "10.0.0.4")?.name).toBe("Ethernet");
    expect(chosenAddress(found, "10.0.0.99")?.name).toBe("Wi-Fi");
  });

  it("is short to type", () => {
    expect(spoken(addressUrl("192.168.1.20", 80))).toBe("192.168.1.20");
    expect(spoken(addressUrl("192.168.1.20", 3000))).toBe("192.168.1.20:3000");
  });
});

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 11, 25, 9, 0, 0).getTime();
const made = (daysAgo: number, hour = 2, minute = 0): CopyFile => {
  const at = new Date(NOW - daysAgo * DAY);
  at.setHours(hour, minute, 0, 0);
  return { name: copyName(at, "night"), at: at.getTime(), reason: "night", bytes: 1 };
};

describe("safety copies", () => {
  it("have names that read back, and nothing else does", () => {
    const at = new Date(2026, 11, 5, 14, 3, 9);
    expect(copyName(at, "asked")).toBe("Mindspark 2026-12-05 14-03-09 asked-for.mscopy");
    expect(readCopyName(copyName(at, "update"))).toEqual({ at: at.getTime(), reason: "update" });
    for (const other of ["notes.mscopy", "Mindspark 2026-12-05 14-03-09 nightly.mscopy.part", "Mindspark 2026-12-05 14-03-09 mine.mscopy", "exam.docx"]) expect(readCopyName(other)).toBeNull();
  });

  it("are kept for 14 days", () => {
    const files = Array.from({ length: 30 }, (_, i) => made(i));
    const gone = copiesToRemove(files, NOW);
    expect(files.length - gone.length).toBe(14);
    expect(Math.min(...gone.map((f) => NOW - f.at))).toBeGreaterThan(14 * DAY);
  });

  it("never all go, even after a long holiday", () => {
    const files = [40, 41, 42, 43, 44].map((d) => made(d));
    expect(copiesToRemove(files, NOW).map((f) => f.at)).toEqual([files[3]!.at, files[4]!.at]);
  });

  it("do not fill the disk when the button is pressed all afternoon", () => {
    const today = Array.from({ length: 20 }, (_, i) => made(0, 8, i));
    const kept = [...today, made(1), made(2)].filter((f) => !copiesToRemove([...today, made(1), made(2)], NOW).some((g) => g.at === f.at));
    expect(kept).toHaveLength(5);
  });

  it("go early, oldest first, when room is short, but the newest never does", () => {
    expect(firstToGo([made(0), made(3), made(1)])?.at).toBe(made(3).at);
    expect(firstToGo([made(0)])).toBeNull();
  });

  it("are due once a night, at 2 or when the computer is next on", () => {
    expect(new Date(lastNight(NOW)).getHours()).toBe(2);
    expect(copyDue(null, NOW)).toBe(true);
    expect(copyDue(made(1, 23).at, NOW)).toBe(true);
    expect(copyDue(made(0, 2, 1).at, NOW)).toBe(false);
    // At one in the morning, the night before is the last one that has gone by.
    expect(copyDue(made(1, 3).at, new Date(2026, 11, 25, 1, 0).getTime())).toBe(false);
  });
});

describe("the words on the page", () => {
  it("say sizes and times as people do", () => {
    expect([sizeWords(400), sizeWords(12.4 * 1024 ** 2), sizeWords(1.96 * 1024 ** 3), sizeWords(15.2 * 1024 ** 3)]).toEqual(["less than 1 MB", "12 MB", "2 GB", "15 GB"]);
    expect(whenWords(made(0).at, NOW)).toBe("today at 02:00");
    expect(whenWords(made(1, 14, 10).at, NOW)).toBe("yesterday at 14:10");
    expect(whenWords(made(4).at, NOW)).toMatch(/^on Monday,? 21 December$/);
  });

  it("warn before the disk is full, and about an old copy", () => {
    expect([roomState(0.5 * 1024 ** 3), roomState(3 * 1024 ** 3), roomState(50 * 1024 ** 3)]).toEqual(["full", "low", "plenty"]);
    expect([copyIsOld(null, NOW), copyIsOld(made(5).at, NOW), copyIsOld(made(1).at, NOW)]).toEqual([true, true, false]);
  });

  it("say what the tutor can do now", () => {
    expect(tutorWords({ internet: true, onlineKey: true, onlineUp: true, local: true }).state).toBe("online");
    expect(tutorWords({ internet: false, onlineKey: true, onlineUp: false, local: true })).toMatchObject({ state: "local", detail: expect.stringContaining("comes back when the internet does") as string });
    expect(tutorWords({ internet: true, onlineKey: false, onlineUp: false, local: false })).toMatchObject({ state: "lessons" });
  });
});
