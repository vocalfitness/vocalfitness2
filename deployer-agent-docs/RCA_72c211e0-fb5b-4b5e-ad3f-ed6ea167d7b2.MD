# READ-ONLY Audit — phoneme_cards (published=true)

DB: `vocalfitness-revamp-test_database` · collection `phoneme_cards` · run `72c211e0` (active). **No writes performed.**
Scope: 18 published cards. Fields read: `audio.{AmE,RP}.{examples[],isolated}`, `mnemonic.{audio,audioAmE,audioRP,phrase}`, `exampleSentences[].text`, `updatedAt`, `createdAt`.
Audio "date" = trailing epoch in the ElevenLabs filename (`..._<epoch>.mp3`), converted to UTC.

## Headline totals
- **(a) Shared-file (AmE URL == RP URL) for examples / mnemonic / isolated: 0 cards.** Even where the trailing epoch coincides, the filename encodes the dialect (`_AmE_`/`-AmE` vs `_RP_`/`-RP`) and/or a different voice id, so the URL strings are never byte-identical. No `mnemonic.audioRP == mnemonic.audioAmE`. No `isolated` shared between dialects.
- **(b) Example/mnemonic audio filename containing content words absent from current text: 0 slots.** Every example/mnemonic/isolated filename uses a generic slot token (`example-0-AmE`, `example_AmE_1`, `example_RP_2`, `isolated-AmE`, `mnemonic-AmE`, `mnemonic-RP`, `mnemonic`). None embed real words, so there is nothing to mismatch against the text. (NB: the out-of-scope `commonWords[]` entries DO use word-named files e.g. `u-foot_word_book_...`, but that array was not part of this audit.)
- **(c) updatedAt later than the audio filename epoch (no text-edit history exists → fallback listing):** flagged in 12 of 18 cards. See per-card table.

## (c) — no card version history
There is no phoneme-card history/versioning collection. `voice_regen_log`, `voice_regen_jobs`, `voice_regen_backups` exist but track audio regeneration, not card text edits — so "text looks edited" cannot be proven from the DB. Per the fallback spec, every example slot whose audio epoch predates the card's `updatedAt` is listed below as a *candidate* (⚠ = card touched after that audio was generated; audio may be stale if the text was edited in that window). Slots whose audio is NEWER than `updatedAt` are marked OK.

Legend: Jul = ~2026-07 (original seed/batch), Nov6 = 2026-11-06, Dec3 = ~2026-12-03/04, Dec16/17 = ~2026-12-16/17. ⚠ = updatedAt > audio date.

### Per-card results

**u-foot** — updatedAt 2026-12-17T10:12 — ALL 6 ⚠
- AmE[0] "Put the book down." → u-foot_example_AmE_1_...1797500748 (Dec16) ⚠
- AmE[1] "Look at your foot." → u-foot_example-1-AmE_...1796316210 (Dec3) ⚠
- AmE[2] "\"Could you push?\"" → u-foot_example-2-AmE_...1796316211 (Dec3) ⚠
- RP[0] "Put the book down." → u-foot_example_RP_1_...1783448282 (Jul7) ⚠
- RP[1] "Look at your foot." → u-foot_example_RP_2_...1783448283 (Jul7) ⚠
- RP[2] "\"Could you push?\"" → u-foot_example_RP_3_...1783448284 (Jul7) ⚠
- mnemonic: audioAmE ...1796316211 (Dec3) ⚠, audioRP ...1796316212 (Dec3) ⚠, generic audio ...1797502251 (Dec17). Phrase unchanged-looking.

**i-fleece** — updatedAt 2026-11-06T14:04 — RP[1],RP[2] ⚠
- AmE[0] "See the green tree." → ...1796316224 (Dec3) OK
- AmE[1] "She needs to eat each week." → ...1796316225 (Dec3) OK
- AmE[2] "Three sheep sleep in the field." → ...1796316226 (Dec3) OK
- RP[0] "See the green tree." → ...1796316225 (Dec3) OK
- RP[1] "She needs to eat each week." → i-fleece_example_RP_2_...1783448298 (Jul7) ⚠
- RP[2] "Three sheep sleep in the field." → i-fleece_example_RP_3_...1783448299 (Jul7) ⚠

**i-kit** — updatedAt 2026-11-06T14:04 — clean (all examples Dec3, newer than updatedAt)
- AmE[0..2] / RP[0..2] all ...1796316253–256 (Dec3) OK

