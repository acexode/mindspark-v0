"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { WORKSPACE_LAYOUTS } from "./keyboard-layout";

/**
 * The maths field: MathLive, loaded in the browser only and only when this field mounts, so no other page pays for
 * it. Fonts come from KaTeX (already on every page) and keypress sounds are off. If MathLive cannot load, a plain
 * text box takes its place: the checker reads "2x + 3 = 7" typed as text just as well.
 */
export interface MathInputHandle {
  focus(): void;
  setValue(latex: string): void;
  typeLatex(latex: string): void;
  showKeyboard(): void;
}

interface MathInputProps {
  label: string;
  placeholder?: string;
  disabled?: boolean;
  onChange(latex: string): void;
  /** Enter, or the virtual keyboard's return key. */
  onSubmit(): void;
}

type MathField = HTMLElement & {
  value: string;
  executeCommand(command: [string, ...unknown[]]): boolean;
  mathVirtualKeyboardPolicy: string;
  smartFence: boolean;
  disabled: boolean;
};

type Loaded = { kind: "loading" } | { kind: "mathlive" } | { kind: "plain" };

let loading: Promise<boolean> | null = null;

/** One import for the whole page; settings that must be made before the first field is created. */
function loadMathLive(): Promise<boolean> {
  loading ??= import("mathlive")
    .then(({ MathfieldElement }) => {
      MathfieldElement.fontsDirectory = null;
      MathfieldElement.soundsDirectory = null;
      // Checking happens on the server; the field never needs its own Compute Engine.
      MathfieldElement.computeEngine = null;
      const keyboard = (window as unknown as { mathVirtualKeyboard?: { layouts: unknown } }).mathVirtualKeyboard;
      if (keyboard) keyboard.layouts = WORKSPACE_LAYOUTS;
      return true;
    })
    .catch(() => false);
  return loading;
}

export const MathInput = forwardRef<MathInputHandle, MathInputProps>(function MathInput({ label, placeholder, disabled, onChange, onSubmit }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const field = useRef<MathField | null>(null);
  const plain = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState<Loaded>({ kind: "loading" });
  const handlers = useRef({ onChange, onSubmit });
  handlers.current = { onChange, onSubmit };

  useEffect(() => {
    let alive = true;
    void loadMathLive().then((ok) => {
      if (!alive || !host.current) return;
      if (!ok) return setLoaded({ kind: "plain" });
      const mf = document.createElement("math-field") as MathField;
      mf.setAttribute("aria-label", label);
      mf.className = "mw-field";
      mf.mathVirtualKeyboardPolicy = "auto";
      mf.smartFence = true;
      if (placeholder) mf.setAttribute("placeholder", placeholder);
      mf.addEventListener("input", () => handlers.current.onChange(mf.value));
      // "change" also fires when the field loses focus; only Enter (focus still here) adds the line.
      mf.addEventListener("change", () => {
        if (document.activeElement === mf) handlers.current.onSubmit();
      });
      host.current.replaceChildren(mf);
      field.current = mf;
      setLoaded({ kind: "mathlive" });
    });
    return () => {
      alive = false;
    };
  }, [label, placeholder]);

  useEffect(() => {
    if (field.current) field.current.disabled = Boolean(disabled);
  }, [disabled, loaded]);

  useImperativeHandle(ref, () => ({
    focus: () => (field.current ?? plain.current)?.focus(),
    setValue: (latex) => {
      if (field.current) field.current.value = latex;
      else if (plain.current) plain.current.value = latex;
      handlers.current.onChange(latex);
    },
    typeLatex: (latex) => {
      if (field.current) {
        field.current.executeCommand(["insert", latex, { focus: true, scrollIntoView: true }]);
        handlers.current.onChange(field.current.value);
      } else if (plain.current) {
        plain.current.value += latex;
        handlers.current.onChange(plain.current.value);
        plain.current.focus();
      }
    },
    showKeyboard: () => {
      field.current?.focus();
      (window as unknown as { mathVirtualKeyboard?: { show(): void } }).mathVirtualKeyboard?.show();
    },
  }));

  return (
    <div className="mw-input" data-state={loaded.kind}>
      <div ref={host} className="mw-input__host" hidden={loaded.kind === "plain"}>
        <span className="mw-input__loading">Getting the maths keyboard ready…</span>
      </div>
      {loaded.kind === "plain" && (
        <input
          ref={plain}
          className="mw-input__plain"
          aria-label={label}
          placeholder="Type a line, for example 2x + 3 = 7"
          disabled={disabled}
          onChange={(e) => handlers.current.onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handlers.current.onSubmit();
            }
          }}
        />
      )}
    </div>
  );
});
