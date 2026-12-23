# Answer check, round 14: English past papers

23 December 2026. An AI check, not a teacher's: nothing was marked `"verified": true`.

**Result.** All 2,183 English JAMB past-paper questions that no earlier check had covered were looked at (questions about a passage were checked before and are not in this count).

- **7 answer keys were wrong** and are corrected.
- **53 questions were retired**: two options are right, none is, or the text is too damaged to repair honestly.
- **78 repeats were removed**, keeping the better copy (74 from this set, 4 from already checked questions).
- **290 questions had their wording repaired**: scanning errors, missing words, italics in the wrong place, American spellings.
- **71 explanations were rewritten**, mostly to say why the closest rival is weaker.

## How it was done

1. **Repeats** were found by script over the whole English bank, so 2,109 questions were left to solve.
2. **A blind solver** (Claude Sonnet) answered each one without the key or explanation and named every other option that could be defended.
3. **A second reader** (Sonnet) saw the key, explanation and notes of the 1,941 questions outside the sound topics and looked for faults. The 168 sound and stress questions did not get this reader; I read all of those myself.
4. **A second blind solver** answered all 338 questions with a disagreement or serious flag, and those where the first solver's answers had slipped out of line with the question numbers.
5. **I judged** every disagreement and flag. A key that is the best answer stayed, even where another option is just possible. I also read the stem, options and key of the questions nobody had flagged; that found nothing more to retire.
6. **Every changed question then in the bank (345) was solved blind once more.** This caught one repair that had created a second right answer (`sentence-completion.q204`, now retired). Three questions put back after that run, and one note corrected after it, were not solved again.

## Counts by subtopic

From a script comparing the files before and after. "Changed" counts a question once, whatever was changed in it.

| Subtopic | Checked | Repeats removed | Retired | Key changed | Wording repaired | Explanation rewritten | Changed |
|---|---|---|---|---|---|---|---|
| sentence-completion | 451 | 13 | 21 | 3 | 40 | 29 | 64 |
| synonyms | 390 | 14 | 3 | 0 | 77 | 2 | 77 |
| antonyms | 277 | 7 | 2 | 0 | 56 | 9 | 58 |
| sentence-interpretation | 243 | 19 | 8 | 2 | 48 | 2 | 50 |
| prepositions-and-conjunctions | 162 | 2 | 6 | 0 | 25 | 4 | 29 |
| tenses | 110 | 2 | 4 | 0 | 8 | 11 | 18 |
| subject-verb-concord | 76 | 1 | 3 | 0 | 5 | 5 | 11 |
| idioms-and-collocations | 70 | 1 | 0 | 0 | 13 | 2 | 15 |
| spelling-and-mechanics | 52 | 1 | 1 | 0 | 3 | 0 | 3 |
| vowel-sounds | 47 | 2 | 0 | 0 | 1 | 0 | 1 |
| adjectives-and-adverbs | 45 | 5 | 0 | 2 | 3 | 3 | 6 |
| consonant-sounds | 42 | 2 | 1 | 0 | 0 | 0 | 0 |
| verbs | 38 | 1 | 1 | 0 | 4 | 2 | 6 |
| emphatic-stress | 34 | 3 | 0 | 0 | 0 | 0 | 0 |
| word-stress | 33 | 2 | 1 | 0 | 0 | 1 | 1 |
| mood-and-aspect | 31 | 0 | 1 | 0 | 0 | 0 | 0 |
| question-tags | 30 | 3 | 0 | 0 | 2 | 0 | 2 |
| rhymes-and-homophones | 18 | 0 | 0 | 0 | 1 | 0 | 1 |
| pronouns | 13 | 0 | 1 | 0 | 2 | 0 | 2 |
| clauses | 8 | 0 | 0 | 0 | 1 | 0 | 1 |
| nouns | 7 | 0 | 0 | 0 | 1 | 1 | 2 |
| stress-in-short-words | 3 | 0 | 0 | 0 | 0 | 0 | 0 |
| active-and-passive-voice | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| capitalisation-and-apostrophes | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| **All** | 2183 | 78 | 53 | 7 | 290 | 71 | 347 |

The repeats column includes 4 questions that were not among the 2,183.

## Keys changed

| Question | Was | Now | Why |
|---|---|---|---|
| `adjectives-and-adverbs.q070` | much too troublesome | much more troublesome | "than I could bear" needs a comparative |
| `adjectives-and-adverbs.q072` | the first two young enlightened ladies | the first two enlightened young ladies | quality comes before age |
| `sentence-completion.q175` | approaching (to the end) | getting | "approach" takes no "to" |
| `sentence-completion.q356` | saw the culprit approaching and hit | approach | must match "hit" |
| `sentence-completion.q357` | more grease to your elbow | more power | our own `q303` already marks "power" right and "grease" wrong |
| `sentence-interpretation.q149` | clarity of the horizon depends on the spots | the spots are more perceptible than the horizon | the sentence contrasts the two |
| `sentence-interpretation.q203` | only when something is celebrated | he does not visit often | "on occasions" means now and then |

## Notable cases

- **Kept, with the rival explained:** "different from" beside "different to"; "our leaving" beside "us leaving"; "among" beside "between" for five girls; "lend" beside "loan"; "a range of options was" beside "were"; "undisciplined" beside "indisciplined".
- **Repaired because the original is plain from the question:** "race must be allergic" (Grace), "the Novel laureate" (Nobel), "went home without an exit" (exeat), "water out of Fabrice" (fabrics), "The term has become indomitable" (team), "supporters railed round him" (rallied).
- **Wrong explanation, right key:** "reassign" was said to be stressed on the second syllable; it is the third.