**e-dress** — updatedAt 2026-11-06T14:04 — AmE[0,1,2] ⚠
- AmE[0] "I met my friend in the bedroom" → e-dress_example_AmE_1_...1783515852 (Jul8) ⚠
- AmE[1] "Please send the letter to the next office." → ...1783515857 (Jul8) ⚠
- AmE[2] "The red pen is on the desk." → ...1783515867 (Jul8) ⚠
- RP[0..2] ...1796316271–273 (Dec3) OK
- mnemonic.audioAmE = "" (empty; only audioRP ...1796316273 present)

**ae-trap** — updatedAt 2026-11-06T14:04 — clean (all examples Dec3)
- AmE/RP examples ...1796316284–287 (Dec3) OK

**ah-strut** — updatedAt 2026-11-06T14:04 — clean (all examples Dec3)
- AmE/RP examples ...1796316302–305 (Dec3) OK

**o-lot** — updatedAt 2026-11-06T14:04 — AmE[0,1,2] ⚠
- AmE[0] "The dog got lost in the fog." → o-lot_example_AmE_1_...1784047609 (Jul14) ⚠
- AmE[1] "Bob's job involves a lot of problem-solving." → ...1784047611 (Jul14) ⚠
- AmE[2] "Stop the clock and lock the box." → ...1784047614 (Jul14) ⚠
- RP[0..2] ...1796316399–400 (Dec3) OK
- mnemonic.audioAmE = "" (empty)

**schwa** — updatedAt 2026-11-06T14:04 — clean (all examples Dec3)
- AmE/RP examples ...1796316409–412 (Dec3) OK

**a-palm** — updatedAt 2026-11-06T14:04 — AmE[0,1,2] ⚠
- AmE[0] "Tom wants a hot dog from the shop on the corner." → a-palm_example_AmE_1_...1784111870 (Jul15) ⚠
- AmE[1] "Bob's father lost his wallet in the parking lot." → ...1784048102 (Jul14) ⚠
- AmE[2] "The doctor stopped by the hospital to solve the problem." → ...1784048104 (Jul14) ⚠
- RP[0..2] ...1796316440–442 (Dec3) OK
- mnemonic.audioAmE = "" (empty)

**o-thought** — updatedAt 2026-11-06T14:04 — AmE[0,1,2] ⚠
- AmE[0] "The lawyer thought the law was flawed." → o-thought_example_AmE_1_...1784048988 (Jul14) ⚠
- AmE[1] "Paul bought coffee and walked to the office." → ...1784048990 (Jul14) ⚠
- AmE[2] "They taught us all about the author's daughter." → ...1784048992 (Jul14) ⚠
- RP[0..2] ...1796316448–449 (Dec3) OK
- mnemonic.audioAmE = "" (empty)

**u-goose** — updatedAt 2026-11-06T14:04 — clean (all examples Dec3)
- AmE/RP examples ...1796316459–462 (Dec3) OK

**er-nurse** — updatedAt 2026-11-06T14:04 — N/A: exampleSentences EMPTY, audio.AmE.examples=[] and audio.RP.examples=[]. Only isolated + mnemonic.audioRP present (AmE isolated ...1793973326 Nov6; RP isolated ...1796316488 Dec3). Nothing to compare for examples.

**epsilon-dress-ame** — updatedAt 2026-11-06T16:44 — ALL 6 ⚠
- AmE[0] "I met my friend in the bedroom" → ...1783762994 (Jul11) ⚠
- AmE[1] "Please send the letter to the next office." → ...1783762997 (Jul11) ⚠
- AmE[2] "The red pen is on the desk." → ...1783762999 (Jul11) ⚠
- RP[0] same text → ...1783762996 (Jul11) ⚠
- RP[1] → ...1783762998 (Jul11) ⚠
- RP[2] → ...1783763000 (Jul11) ⚠
- mnemonic.audioAmE="" and audioRP="" (both empty — no dialect mnemonic audio; generic audio ...1783763001 only)

**ah-palm-ame** — updatedAt 2026-11-06T16:44 — ALL 6 ⚠
- AmE[0] "Bob's father bought a lot of hot dogs for the party." → ...1784052517 (Jul14) ⚠
- AmE[1] "Tom locked the box in the top of the closet." → ...1784052550 (Jul14) ⚠
- AmE[2] "The college doctor offered a job in Boston." → ...1784052552 (Jul14) ⚠
- RP[0..2] → ...1784052518/551/553 (Jul14) ⚠
- mnemonic.audioAmE="" and audioRP="" (both empty)

