/** The three letters in a subject's badge. Every IGCSE subject starts with "IGCSE", which would give them all "IGC". */
export const subjectGlyph = (label: string): string => label.replace(/^IGCSE\s+/i, "").slice(0, 3).toUpperCase();
