/**
 * Whether a sketch is open beside the question. Pages where a bare letter or number answers a question must leave the
 * keyboard alone while it is: a B meant for the board would otherwise be marked as an answer.
 */
export const sketchIsOpen = (): boolean => document.documentElement.dataset.sketch === "open";
