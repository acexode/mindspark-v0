"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ListBullets, TreeStructure } from "@phosphor-icons/react";
import type { SubjectMapData } from "@/lib/server/knowledge-graph/subject-map";
import { MapCanvas } from "./map-canvas";
import { NodePanel } from "./node-panel";
import { GraphList } from "./graph-list";
import { MapLegend } from "./map-legend";
import { MiniMap } from "./mini-map";

type Mode = "map" | "list";

/**
 * The subject as a map of what builds on what, with the same graph as a list. The layout comes from the
 * server; this only handles the Map/List switch, pan and zoom, and the panel for the chosen subtopic.
 * A phone (under 600px) starts on the list; the student's choice is kept in the URL (`as=map|list`).
 */
export function SubjectMap({ data, subjectName, asked }: { data: SubjectMapData; subjectName: string; asked?: Mode }) {
  const [mode, setMode] = useState<Mode>(asked ?? "map");
  const [chosen, setChosen] = useState<string | null>(null);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  useEffect(() => {
    if (!asked && window.matchMedia("(max-width: 600px)").matches) setMode("list");
  }, [asked]);

  function choose(next: Mode) {
    setMode(next);
    const query = new URLSearchParams(params.toString());
    query.set("as", next);
    router.replace(`${pathname}?${query.toString()}` as never, { scroll: false });
  }

  const node = data.nodes.find((n) => n.id === chosen) ?? null;
  const ownCount = data.nodes.filter((n) => n.role === "own").length;

  return (
    <section className="kg" data-mode={mode} aria-labelledby="kg-title">
      <div className="kg-bar">
        <div>
          <h2 id="kg-title" className="kg-title">
            {data.mode === "cluster" && mode === "map"
              ? (data.clusters.find((c) => c.topicId === data.focusTopicId)?.name ?? subjectName)
              : `How ${subjectName} fits together`}
          </h2>
          <p className="kg-sub">
            {data.courseOrder
              ? "Arrows follow course order: each unit comes after the one before it."
              : "Each arrow points from a subtopic to one that builds on it."}{" "}
            {mode === "map" && data.mode === "cluster" ? `${ownCount} subtopic${ownCount === 1 ? "" : "s"} in this topic; pick another topic above.` : ""}
          </p>
        </div>
        <div className="segmented kg-switch" role="group" aria-label="Show as">
          <button type="button" className="segmented__btn" aria-pressed={mode === "map"} onClick={() => choose("map")}>
            <TreeStructure size={16} weight="duotone" aria-hidden /> Map
          </button>
          <button type="button" className="segmented__btn" aria-pressed={mode === "list"} onClick={() => choose("list")}>
            <ListBullets size={16} weight="bold" aria-hidden /> List
          </button>
        </div>
      </div>

      {mode === "map" && data.mode === "cluster" && <MiniMap clusters={data.clusters} focus={data.focusTopicId} hrefs={data.clusterHrefs} suffix="&as=map" />}

      {mode === "map" ? (
        <div className="kg-body">
          <div className="kg-stage-wrap">
            <MapCanvas data={data} chosen={chosen} onChoose={setChosen} />
            <MapLegend
              courseOrder={data.courseOrder}
              placed={data.nodes.some((n) => n.placedPast) || (data.mode === "cluster" && data.clusters.some((c) => c.states.includes("placed")))}
              later={data.nodes.some((n) => n.laterInSchool)}
            />
          </div>
          <NodePanel node={node} courseOrder={data.courseOrder} onClose={() => setChosen(null)} />
        </div>
      ) : (
        <GraphList groups={data.list} hrefs={data.listHrefs} courseOrder={data.courseOrder} />
      )}
      {mode === "map" && (
        <div className="sr-only">
          <GraphList groups={data.list} hrefs={{}} courseOrder={data.courseOrder} headingLevel={3} />
        </div>
      )}
    </section>
  );
}
