/**
 * The labs lab's page: one experiment, with no server. The query says which:
 *   lab=chemistry/salt-analysis   seed=7   theme=dark   contrast=high   motion=reduce
 *   salt=zinc-sulphate            for salt analysis: a seed that puts this salt in the bottle
 *   open=1   the prediction already made, so the bench is open
 */
import { createRoot } from "react-dom/client";
import { isObservation, labSchema, toPublicLab } from "@/lib/content/lab-schema";
import { LabBrief } from "@/features/labs/components/lab-brief";
import { LabRunner } from "@/features/labs/components/lab-runner";
import { saltFor } from "@/lib/domain/labs/naming";
import { emptyLabState, startLab, withPrediction } from "@/lib/domain/labs/state";
import experiments from "labs:all";
import { bench } from "./actions";

const query = new URLSearchParams(location.search);
const lab = labSchema.parse(experiments[query.get("lab") ?? "chemistry/salt-analysis"]);
bench.lab = lab;
bench.seed = Number(query.get("seed") ?? 7);
const wanted = query.get("salt");
if (wanted && isObservation(lab)) while (saltFor(lab.setup, bench.seed).id !== wanted && bench.seed < 5000) bench.seed += 1;
const html = document.documentElement;
if (query.get("theme")) html.dataset.theme = query.get("theme")!;
if (query.get("contrast")) html.dataset.contrast = query.get("contrast")!;
if (query.get("motion")) html.dataset.motion = query.get("motion")!;

const open = query.get("open") === "1";
const key = lab.prediction;
if (open) bench.state = withPrediction(startLab(emptyLabState(), lab.id, bench.seed, new Date().toISOString()), lab.id, key.correctOptionId, true);
const resume = open
  ? { seed: bench.seed, prediction: { optionId: key.correctOptionId, correct: true, correctOptionId: key.correctOptionId, explanation: key.explanation }, rows: [], readings: null, analysis: {}, notebook: [], naming: {} }
  : null;

createRoot(document.getElementById("root")!).render(
  <main style={{ padding: "28px clamp(12px, 4vw, 48px)", background: "var(--bg)", minHeight: "100vh" }}>
    <div className="page lab-page" style={{ ["--accent" as string]: `var(--subj-${lab.subjectId.split(".")[1]})`, margin: "0 auto" }}>
      <header className="lab-head">
        <div className="lab-head__text">
          <h1>{lab.title}</h1>
        </div>
      </header>
      <LabRunner lab={toPublicLab(lab)} resume={resume} brief={<LabBrief lab={lab} />} aiAvailable={false} subtopicNames={["this topic"]} practiceHref={null} backHref="#" backLabel="Back" />
    </div>
  </main>,
);