## Sounds and stress

The solver wrote out the British pronunciation of every word in the 168 sound and stress questions. I compared these with the keys from my own knowledge of dictionary forms.

I then tried to look up ten doubtful words. Cambridge Dictionary refused automated requests, so I used Wiktionary, which is weaker evidence:

- **Found, for 8 words:** close, towards, mischief, soldier, plait, integral, plenary, secondment. All agree with the decisions made.
- **No pronunciation given:** first-class and reassign. Those two rest on my own knowledge.

No other word was looked up. A teacher with a printed pronouncing dictionary should sample this group.

## Retired questions and why

**Two or more options are right (standard English accepts them equally)**

| Question | Options |
|---|---|
| `consonant-sounds.q070` | close (adjective, /s/) and sell both match "loose" |
| `word-stress.q062` | first-class and towards are both stressed on the second syllable, like unfair |
| `antonyms.q057` | shaky, weak |
| `mood-and-aspect.q017` | would, should |
| `prepositions-and-conjunctions.q107` | in, into |
| `prepositions-and-conjunctions.q122` | acquitted of, on (all counts) |
| `prepositions-and-conjunctions.q146` | in, under (the sun) |
| `prepositions-and-conjunctions.q150` | alert, on the alert |
| `prepositions-and-conjunctions.q160` | agree on, to (terms) |
| `prepositions-and-conjunctions.q173` | much as, though |
| `sentence-completion.q073` | developed, formulate |
| `sentence-completion.q095` | like, let us say |
| `sentence-completion.q123` | delivered, gave birth to |
| `sentence-completion.q124` | much work, lots and lots of work |
| `sentence-completion.q215` | had happened recently, are recent, recently happened |
| `sentence-completion.q256` | revival, revivalist |
| `sentence-completion.q260` | asked, prayed |
| `sentence-completion.q289` | as not to be able, that I shan't be able |
| `sentence-completion.q292` | since the cold war is over, with the cold war over |
| `sentence-completion.q302` | have the edge on, have an edge over |
| `sentence-completion.q311` | inclined, disposed |
| `sentence-completion.q396` | air, share |
| `sentence-completion.q428` | baby's, baby (dresses) |
| `sentence-completion.q446` | a reason, a certain reason |
| `sentence-completion.q463` | as well, either |
| `sentence-completion.q478` | types of programme, types of programmes |
| `sentence-completion.q482` | to cook, in cooking |
| `sentence-completion.q485` | bath, take my bath |
| `sentence-interpretation.q063` | I doubt whether she will come, a small possibility |
| `sentence-interpretation.q087` | did not care, could not care less |
| `spelling-and-mechanics.q034` | several accepted forms of Parent-Teacher Association |
| `subject-verb-concord.q056` | fail, have failed |
| `subject-verb-concord.q086` | were retained, are retained (yearly) |
| `synonyms.q193` | vowed, undertaken |
| `tenses.q134` | stops, has stopped |
| `tenses.q156` | did … would, does … will |
| `verbs.q068` | admitted not having, to not having |

**No option is right, or the key cannot be supported**

`sentence-completion.q321` (free-for-all), `q414` (return "one's" greeting), `sentence-interpretation.q119` (depends on a stressed "would" the text does not show), `q123` (one stray comma decides the meaning), `q166`, `q174` and `q221` (no option gives the sense), `synonyms.q207` (incredulous is not unbelievable), `synonyms.q216` (an agnostic does not deny God), `tenses.q084` (needs "will have read"), `tenses.q120` (needs "had left").

**Damaged beyond honest repair**

`antonyms.q273`, `pronouns.q040`, `sentence-completion.q204`, `sentence-interpretation.q214` (option d is nonsense), `subject-verb-concord.q114`.

## For an English teacher to settle

1. **The seven changed keys**, above all `sentence-interpretation.q149` (no option is a close match), `q203` and the adjective order in `adjectives-and-adverbs.q072`.
2. **Past perfect or simple past with "before" and "after":** `tenses.q090`, `tenses.q098`, `sentence-completion.q427`. We mark the past perfect.
3. **"A range of options was / were":** `subject-verb-concord.q085`, `q111`. We mark "was".
4. **Prepositions:** `prepositions-and-conjunctions.q059` ("Although … yet"), `q171` ("however" between subject and verb), `q180` ("too much of an idealist for coming late").
5. **`vowel-sounds.q066`:** the option "whup" may be a misprint for "whoop", which would also be right.
6. **Close rivals we kept:** `sentence-completion.q077`, `q105`, `q443`; `idioms-and-collocations.q053`.
7. **Weak opposites:** `antonyms.q306` (unwittingly / cunningly), `antonyms.q320` (antidote / obstacle).
8. **`sentence-interpretation.q212`:** "were up against their first opponents by three goals" is odd but was left as printed.
9. **Any retired question** a teacher can match to the original paper could come back.

## What was not done

- No question was compared with an original JAMB paper. Repairs rest on the question itself.
- Solver, reader and judge are all AI models, so a mistake they share would not show.
- Roughly 1,200 of the questions still have notes that only say an option "does not fit". They are not wrong, but they teach little.
- Repeats were removed only where the question is the same. Some near neighbours stay, such as the "jaundiced view" questions `synonyms.q068` and `q182`.
- A few distractors are still garbled where the original could not be guessed, for example `tenses.q072` option b.

## Checks

`content:validate`: 0 errors, with a copy of the content database (a worktree has none, and without it 20 unrelated university references fail). Guard, content and UTME tests pass. Every UTME English line has at least 39 four-option JAMB questions; the minimum is 8.