**oh-thought-ame** — updatedAt 2026-11-06T16:44 — ALL 6 ⚠ (same-day; audio Nov6 14:04, card touched ~2.8h later)
- AmE[0] "The author thought the law was flawed." → ...1793973439 (Nov6) ⚠
- AmE[1] "Paul saw the water fall from the wall." → ...1793973441 (Nov6) ⚠
- AmE[2] "Dawn brought coffee for all the audience." → ...1793973442 (Nov6) ⚠
- RP[0..2] → ...1793973440/441/442 (Nov6) ⚠
- mnemonic.audioAmE="" and audioRP="" (both empty). NB isolated AmE/RP are Jul9 (...1783636161/162).

**er-nurse-ame** — updatedAt 2026-11-06T14:12 — ALL 6 ⚠ (marginal: audio Nov6 14:04, card touched ~15 min later)
- AmE[0] "The nurse works early every Thursday." → ...1793973464 (Nov6) ⚠
- AmE[1] "Her first concern was learning perfect words." → ...1793973465 (Nov6) ⚠
- AmE[2] "Birds prefer to perch on sturdy ferns." → ...1793973466 (Nov6) ⚠
- RP[0..2] → ...1793973464/466/467 (Nov6) ⚠
- mnemonic.audioAmE="" and audioRP="" (both empty). isolated AmE/RP Jul9.

**schwar-letter-ame** — updatedAt 2026-11-06T16:44 — ALL 6 ⚠ (same-day ~2.8h)
- AmE[0] "The customer ordered another burger for dinner." → ...1793973410 (Nov6) ⚠
- AmE[1] "Her father and mother prefer butter over margarine." → ...1793973412 (Nov6) ⚠
- AmE[2] "The weather reporter covered the thunderstorm faster than ever." → ...1793973413 (Nov6) ⚠
- RP[0..2] → ...1793973411/413/414 (Nov6) ⚠
- mnemonic.audioAmE="" and audioRP="" (both empty). generic mnemonic audio Jul13 (...1783929426).

**u-goose-ame** — updatedAt 2026-11-06T14:12 — ALL 6 ⚠ (marginal ~15 min)
- AmE[0] "The soup is too cool to eat right now." → ...1793973444 (Nov6) ⚠
- AmE[1] "She wore new boots to school today." → ...1793973445 (Nov6) ⚠
- AmE[2] "Choose a smooth route through the woods at noon." → ...1793973446 (Nov6) ⚠
- RP[0..2] → ...1793973445/446/447 (Nov6) ⚠
- mnemonic.audioAmE="" and audioRP="" (both empty). isolated AmE/RP Jul9.

## Totals
- (a) shared AmE/RP file: **0** (examples 0, mnemonic 0, isolated 0)
- (b) filename words not in text: **0** (all slot names generic)
- (c) example slots with updatedAt > audio epoch: **~60 slots across 12 cards**
  - Full-card (all 6): u-foot, epsilon-dress-ame, ah-palm-ame, oh-thought-ame, er-nurse-ame, schwar-letter-ame, u-goose-ame (7 cards)
  - AmE-only (3): e-dress, o-lot, a-palm, o-thought (4 cards)
  - RP partial (2): i-fleece (RP[1],RP[2])
  - Clean on (c): i-kit, ae-trap, ah-strut, schwa, u-goose (examples regenerated Dec3, after updatedAt)
  - N/A: er-nurse (no example sentences)
- Of the (c) ⚠ slots, the 4 "-ame" + oh-thought-ame cards and er-nurse-ame carry Nov-6 audio generated only minutes–hours before the same-day `updatedAt` (likely one bulk Nov-6 regen+save), so those are low-risk. The genuinely old audio (July) under a later edit sits in: u-foot RP[0-2], e-dress AmE, o-lot AmE, a-palm AmE, o-thought AmE, i-fleece RP[1-2], epsilon-dress-ame (all), ah-palm-ame (all) — these are the strongest stale-audio candidates.

## Caveat
Without a card text-edit history, (c) cannot distinguish a real text edit from a metadata-only `updatedAt` bump. Ground truth of "which audio was generated for which text" lives in `voice_regen_log` / `voice_regen_backups` (not queried here, out of the requested scope) — query those if you need to confirm a true text/audio mismatch before regenerating.

## Side observations (not in requested checks)
- Empty `mnemonic.audioAmE` on: e-dress, o-lot, a-palm, o-thought (RP-only mnemonic audio present).
- Empty BOTH `mnemonic.audioAmE` and `mnemonic.audioRP` on all 6 "-ame" variant cards (epsilon-dress-ame, ah-palm-ame, oh-thought-ame, er-nurse-ame, schwar-letter-ame, u-goose-ame) — they rely on the generic `mnemonic.audio` field instead.
- er-nurse has zero example sentences and zero example audio while published.
