import { test, expect, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { openFromGroup } from "./helpers/nav";

/**
 * These tests drive the real seeded content through real navigation. They never
 * jump straight to a hardcoded subject URL, so they fail if the app regresses
 * to being single-subject.
 */

const continueButton = (page: Page) => page.locator(".wizard__foot .btn--primary");

/** Walks the guest path through the six-step wizard: level, studies, courses, goal, online tutor, all set. */
async function onboard(page: Page, name: string, subjectCount = 1, level: "secondary" | "undergraduate" = "secondary") {
  await page.goto("/onboarding?guest=1");
  await page.locator("#wz-name").fill(name);
  if (level === "undergraduate") await page.getByRole("radio", { name: /University/ }).click();
  await continueButton(page).click(); // level -> studies
  await continueButton(page).click(); // studies -> courses

  const courses = page.locator(".course-option");
  await expect(courses.first()).toBeVisible();
  const available = await courses.count();
  expect(available).toBeGreaterThan(0);

  for (let i = 0; i < Math.min(subjectCount, available); i++) {
    await courses.nth(i).click();
  }

  await continueButton(page).click(); // courses -> goal
  await continueButton(page).click(); // goal -> saves the profile
  await expect(page.getByRole("heading", { name: "Online tutor" })).toBeVisible({ timeout: 45_000 });
  await continueButton(page).click(); // skip the optional tutor key
  await continueButton(page).click(); // all set -> start learning
  await page.waitForURL("**/home", { timeout: 45_000 });
  await expect(page.getByRole("heading", { name: new RegExp(name) })).toBeVisible();
}

/** Practice only covers what has been studied, so the real path is: open a lesson, then practise from it. */
async function practiseFirstLesson(page: Page) {
  await page.getByLabel("Main").getByRole("link", { name: "Library" }).click();
  await page.locator(".library-card, .library-others a").first().click();
  await page.locator(".outline-row h2 a").first().click();
  await page.getByRole("link", { name: "Learn" }).first().click();
  await expect(page.locator(".lesson-body")).toBeVisible();
  await page.getByRole("link", { name: /^Practise / }).last().click();
  await expect(page.locator(".question-card")).toBeVisible();
}

/** The date decides which questions also ask how sure you are; those have three buttons in place of "Check answer". */
const CHECK = /^(Check answer|Fairly sure)/i;

/**
 * A click that lands before hydration selects nothing, so retry until "Check answer" is enabled. On a cold dev server the
 * page first finishes compiling (a hot update mid-answer would cancel the grading request).
 */
async function chooseFirstOption(page: Page) {
  await page.waitForLoadState("networkidle");
  await expect(async () => {
    await page.locator(".question-card .option").first().click();
    await expect(page.getByRole("button", { name: CHECK })).toBeEnabled({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

test.describe("Onboarding", () => {
  test("requires at least one subject before continuing", async ({ page }) => {
    await page.goto("/onboarding?guest=1");
    await page.locator("#wz-name").fill("No Subjects");
    await continueButton(page).click();
    await continueButton(page).click();
    await expect(page.getByRole("heading", { name: "Your courses" })).toBeVisible();
    await continueButton(page).click();
    await expect(page.locator(".wizard__error")).toContainText(/at least one subject/i);
    await expect(page).toHaveURL(/onboarding/);
  });

  test("lets a student pick subjects and reach a personalised home", async ({ page }) => {
    await onboard(page, "Ada Student", 2);
    await expect(page.getByRole("heading", { name: /Ada Student/ })).toBeVisible();
    await expect(page.getByText(/Up next/i)).toBeVisible();
  });
});

test.describe("Library navigation", () => {
  test("browses subject to topic to subtopic entirely through the UI", async ({ page }) => {
    await onboard(page, "Browser Student", 3);

    await page.getByLabel("Main").getByRole("link", { name: "Library" }).click();
    await page.waitForURL("**/library");

    const subjectCards = page.locator(".library-card, .library-others a");
    await expect(subjectCards.first()).toBeVisible();

    await subjectCards.first().click();
    await expect(page.locator(".outline-row").first()).toBeVisible();

    await page.locator(".outline-row h2 a").first().click();
    await expect(page.locator(".lesson-row").first()).toBeVisible();
    await expect(page.locator(".lesson-row").first().getByText(/learning objectives/i)).toBeVisible();
  });

  test("shows no empty subject: every listed subject opens to real topics", async ({ page }) => {
    await onboard(page, "Coverage Student", 8);
    await page.getByLabel("Main").getByRole("link", { name: "Library" }).click();
    await page.waitForURL("**/library");

    const count = await page.locator(".library-card, .library-others a").count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      await page.getByLabel("Main").getByRole("link", { name: "Library" }).click();
      await page.waitForURL("**/library");
      await page.locator(".library-card, .library-others a").nth(i).click();
      await expect(page.locator(".outline-row").first()).toBeVisible();
    }
  });
});

test.describe("Learn then practise", () => {
  test("completes a lesson and starts scoped practice from it", async ({ page }) => {
    await onboard(page, "Lesson Student", 3);

    await page.getByLabel("Main").getByRole("link", { name: "Library" }).click();
    await page.locator(".library-card, .library-others a").first().click();
    await page.locator(".outline-row h2 a").first().click();

    const learn = page.getByRole("link", { name: "Learn" }).first();
    await expect(learn).toBeVisible();
    await learn.click();

    await expect(page.locator(".lesson-header h1")).toBeVisible();
    await expect(page.locator(".lesson-body")).toBeVisible();

    const practise = page.getByRole("link", { name: /^Practise / }).last();
    await practise.click();
    await expect(page.locator(".question-card")).toBeVisible();
  });

  test("grades an answer on the server and returns an explanation", async ({ page }) => {
    await onboard(page, "Answer Student", 3);
    await practiseFirstLesson(page);
    await chooseFirstOption(page);
    await page.getByRole("button", { name: CHECK }).click();

    const feedback = page.locator(".feedback");
    // The first answer compiles the grading action on a cold dev server.
    await expect(feedback).toBeVisible({ timeout: 30_000 });
    await expect(feedback.locator(".feedback-explanation")).not.toBeEmpty();
    await expect(feedback.locator(".feedback-mastery")).toContainText(/Mastery/);
  });
});

test.describe("Practice is always scoped", () => {
  test("shows a picker instead of dropping the student into a subject", async ({ page }) => {
    await onboard(page, "Picker Student", 3);
    await openFromGroup(page, "Practise", "Practice");

    await expect(page.getByRole("heading", { name: /What would you like to practise/i })).toBeVisible();
    await expect(page.locator(".question-card")).toHaveCount(0);
    await expect(page.locator(".practice-subject").first()).toBeVisible();
  });

  test("sends a fresh topic to its first lesson, then opens practice once it is studied", async ({ page }) => {
    await onboard(page, "Fresh Student", 1);
    await openFromGroup(page, "Practise", "Practice");
    const card = page.locator(".practice-subject").first();
    await expect(card.getByRole("link", { name: "Start the first lesson" })).toBeVisible();
    await expect(card.locator(".practice-locked")).toBeVisible();

    await card.getByRole("link", { name: "Start the first lesson" }).click();
    await page.getByRole("link", { name: "Learn" }).first().click();
    await expect(page.locator(".lesson-body")).toBeVisible();

    await openFromGroup(page, "Practise", "Practice");
    await expect(page.locator(".practice-subject").first().getByRole("link", { name: "Practise this topic" })).toBeVisible();
  });
});

test.describe("Quiz", () => {
  test("runs a timed quiz and returns a review with explanations", async ({ page }) => {
    test.setTimeout(120_000);
    await onboard(page, "Quiz Student", 3);
    await openFromGroup(page, "Practise", "Quiz");

    await expect(page.getByRole("heading", { name: /exam conditions/i })).toBeVisible();
    // Choose nothing special: the first course, paper and pace are preselected, so Start goes straight to the clock.
    await page.getByRole("link", { name: /^Start/ }).click();

    await expect(page.locator(".quiz-timer")).toBeVisible();
    await expect(page.locator(".quiz-question")).toBeVisible();

    async function answerCurrent() {
      const option = page.locator(".option").first();
      if (await option.isVisible()) {
        await option.click();
        return;
      }
      // By role: the confidence buttons also say "your answer".
      await page.getByRole("textbox", { name: "Your answer" }).fill("3");
    }

    while (await page.getByRole("button", { name: /^Next$/ }).isVisible()) {
      await answerCurrent();
      await page.getByRole("button", { name: /^Next$/ }).click();
    }
    await answerCurrent();
    await page.getByRole("button", { name: /Submit quiz/i }).click();
    await expect(page.locator(".quiz-review")).toBeVisible();
    await expect(page.locator(".review-explanation").first()).not.toBeEmpty();
  });
});

test.describe("Progress", () => {
  test("reflects mastery earned from practice", async ({ page }) => {
    await onboard(page, "Progress Student", 3);
    await practiseFirstLesson(page);
    await chooseFirstOption(page);
    await page.getByRole("button", { name: CHECK }).click();
    await expect(page.locator(".feedback")).toBeVisible();

    await openFromGroup(page, "My progress", "Progress");
    await expect(page.getByRole("heading", { name: /You have practised/i })).toBeVisible();
    await expect(page.locator(".progress-subject:not(.is-untouched)").first()).toBeVisible();
    await expect(page.locator(".progress-highlights")).toBeVisible();
    await expect(page.getByRole("heading", { name: /Questions answered this week/i })).toBeVisible();
    await expect(page.locator(".rings")).toBeVisible();
  });
});

test.describe("Tutor", () => {
  test("answers in the context of a chosen subtopic", async ({ page }) => {
    const asked: { subtopicId?: string; mode?: string }[] = [];
    await page.route("**/api/v1/tutor/stream", async (route) => {
      asked.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, contentType: "text/plain", headers: { "x-tutor-source": "ollama" }, body: "Here is how it works." });
    });
    await onboard(page, "Tutor Student", 3);
    await page.getByLabel("Main").getByRole("link", { name: "Tutor" }).click();

    // The context panel names the unit, and starters are built from its objectives.
    const unitName = await page.locator(".tutor-pick-btn__unit").innerText();
    expect(unitName.length).toBeGreaterThan(0);
    await expect(page.locator(".tutor-starters button").first()).toBeVisible();

    // Switching unit through the picker popover re-scopes the conversation and the URL.
    await page.locator(".tutor-pick-btn").click();
    const other = page.locator(".tutor-picker-topic button:not([aria-current])").first();
    const otherName = await other.innerText();
    await other.click();
    await expect(page.locator(".tutor-pick-btn__unit")).toHaveText(otherName);
    await expect(page).toHaveURL(/\/tutor\?subtopic=/);

    await page.locator(".ask-tutor-compose textarea").fill("I don't understand this topic");
    await page.getByRole("button", { name: "Ask", exact: true }).click();

    await expect(page.locator(".tutor-message.is-tutor")).toContainText("Here is how it works.");
    expect(asked[0]?.subtopicId).toBeTruthy();
    expect(asked[0]?.mode).toBe("explain");
  });
});

test.describe("Ask the tutor", () => {
  async function openFirstLesson(page: Page, name: string) {
    await onboard(page, name, 3);
    await page.getByLabel("Main").getByRole("link", { name: "Library" }).click();
    await page.locator(".library-card, .library-others a").first().click();
    await page.locator(".outline-row h2 a").first().click();
    // The lesson records a visit once React has hydrated; interacting earlier lets hydration reset the drawer.
    const hydrated = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/learn/"));
    await page.getByRole("link", { name: "Learn" }).first().click();
    await expect(page.locator(".stuck-card")).toBeVisible();
    await hydrated;
  }

  async function openDrawer(page: Page, trigger: Locator) {
    await trigger.click();
    await expect(page.locator("dialog[open]")).toBeVisible();
  }

  /** The model is mocked: these tests cover the wiring, not Ollama's answer quality. */
  async function mockTutor(page: Page, source: "ollama" | "fallback", body: string) {
    await page.route("**/api/v1/tutor/stream", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/plain; charset=utf-8",
        headers: { "x-tutor-source": source },
        body,
      }),
    );
  }

  test("opens a drawer from the lesson and shows the tutor's reply", async ({ page }) => {
    await mockTutor(page, "ollama", "Think of a fraction as a part of a whole.");
    await openFirstLesson(page, "Drawer Student");

    await openDrawer(page, page.locator(".tutor-fab"));
    await page.locator("dialog[open] .tutor-chip").first().click();

    const drawer = page.locator("dialog[open]");
    await expect(drawer.locator(".tutor-message.is-tutor")).toContainText("part of a whole");
    await expect(drawer.locator(".tutor-source")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  });

  test("says so when the tutor is offline and falls back to built-in guidance", async ({ page }) => {
    await mockTutor(page, "fallback", "Let's start with this topic. What do you already know?");
    await openFirstLesson(page, "Offline Student");

    await openDrawer(page, page.locator(".tutor-fab"));
    await page.locator("dialog[open] textarea").fill("Help me");
    await page.locator("dialog[open]").getByRole("button", { name: "Ask", exact: true }).click();

    await expect(page.locator("dialog[open] .tutor-source")).toHaveText(/Offline guidance/i);
    await expect(page.locator("dialog[open] .ask-tutor-note")).toBeVisible();
  });

  test("treats what the student types after 'Quiz me' as an answer to check", async ({ page }) => {
    const modes: (string | undefined)[] = [];
    await page.route("**/api/v1/tutor/stream", async (route) => {
      modes.push(route.request().postDataJSON().mode);
      await route.fulfill({
        status: 200,
        contentType: "text/plain; charset=utf-8",
        headers: { "x-tutor-source": "ollama" },
        body: modes.length === 1 ? "Here's a question: what is 2/3 as a decimal?" : "Close! It is about 0.67.",
      });
    });
    await openFirstLesson(page, "Quiz Me Student");

    await openDrawer(page, page.locator(".tutor-fab"));
    await page.locator("dialog[open]").getByRole("button", { name: /Quiz me/ }).click();
    await expect(page.locator("dialog[open] .tutor-message.is-tutor")).toBeVisible();

    const drawer = page.locator("dialog[open]");
    await expect(drawer.getByRole("button", { name: "Check my answer" })).toBeVisible();
    await expect(drawer.getByRole("button", { name: /Show me the answer/ })).toBeVisible();
    await expect(drawer.getByRole("button", { name: /Just explain it/ })).toHaveCount(0);

    await drawer.locator("textarea").fill("0.66");
    await drawer.getByRole("button", { name: "Check my answer" }).click();
    await expect(drawer.locator(".tutor-message.is-student")).toHaveCount(2);

    expect(modes).toEqual(["hint", "check-my-thinking"]);
    await expect(drawer.getByRole("button", { name: "Ask", exact: true })).toBeVisible();
  });

  test("offers help on a lesson question only after it has been answered", async ({ page }) => {
    await mockTutor(page, "ollama", "Let's look closer. Can you work out 20% of 5,000?");
    await openFirstLesson(page, "Why Student");

    // Not every unit has a quick check, so walk forward until one does.
    for (let i = 0; i < 6 && (await page.locator(".lesson-check").count()) === 0; i++) {
      const next = page.locator(".lesson-unit-nav a").last();
      if (!(await next.isVisible()) || !(await next.textContent())?.includes("→")) break;
      await next.click();
      await expect(page.locator(".stuck-card")).toBeVisible();
    }
    test.skip((await page.locator(".lesson-check").count()) === 0, "no quick check in the first units");

    const card = page.locator(".lesson-check .question-card").first();
    await expect(card.locator(".question-help")).toHaveCount(0);

    await card.locator(".option").first().click();
    await card.getByRole("button", { name: CHECK }).click();
    await expect(card.locator(".feedback")).toBeVisible();

    await card.locator(".question-help button").first().click();
    await expect(card.locator(".ask-tutor-chips .tutor-chip").first()).toBeVisible();

    // The hint ends in a question, so the buttons must now be about answering it.
    await card.locator(".ask-tutor-chips .tutor-chip").first().click();
    await expect(card.getByRole("button", { name: "Check my answer" })).toBeVisible();
    await expect(card.getByRole("button", { name: /Show me the answer/ })).toBeVisible();
  });
});

test.describe("Study lab", () => {
  const NOTES =
    "The cell membrane is a thin barrier made of a phospholipid bilayer. It controls which substances enter and leave the cell. " +
    "Mitochondria release energy from glucose through aerobic respiration in animal and plant cells.";

  test("is for university students only", async ({ page }) => {
    await onboard(page, "School Student", 2, "secondary");
    await expect(page.locator('a[href="/study-lab"]')).toHaveCount(0);
    await page.goto("/study-lab");
    await expect(page).toHaveURL(/\/home/);
    const refused = await page.request.post("/api/v1/materials", { data: { text: NOTES } });
    expect(refused.status()).toBe(403);
  });

  test("turns pasted notes into an explanation the student can read", async ({ page }) => {
    // The model is mocked: this covers the wiring from form to saved material to streamed result.
    await page.route("**/api/v1/materials/*/generate", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/x-ndjson",
        body: [
          { type: "start", sections: 1, truncated: false, usedChars: 200, totalChars: 200 },
          { type: "part", index: 1, total: 1 },
          { type: "text", text: "The membrane is selective.\n- It controls what crosses\n" },
          { type: "done", source: "ollama" },
        ]
          .map((event) => JSON.stringify(event))
          .join("\n") + "\n",
      }),
    );
    await onboard(page, "University Student", 2, "undergraduate");
    await openFromGroup(page, "Study tools", "Study lab");
    await expect(page.getByRole("heading", { name: /What do you want to learn today/i })).toBeVisible();

    await page.getByRole("tab", { name: /Paste your notes/ }).click();
    await page.getByLabel("Title (optional)").fill("Lecture 4: Cells");
    await page.getByLabel("Your notes or text").fill(NOTES);
    await page.getByRole("radio", { name: /Explain it/ }).click();
    await page.getByRole("button", { name: "Add and start" }).click();

    await expect(page.getByRole("heading", { name: "Lecture 4: Cells" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Explanation" })).toBeVisible();
    await expect(page.getByText("The membrane is selective.")).toBeVisible();
    await expect(page.getByText("It controls what crosses")).toBeVisible();

    // The material is kept. (The mocked run saves nothing, so it shows as not yet explained; saving is covered by unit tests.)
    await page.getByRole("link", { name: "Study lab" }).first().click();
    await expect(page.locator(".material-card").filter({ hasText: "Lecture 4: Cells" })).toBeVisible();
  });

  test("writes a study guide from a topic, then answers a follow-up question about it", async ({ page }) => {
    // Both model calls are mocked; this covers topic form -> saved material -> streamed guide -> questions -> chat.
    await page.route("**/api/v1/materials/*/generate", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/x-ndjson",
        body: [
          { type: "guide_part", index: 1, total: 2 },
          { type: "guide", text: "## What you will learn\nHow enzymes speed up reactions.\n" },
          { type: "guide_part", index: 2, total: 2 },
          { type: "guide", text: "\n\n## Key ideas\n- Each enzyme fits one substrate\n" },
          { type: "start", sections: 1, truncated: false, usedChars: 90, totalChars: 90 },
          { type: "questions", items: [{ id: "mq-1", stem: "What does an enzyme fit?", options: ["One substrate", "Every molecule", "Only water", "Nothing"] }], dropped: 0 },
          { type: "done", source: "cloud" },
        ]
          .map((event) => JSON.stringify(event))
          .join("\n") + "\n",
      }),
    );
    await page.route("**/api/v1/materials/*/ask", (route) => route.fulfill({ status: 200, contentType: "text/plain; charset=utf-8", body: "Think of a key and a lock." }));

    await onboard(page, "Topic Student", 2, "undergraduate");
    await page.goto("/study-lab");
    await page.getByLabel("What do you want to learn?").fill("How enzymes work");
    await page.getByRole("button", { name: "Create my study guide" }).click();
    // With no online model set up, the student is told what that costs before going on.
    const continueLocal = page.getByRole("button", { name: "Continue with the local model" });
    if (await continueLocal.isVisible({ timeout: 1500 }).catch(() => false)) {
      await expect(page.getByRole("link", { name: "Use the online model" })).toBeVisible();
      await continueLocal.click();
    }

    await expect(page.getByRole("heading", { name: "How enzymes work", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "What you will learn" })).toBeVisible();
    await expect(page.getByText("Each enzyme fits one substrate")).toBeVisible();
    // Writing the guide must not create an empty "In simpler words" card from its progress messages.
    await expect(page.getByRole("heading", { name: "In simpler words" })).toHaveCount(0);
    await page.getByRole("tab", { name: /Practice/ }).click();
    await expect(page.getByText("What does an enzyme fit?")).toBeVisible();

    await page.getByRole("tab", { name: "Ask" }).click();
    await page.getByRole("button", { name: "Give me a real-life example" }).click();
    await expect(page.getByText("Think of a key and a lock.")).toBeVisible();
  });

  test("asks for a topic before it creates anything", async ({ page }) => {
    await onboard(page, "Empty Topic Student", 1, "undergraduate");
    await page.goto("/study-lab");
    await page.getByRole("button", { name: "Create my study guide" }).click();
    await expect(page.locator(".banner--error")).toContainText(/Type the topic/);
  });

  test("refuses files it cannot read, in plain words", async ({ page }) => {
    await onboard(page, "Upload Student", 1, "undergraduate");
    await page.goto("/study-lab");
    await page.getByRole("tab", { name: /Upload a file/ }).click();
    await page.locator("input[type=file]").setInputFiles({ name: "program.exe", mimeType: "application/octet-stream", buffer: Buffer.from("MZ binary") });
    await page.getByRole("button", { name: "Add and start" }).click();
    await expect(page.locator(".banner--error")).toContainText(/\.pdf, \.docx, \.txt or \.md/);

    await page.locator("input[type=file]").setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("not really a pdf, only text pretending to be one") });
    await page.getByRole("button", { name: "Add and start" }).click();
    await expect(page.locator(".banner--error")).toContainText(/not a real PDF/i);
  });
});

