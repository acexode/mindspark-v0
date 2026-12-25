import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { OfflinePack } from "@/lib/domain/offline/types";
import { localDate } from "@/lib/domain/student/activity";
import type { StudentProfile } from "@/lib/domain/student/types";
import { onboardGuest } from "./helpers/guest";
import { onDevice, withDevice } from "./helpers/offline-device";
import { WeakConnection } from "./helpers/weak-connection";

/**
 * Studying with no connection, on the real build in a real browser: the worker, what is kept, and answers that count
 * once. Only on a build (E2E_BUILT=1, after `npm run build`), because the worker is not used in development.
 */
test.skip(!process.env.E2E_BUILT && !process.env.E2E_BASE_URL, "needs the real build");

const SERVER = new URL(process.env.E2E_BASE_URL ?? `http://127.0.0.1:${process.env.E2E_PORT ?? "3100"}`);
/** Every page is opened by the road, never by the server's own address: a browser keeps things for one address at a time. */
const ROAD_PORT = Number(SERVER.port) + 90;
test.use({ baseURL: `http://127.0.0.1:${ROAD_PORT}` });

let road: WeakConnection;
test.beforeEach(async () => {
  road = new WeakConnection(SERVER, ROAD_PORT);
  await road.open();
});
test.afterEach(() => road.cut());

const SUBJECT = "mathematics";
const profileOf = (id: string) => (JSON.parse(readFileSync(path.join(process.env.E2E_DATA_DIR ?? "", "profiles.json"), "utf-8")) as Record<string, StudentProfile>)[id]!;
const totals = (id: string) => Object.values(profileOf(id).activity).reduce((sum, day) => sum + day.answered, 0);
const shells = (page: Page) => page.evaluate(async () => (await caches.keys()).filter((name) => name.startsWith("ms-shell-")));

async function newGuest(page: Page, name: string): Promise<string> {
  return onboardGuest(page, "Mathematics", name);
}

/** Saves the first topics of the subject and hands back the first two. */
async function save(page: Page, count = 2): Promise<OfflinePack[]> {
  await withDevice(page);
  const { packs, state } = await onDevice(
    page,
    async ({ device, given }) => {
      const listing = await (await fetch(`/api/v1/offline/packs?subject=${given.subject}`)).json();
      const ids = listing.packs.slice(0, given.count).map((pack: { id: string }) => pack.id);
      await device.saveTopics(given.subject, ids);
      return { packs: await Promise.all(ids.map((id: string) => device.readTopic(id))), state: device.getState() };
    },
    { subject: SUBJECT, count },
  );
  expect(state).toMatchObject({ supported: true, busy: [], problem: null });
  expect(state.saved).toHaveLength(count);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  return packs as OfflinePack[];
}

/** Opens an address that nobody answers at, and checks everything the page needed was on the device. */
async function openOffline(page: Page, address: string): Promise<void> {
  const missing: string[] = [];
  const listen = (request: { url(): string }) => request.url().includes("/_next/") && missing.push(request.url());
  page.on("requestfailed", listen);
  const reply = await page.goto(road.origin + address);
  expect(reply?.fromServiceWorker()).toBe(true);
  expect(new URL(page.url()).pathname).toBe(address);
  await page.evaluate(() => document.fonts.ready);
  page.off("requestfailed", listen);
  expect(missing).toEqual([]);
  await withDevice(page);
}

/** A whole-topic practice, answered on the device from the topic's own key. */
const practise = (page: Page, pack: OfflinePack, right: number, wrong: number, session: string) =>
  onDevice(
    page,
    async ({ device, given }) => {
      const pack = (await device.readTopic(given.id))!;
      const questions = pack.questions.filter((question) => question.options).slice(0, given.right + given.wrong);
      for (const [i, question] of questions.entries()) {
        const opt = i < given.right ? question.correctOptionId! : question.options!.find((option) => option.id !== question.correctOptionId)!.id;
        await device.record({ k: "answer", q: question.id, opt, src: "practice", session: given.session, ms: 1234.5 });
      }
      await device.record({ k: "finished", topic: pack.id, session: given.session });
    },
    { id: pack.id, right, wrong, session },
  );

