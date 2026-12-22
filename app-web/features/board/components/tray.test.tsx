import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { emptyDoc } from "@/lib/domain/board/types";
import { BoardStore } from "../engine/board";
import { Tray } from "./tray";

afterEach(cleanup);

const compasses = () => new BoardStore(emptyDoc("plain"), { mode: "geometry", tool: "compass" });

describe("the tray", () => {
  it("lets the compasses be set to a length, even when a task gives no other circle tool", () => {
    render(<Tray board={compasses()} allowed={["segment", "compass"]} />);
    expect(screen.getByRole("textbox", { name: "Compass width in cm" })).toBeInTheDocument();
  });

  it("offers only what the task allows", () => {
    render(<Tray board={compasses()} allowed={["segment", "compass"]} />);
    expect(screen.getByRole("button", { name: "Ruler" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Set square" })).toBeNull();
  });
});
