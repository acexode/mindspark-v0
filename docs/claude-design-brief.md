# Prompt for Claude Design — Mindspark redesign

Copy everything below the line into Claude Design.

---

## What I need

Redesign the whole UI of **Mindspark**, an offline-first learning app for Nigerian students. Deliver a complete design system (colour, type, spacing, components) and high-fidelity screens for every page listed below, in light mode, plus a dark mode for the lesson and tutor pages.

### Why
The current UI looks like a black-and-white newspaper: cream paper, black serif headings, thin 1px rules, square 2px corners, one blue accent, and a handwritten "Caveat" font used for decoration. It feels dry, and nothing about it makes a 15-year-old, or a tired medical student at 11 pm, want to open it. Specific problems:

1. **Colour is almost absent.** Everything is ink on cream. Subjects have an accent colour in the data, but it only shows as a thin border.
2. **Too dense on a 13-inch laptop (1366×768 and 1440×900).** The tutor page shows a 190px sidebar, a 300px unit-picker rail and the chat all at once. That leaves about 800px for the conversation, so it feels crowded and hard on the eye. Pages also carry 44–52px of padding, which wastes the little height there is.
3. **Hierarchy is flat.** Cards, rows and sections all look like ruled boxes, so nothing says "start here".
4. **No sense of progress or reward.** Mastery, streaks and XP are plain text.

### What it should feel like
Warm, confident and encouraging, like a good study app and not a spreadsheet. Colourful, but calm enough to read for an hour. Think Duolingo's energy without the cartoon, or Notion and Linear's polish with more colour. Rounded corners (10–16px), soft layered shadows, generous but efficient spacing, and one strong primary colour plus a considered set of subject colours.

Keep the "study notebook" idea only as a light touch (for example a subtle paper texture on the lesson reading surface). Drop the all-cream, all-black look. Retire the handwritten font, or keep it for one or two small moments at most.

## Hard constraints

- **Laptop first.** Design at 1366×768 first, then check 1440×900, 1920×1080, and tablet and phone widths. Nothing may require horizontal scrolling. Vertical space is precious: use compact headers and avoid big hero blocks.
- **Collapsible sidebar.** It is currently a fixed 190px. Make it a slim icon rail (about 64px) that expands on hover or click, and auto-collapses on the tutor and lesson pages.
- **Two audiences, one system.** *Secondary* students (JSS1–SS3, ages 12–18, preparing for WAEC/NECO/JAMB) see XP, streaks and celebration. *Undergraduates* (MBBS, Mechanical Engineering, Computer Science and others) get a calmer, denser, more professional register with **no XP or streak**, and see their programme, year, semester and credit units instead. Design both as variants of the same system, switched by a theme token.
- **Content is the product.** Lessons contain long text, tables, LaTeX equations and worked examples. Medical content has dense terminology. Reading comfort comes first: body text at 16–18px, a line length of 65–75 characters, high contrast, and no decoration competing with equations.
- **Subject colours.** Each subject carries its own accent colour (about 100 subjects). Design the system so one accent hue can drive a subject's cards, headers, progress rings and chips, with an accessible tint and shade generated from it. Provide at least 10 curated subject hues that all pass WCAG AA on their tint.
- **Accessibility is already a feature.** The profile supports a dyslexia-friendly font, reduced motion, high contrast and text scaling (0.85–1.5×). Every screen must survive all four. WCAG AA contrast minimum, visible focus rings, and never use colour alone to carry meaning (correct and incorrect answers also need an icon).
- **Runs on modest hardware**, often offline. No heavy animation or large images. Use inline SVG icons (we use Phosphor), CSS gradients and subtle motion only.
- **Stack I will implement in:** Next.js and React, plain CSS with design tokens on `:root` (no Tailwind). Please give the tokens as CSS custom properties.

## Deliverables

1. **Design tokens:** colour (brand, neutral, semantic success, error, warning and info, subject hues, light and dark), type scale, spacing scale, radii, shadows, motion.
2. **Components:** button (primary, secondary, ghost, danger), input, select, chip and toggle chip, card, progress bar and ring, badge, tabs, empty state, toast, dialog and drawer, nav item, breadcrumb, question card with option states (default, selected, correct, incorrect, disabled), chat message (student, tutor, note), loading skeleton.
3. **Screens**, listed below, each at laptop size, plus a phone version for Home, Lesson, Tutor and the auth screens.
4. A short note on what changed and why, so I can implement it.

## Screens

### A. New account flow (replaces today's single onboarding page)
Today one long form asks everything on one page. Split it into three screens with a short transition between them.

**A1. Sign up** — only the basics, low friction:
- Full name (preferred name), email, password (show/hide and a strength hint), and "I am a…" with two large cards: *Secondary school student* / *University student*. The choice drives the next step.
- Terms checkbox, "Create account" button, and a link to "Already have an account? Log in".
- Left or top panel: a short pitch ("Learn it. Practise it. Prove it."), a calm illustration or gradient, and three benefit bullets. On a 13-inch screen the form must fit without scrolling.

