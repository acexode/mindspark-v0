/**
 * The maths keyboard for the workspace: what an SS student writes when solving, and nothing else (MathLive's own
 * numeric layout also offers e, i, integrals and "for all"). Letters are one tab away for other unknowns.
 * Keycap syntax is MathLive's: "[7]" and friends are its built-in keys; `#@` is the selection or the thing before
 * the cursor, `#0` the selection, `#?` a placeholder to fill.
 */
const gap = { class: "separator w5" };
// Backspace and return are a key and a half wide, so the last key of the other two rows is too: the columns line up.

export const WORKSPACE_KEYBOARD = {
  id: "mindspark-workspace",
  label: "123",
  tooltip: "Numbers and the maths you need",
  displayEditToolbar: false,
  rows: [
    ["x", "y", { latex: "<", tooltip: "Less than" }, gap, "[7]", "[8]", "[9]", "[/]", gap, { latex: "#@^{2}", label: "x²", tooltip: "Square" }, { latex: "#@^{#?}", label: "xⁿ", tooltip: "Power" }, "[backspace]"],
    ["[(]", "[)]", { latex: ">", tooltip: "Greater than" }, gap, "[4]", "[5]", "[6]", "[*]", gap, { latex: "\\sqrt{#0}", tooltip: "Square root" }, { latex: "\\sqrt[#?]{#0}", tooltip: "Root" }, { latex: "\\pi", tooltip: "Pi", width: 1.5 }],
    ["a", "b", { latex: "\\le", tooltip: "Less than or equal to" }, gap, "[1]", "[2]", "[3]", "[-]", gap, { latex: "\\frac{#@}{#?}", tooltip: "Fraction" }, { latex: "\\pm", tooltip: "Plus or minus" }, { latex: "\\log", insert: "\\log(#0)", tooltip: "Logarithm", width: 1.5 }],
    ["[left]", "[right]", { latex: "\\ge", tooltip: "Greater than or equal to" }, gap, "[0]", "[.]", "[=]", "[+]", gap, { insert: "\\text{ or }", label: "or", class: "small", tooltip: "Or, between two answers" }, "[,]", "[return]"],
  ],
};

/** Ours first; letters for unknowns other than x, y, a and b. */
export const WORKSPACE_LAYOUTS = [WORKSPACE_KEYBOARD, "alphabetic"] as const;