test("a saved topic opens and is practised with no connection, and its answers count once", async ({ page, context }) => {
  const id = await newGuest(page, "Ada");
  const before = totals(id);
  const [first, second] = await save(page);
  const lesson = first!.lessons.find((entry) => entry.lesson)!;
  const address = `/learn/${first!.subject.slug}/${first!.topic.slug}/${lesson.slug}`;

  // Nothing made for this student is kept, and nothing from the API.
  const kept = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (name) => (await (await caches.open(name)).keys()).map((request) => new URL(request.url).pathname)))).flat());
  expect(kept.filter((where) => !where.startsWith("/_next/static/") && !where.startsWith("/figures/"))).toEqual(["/offline"]);
  expect(await page.evaluate(async () => (await (await caches.match("/offline"))!.text()).includes("Ada"))).toBe(false);

  await road.cut();
  // Yesterday evening, on a bus.
  const yesterday = new Date(Date.now() - 86_400_000);
  await page.clock.setFixedTime(yesterday);
  await openOffline(page, address);
  const opened = await onDevice(
    page,
    async ({ device, given }) => {
      const pack = (await device.findTopic(given.subject, given.topic))!;
      await device.record({ k: "lesson", sub: given.lesson });
      return { id: pack.id, picture: pack.assets[0] ? (await caches.match(pack.assets[0]))?.ok : true };
    },
    { subject: first!.subject.slug, topic: first!.topic.slug, lesson: lesson.subtopicId },
  );
  expect(opened).toEqual({ id: first!.id, picture: true });

  const nextIsOpen = () => onDevice(page, async ({ device, given }) => device.isOpen((await device.readTopic(given))!), second!.id);
  expect(await nextIsOpen()).toBe(false);
  await practise(page, first!, 6, 3, "p1");
  expect(await nextIsOpen()).toBe(true);
  expect(await onDevice(page, async ({ device, given }) => (await device.practised(given)).length, first!.id)).toBe(9);
  expect(await onDevice(page, async ({ device }) => ({ sent: await device.sendNow(), waiting: device.getState().waiting, online: device.getState().online }), null)).toEqual({ sent: null, waiting: 11, online: false });

  // It is all still there after the page has been closed and opened again, and the next topic with it.
  await openOffline(page, `/practice/${second!.subject.slug}/${second!.topic.slug}`);
  expect(await nextIsOpen()).toBe(true);

  // The connection is back. The app sends by itself, while two more tabs try to do the same.
  await page.clock.setFixedTime(new Date());
  await road.open();
  const tabs = [await context.newPage(), await context.newPage()];
  await Promise.all([page.goto(`${road.origin}/home`), ...tabs.map((tab) => tab.goto(`${road.origin}/library`))]);
  await expect.poll(() => totals(id) - before).toBe(9);
  await withDevice(page);
  await expect.poll(() => onDevice(page, async ({ device }) => (await device.session(), device.getState().waiting), null)).toBe(0);

  const profile = profileOf(id);
  expect(profile.activity[localDate(yesterday)]).toMatchObject({ answered: 9, correct: 6, lessons: 1 });
  expect(profile.topicPracticeBest[first!.id]).toBe(67);
  expect(Object.values(profile.offline!.devices)).toEqual([expect.objectContaining({ seq: 11 })]);
  const log = readFileSync(path.join(process.env.E2E_DATA_DIR ?? "", "evidence", `${id}.jsonl`), "utf-8");
  expect(log.split("\n").filter((line) => line.includes('"k":"answer"') && line.includes('"src":"practice"'))).toHaveLength(9);

  await page.reload();
  await page.waitForTimeout(2_000);
  expect(totals(id) - before).toBe(9);
  for (const tab of tabs) await tab.close();
});

test("a second student on the same phone sees nothing of the first, whose answers wait for them", async ({ page, context }) => {
  const first = await newGuest(page, "Ada");
  const [topic] = await save(page);
  await road.cut();
  await openOffline(page, `/practice/${topic!.subject.slug}/${topic!.topic.slug}`);
  await practise(page, topic!, 8, 0, "p1");
  const cookies = await context.cookies();
  const before = totals(first);

  await context.clearCookies();
  await road.open();
  const second = await newGuest(page, "Bola");
  await withDevice(page);
  const seen = await onDevice(page, async ({ device, given }) => (await device.session(), { saved: device.getState().saved.length, waiting: device.getState().waiting, topic: await device.readTopic(given), sent: await device.sendNow() }), topic!.id);
  expect(seen).toEqual({ saved: 0, waiting: 0, topic: null, sent: null });
  expect(profileOf(second).offline).toBeUndefined();

  // The first student is back on their phone.
  await context.clearCookies();
  await context.addCookies(cookies);
  await page.goto(`${road.origin}/home`);
  await expect.poll(() => totals(first) - before).toBe(8);
  expect(profileOf(second).offline).toBeUndefined();
});

test("logging out sends what is waiting and leaves nothing of the student's behind", async ({ page }) => {
  await page.goto(`${road.origin}/signup`);
  await page.waitForLoadState("networkidle");
  await page.getByText("Secondary school student").click();
  await page.getByLabel("Your name").fill("Tolu");
  await page.getByLabel("Choose a username").fill(`off_${Date.now()}`);
  await page.getByLabel("Password", { exact: true }).fill("Local-e2e-only-1");
  await page.locator('input[name="terms"]').check();
  await page.locator('input[name="guardian"]').check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/onboarding**");
  const next = page.locator(".wizard__foot .btn--primary");
  await next.click();
  await next.click();
  await page.getByRole("button", { name: "Select all" }).click();
  for (let i = 0; i < 4; i += 1) await next.click();
  await page.waitForURL("**/home");
  const id = (await page.context().cookies()).find((cookie) => cookie.name === "mindspark-session")!.value;

  const [topic] = await save(page);
  await page.goto(`${road.origin}/profile`);
  await withDevice(page);
  await practise(page, topic!, 2, 0, "p1");
  await page.getByRole("button", { name: "Log out" }).click();
  await page.waitForURL("**/login**");
  expect(totals(id)).toBe(2);
  await road.cut();
  await openOffline(page, `/learn/${topic!.subject.slug}/${topic!.topic.slug}/${topic!.lessons[0]!.slug}`);
  expect(await onDevice(page, async ({ device }) => [await device.session(), device.getState().saved.length], null)).toEqual([null, 0]);
});

