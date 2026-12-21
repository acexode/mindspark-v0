"use client";

import { useEffect, useState } from "react";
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
 * A narrow phone starts on the list when the map would be cramped.
 */
export function SubjectMap({ data, subjectName }: { data: SubjectMapData; subjectName: string }) {
  const [mode, setMode] = useState<Mode>("map");
  const [chosen, setChosen] = useState<string | null>(null);
  const cramped = data.width > 560;

  useEffect(() => {
    if (cramped && window.matchMedia("(max-width: 760px)").matches) setMode("list");
  }, [cramped]);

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
          <button type="button" className="segmented__btn" aria-pressed={mode === "map"} onClick={() => setMode("map")}>
            <TreeStructure size={16} weight="duotone" aria-hidden /> Map
          </button>
          <button type="button" className="segmented__btn" aria-pressed={mode === "list"} onClick={() => setMode("list")}>
            <ListBullets size={16} weight="bold" aria-hidden /> List
          </button>
        </div>
      </div>

      {mode === "map" && data.mode === "cluster" && <MiniMap clusters={data.clusters} focus={data.focusTopicId} hrefs={data.clusterHrefs} />}

      {mode === "map" ? (
        <div className="kg-body">
          <div className="kg-stage-wrap">
            <MapCanvas data={data} chosen={chosen} onChoose={setChosen} />
            <MapLegend courseOrder={data.courseOrder} />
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