**A2. Onboarding** — a guided, multi-step wizard with a progress indicator, Back and Continue, and the ability to save and finish later. Show one question group per step, never one long form. Steps:
1. *Your level*: secondary or undergraduate (prefilled from sign-up), then class (JSS1–SS3) or year (Year 1–4), and age band.
2. *Your studies*: secondary students choose exam targets (WAEC, NECO, JAMB, optional chips); undergraduates enter institution, programme (searchable list: Computer Science, MBBS, Mechanical Engineering and others) and semester.
3. *Your courses*: a searchable grid of selectable course cards, showing course code, name, units and subject colour. Show a running total ("6 courses · 14 units"). Must handle a list of 40+ courses well (group by topic or semester, with search and "select all in this semester").
4. *Your goal*: build foundations, improve school performance, prepare for an exam, or go deeper for research.
5. *Optional: online tutor*: explain that the tutor works offline and can use a free online model if the student pastes their own Groq API key. Include a "Skip for now" button and a short privacy line.
6. *All set*: a summary of choices, a "Start learning" button, and a small celebratory moment (not for undergraduates).

**A3. Log in** — email, password, "Forgot password?", "Create an account" link. Show an error state and a "welcome back, {name}" state. Same visual language as sign up so the three feel like one family.

(Authentication itself is not built yet. Design the screens as if it will be. A "Continue as guest on this laptop" option on the login page is welcome, because the app is often used offline on a shared kiosk.)

### B. App shell
Sidebar (collapsible rail) with Mindspark logo and nav. Secondary nav: Today, Library, Practice, Quiz, Tutor, Progress, Profile. Undergraduate nav: Dashboard, Courses, Practice, Assessments, Tutor, Progress, Profile. Drafting appears for students enrolled in the CAD course. The sidebar footer shows XP and streak for secondary students, or programme, year, semester and units for undergraduates. Add a slim top bar on small screens, with the student's name and avatar initials, an offline or online indicator, and a light/dark toggle.

### C. Home (Today / Dashboard)
A "Next up" hero card (continue where you left off, with subject colour, lesson title, estimated time and one big button), a short checklist for today, a row of enrolled subject cards showing mastery rings, and a compact streak or XP strip (secondary only). Undergraduate dashboard: course cards showing credit units, study minutes this week and last studied, and no gamification.

### D. Library
A catalogue of subjects or courses as a colourful card grid with search and filters (by programme, semester or class level). Then a **subject page** (header with progress, topic outline) and a **topic page** (list of units with completion state, lock hint, and "Lesson / Practice" buttons).

### E. Lesson (reading page)
The most-used screen: it must be a pleasure to read. Breadcrumb, unit title and meta, a calm reading column (max about 720px), clearly distinct blocks (explanation, worked example, key formula or key fact callout, warning or common mistake, table, figure), LaTeX equations that don't overflow, a sticky mini progress indicator, a "check your understanding" section at the end, and next and previous unit navigation. Includes the **floating tutor**: a button that opens a right-hand drawer. Design the drawer at about 440px, resizable, with a pinned composer and suggestion chips.

### F. Tutor page
Currently overcrowded. Redesign so it works at 1366px: a collapsible unit picker (drawer or popover instead of a permanent 300px rail), a spacious conversation column, a pinned composer, suggestion chips under the last reply, a mode switch (explain, hint, quiz me), message states (student, tutor, "online model" tag, offline guidance, note), a typing indicator and a rendered-maths example. A first-use empty state with conversation starters.

### G. Practice and Quiz
Subject picker, then the question screen: one question at a time, a progress bar, large and clearly tappable options, an explanation panel after answering, streak or XP feedback (secondary) and a results screen with score, mastery change and "what to review". Show a question that includes an equation. Show quiz modes (for example timed or untimed) as selectable cards.

### H. Progress
A mastery overview with a ring or bar per subject, strongest and weakest topics, activity over time (a simple weekly chart), and "recommended next". It should feel rewarding to open, not like a report.

### I. Profile
Student facts, editable settings (level, class, programme, courses, goal), accessibility settings (dyslexia font, high contrast, reduced motion, text size) with a live preview, and the "Online tutor key" card (masked key, save and remove, status message).

### J. Drafting studio (undergraduate CAD course only)
A prompt box, template picker tabs, a settings row, a generated SVG drawing preview with zoom, DXF download and a list of equivalent AutoCAD commands. Treat it as an engineering tool: calm, technical, tidy.

### K. Shared states
Empty states, loading skeletons, error and offline banners, a 404, and toasts.

## How to present it
Start with the design tokens and the app shell, show the sign-up → onboarding → login flow end to end, then the Home, Lesson and Tutor screens, which matter most, then the rest. Where you make a judgement call (for example the collapsed sidebar or the colour system), say so in one line. If a requirement conflicts with another, tell me which one you prioritised.