test("a topic is saved whole or not at all, and deleting everything leaves nothing on the device", async ({ page }) => {
  const id = await newGuest(page, "Ada");
  await withDevice(page);
  // The first topic with pictures. One will not come.
  const pictured = await onDevice(
    page,
    async ({ given }) => {
      const { packs } = await (await fetch(`/api/v1/offline/packs?subject=${given}`)).json();
      for (const { id } of packs) if ((await (await fetch(`/api/v1/offline/packs/${id}`)).json()).assets.length > 1) return id as string;
      return "";
    },
    SUBJECT,
  );
  const tryToSave = () =>
    onDevice(
      page,
      async ({ device, given }) => {
        await device.saveTopics(given.subject, [given.id]);
        const { saved, busy, problem } = device.getState();
        const pictures = (await caches.has("ms-pictures")) ? (await (await caches.open("ms-pictures")).keys()).length : 0;
        return { saved: saved.length, busy: busy.length, problem, pictures, readable: (await device.readTopic(given.id)) !== null };
      },
      { subject: SUBJECT, id: pictured },
    );
  let pictures = 0;
  road.change = (where) => (where.startsWith("/figures/") && ++pictures > 1 ? { status: 503, body: Buffer.from("") } : null);
  expect(await tryToSave()).toEqual({ saved: 0, busy: 0, problem: "network", pictures: 0, readable: false });
  road.change = () => null;
  const whole = await tryToSave();
  expect(whole).toMatchObject({ saved: 1, busy: 0, problem: null, readable: true });
  expect(whole.pictures).toBeGreaterThan(1);

  await page.goto("/profile/delete");
  await page.getByRole("button", { name: /Skip/ }).click();
  await page.locator('input[name="understand"]').check();
  await page.getByRole("button", { name: "Delete my progress" }).click();
  await page.waitForURL("**/account-deleted**");
  expect(profileOf(id)).toBeUndefined();
  await withDevice(page);
  await expect.poll(() => onDevice(page, async ({ device }) => [await device.session(), device.getState().saved.length], null)).toEqual([null, 0]);
  await expect.poll(() => page.evaluate(async () => (await (await caches.open("ms-pictures")).keys()).length)).toBe(0);
});

test("a very slow connection shows the saved topic instead, and only that", async ({ page }) => {
  await newGuest(page, "Ada");
  const [topic] = await save(page);
  road.delay = 20_000;
  const address = `/practice/${topic!.subject.slug}/${topic!.topic.slug}`;
  const started = Date.now();
  const reply = await page.goto(road.origin + address, { waitUntil: "commit" });
  expect(Date.now() - started).toBeLessThan(12_000);
  expect(Date.now() - started).toBeGreaterThan(5_000);
  expect(await reply!.text()).toBe(await page.evaluate(async () => (await caches.match("/offline"))!.text()));
});

test("a new build takes over whole, a broken one not at all, and a switched-off one clears up", async ({ page }) => {
  await newGuest(page, "Ada");
  const [topic] = await save(page);
  const [now] = await shells(page);
  const worker = (build: string) => (where: string) => (where === "/sw.js" ? { status: 200, body: Buffer.from(`self.MINDSPARK_BUILD="${build}";importScripts("/offline-worker.js?build=${build}");`) } : null);
  const lookAgain = () => page.evaluate(async () => void (await (await navigator.serviceWorker.getRegistration())!.update().catch(() => {})));

  // One file of the new build will not come: the one in place carries on.
  road.change = (where, body) => (where === "/offline" ? { status: 200, body: Buffer.concat([body, Buffer.from("<!-- static/chunks/gone-1.js -->")]) } : worker("broken")(where));
  await page.goto(`${road.origin}/library`);
  await lookAgain();
  await page.waitForTimeout(3_000);
  expect(road.asked).toContain("GET /_next/static/chunks/gone-1.js");
  expect(await shells(page)).toEqual([now]);

  road.change = worker("next");
  await page.goto(`${road.origin}/home`);
  await lookAgain();
  await expect.poll(() => shells(page)).toEqual(["ms-shell-next"]);
  await road.cut();
  await openOffline(page, `/practice/${topic!.subject.slug}/${topic!.topic.slug}`);
  expect(await onDevice(page, async ({ device }) => (await device.session(), device.getState().saved.length), null)).toBe(2);

  await road.open();
  road.change = (where) => (where === "/sw.js" ? { status: 200, body: Buffer.from(`self.addEventListener("install",()=>self.skipWaiting());self.addEventListener("activate",(e)=>e.waitUntil(caches.keys().then((n)=>Promise.all(n.map((k)=>caches.delete(k)))).then(()=>self.registration.unregister())));`) } : null);
  await page.goto(`${road.origin}/home`);
  await lookAgain();
  await expect.poll(() => shells(page)).toEqual([]);
});