test.describe("Accessibility", () => {
  // Scan the settled page: mid-way through an entrance fade, text is partly transparent and fails contrast.
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  const scan = async (page: Page) => {
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
    return new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  };
  for (const path of ["/onboarding?guest=1", "/signup", "/login"]) {
    test(`${path} has no serious axe violations`, async ({ page }) => {
      await page.goto(path);
      const results = await scan(page);
      const serious = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(" ")} (${n.any[0]?.message ?? ""})`).join("; ")}`)).toEqual([]);
    });
  }

  test("library and lesson pages have no serious axe violations", async ({ page }) => {
    await onboard(page, "A11y Student", 3);

    await page.getByLabel("Main").getByRole("link", { name: "Library" }).click();
    let results = await scan(page);
    expect(results.violations.filter((v) => v.impact === "critical" || v.impact === "serious").map((v) => v.id)).toEqual([]);

    await page.locator(".library-card, .library-others a").first().click();
    await page.locator(".outline-row h2 a").first().click();
    await page.getByRole("link", { name: "Learn" }).first().click();
    await expect(page.locator(".lesson-body")).toBeVisible();

    results = await scan(page);
    expect(results.violations.filter((v) => v.impact === "critical" || v.impact === "serious").map((v) => v.id)).toEqual([]);
  });
});
