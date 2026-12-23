#!/usr/bin/env tsx
/**
 * Finds multiple-choice questions whose right answer is plainly the longest option (docs/content-authoring-guide.md, "Option length").
 *
 *   npm run content:options                       a count for each subject
 *   npm run content:options sec.biology           the questions to fix in one subject
 */
import { buildContentIndex } from "../lib/content/loader";
import { countOptionLengths } from "../lib/content/option-length";

const index = buildContentIndex();
const counts = countOptionLengths(index.questionById.values());
const wanted = process.argv[2];
if (wanted) {
  for (const id of counts.get(wanted)?.standsOut ?? []) {
    const question = index.questionById.get(id)!;
    console.log(`\n${id}\n  ${question.stem}`);
    for (const option of question.options ?? []) console.log(`  ${option.id === question.correctOptionId ? "*" : " "} ${option.id}) [${option.text.length}] ${option.text}`);
  }
} else {
  for (const [subject, { written, standsOut }] of [...counts].sort((a, b) => b[1].standsOut.length - a[1].standsOut.length)) {
    if (standsOut.length) console.log(`${subject.padEnd(48)} ${String(standsOut.length).padStart(4)} of ${written} (${Math.round((100 * standsOut.length) / written)}%)`);
  }
}
