import "@fontsource/lexend/400.css";
import "@fontsource/lexend/500.css";
import "@fontsource/lexend/600.css";
import "@fontsource/lexend/700.css";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/400-italic.css";
import "@fontsource/atkinson-hyperlegible/700.css";
// Only used when the student switches on the dyslexia-friendly font; the browser downloads it on demand.
import "@fontsource/opendyslexic/latin-400.css";
import "@fontsource/opendyslexic/latin-700.css";
// Handwritten notes and sticky notes (Skills). One weight: hierarchy comes from size, colour and pen marks.
import "@fontsource/patrick-hand/latin-400.css";
import "katex/dist/katex.min.css";
import "@/src/tokens.css";
import "@/src/design.css";
import "@/src/styles.css";
import "@/src/formulas.css";
import "@/src/utme.css";
import "@/src/mistakes.css";
import "@/src/revision.css";
import "@/src/read-aloud.css";
import "@/src/planner.css";
import "@/src/ssce.css";
import "@/src/igcse.css";
import "@/src/igcse-print.css";
import "@/src/coach.css";
import "@/src/report.css";
import "@/src/skills.css";
import "@/src/teach-back.css";
import "@/src/skills-palette.css";
import "@/src/portable.css";
import "@/src/memory.css";
import "@/src/privacy.css";
import "@/src/worked-examples.css";
import "@/src/maths-workspace.css";
import "@/src/academics.css";
import "@/src/patterns.css";
import "@/src/knowledge-graph.css";
import "@/src/labs.css";
import "@/src/labs-bench.css";
import "@/src/labs-results.css";
import "@/src/labs-salt.css";
import "@/src/labs-bio.css";
import "@/src/labs-physics.css";
import "@/src/labs-wide.css";
import "@/src/labs-list.css";
import "@/src/followups.css";
import "@/src/challenges.css";
import "@/src/challenges-stages.css";
import "@/src/challenges-finish.css";
import "@/src/arena.css";
import "@/src/arena-night.css";
import "@/src/arena-battle.css";
import "@/src/arena-live.css";
import "@/src/arena-hall.css";
import "@/src/worlds/regatta.css";
import "@/src/worlds/bronzes.css";
import "@/src/worlds/green-wall.css";
import "@/src/worlds/sky-cities.css";
import "@/src/arena-screen.css";
import "@/src/viva.css";
import "@/src/viva-room.css";
import "@/src/viva-report.css";
import "@/src/homework.css";
import "@/src/teach.css";
import "@/src/teach-test.css";
import "@/src/classes.css";
import "@/src/joins.css";
import "@/src/invites.css";
import "@/src/placement.css";
import "@/src/board.css";
import "@/src/board-tray.css";
import "@/src/board-panels.css";
import "@/src/board-task.css";
import "@/src/board-home.css";
import "@/src/calculator.css";
import "@/src/calculator-modes.css";
import "@/src/school.css";
import "@/src/school-setup.css";
import "@/src/school-lists.css";
import "@/src/school-results.css";
import "@/src/slips.css";
import "@/src/my-school.css";
import "@/src/family.css";
import "@/src/school-cards.css";
import "@/src/school-days.css";
import "@/src/notices.css";
import "@/src/offline.css";
import "@/src/server.css";
import { accessibilityAttributes } from "@/lib/domain/student/accessibility";
import { readProfile } from "@/lib/server/profile/store";
import { FormulaScroll } from "@/components/ui/formula-scroll";
import { DevServiceWorkerCleanup } from "@/components/layout/dev-sw-cleanup";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Mindspark",
  description: "Learn, practise and prove mastery across every subject you study.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    apple: "/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, title: "Mindspark" },
};

export const viewport: Viewport = {
  themeColor: "#3d3fd6",
  width: "device-width",
  initialScale: 1,
};

/** Runs before first paint so a student who chose dark mode never sees a light flash. */
const THEME_SCRIPT = `try{var t=localStorage.getItem("ms.theme");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Reading, contrast and motion settings are saved on the profile and applied to <html> for every page.
  const profile = await readProfile();
  const attributes = accessibilityAttributes(profile?.accessibilityPreferences);
  return (
    <html lang="en" suppressHydrationWarning {...attributes}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <DevServiceWorkerCleanup />
        <FormulaScroll />
        {children}
      </body>
    </html>
  );
}
