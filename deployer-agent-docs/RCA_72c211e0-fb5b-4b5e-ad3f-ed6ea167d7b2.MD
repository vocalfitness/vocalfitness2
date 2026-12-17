# phoneme_cards audio compliance audit (READ-ONLY)
DB: vocalfitness-revamp-test_database | collection: phoneme_cards | published=true: 18 of 52 | run 72c211e0

## Rules applied
- AmE compliant = Steve Dapper US (6GbJjwgR) with ts >= 1796860800 (2026-12-10 00:00 UTC). Steve ts 1797500xxx/1797502xxx = 2026-12-16/17 compliant; Steve ts 1796316xxx = 2026-12-03 NON-compliant (multilingual_v2 era).
- RP compliant = George (JBFqnCBs), any ts.
- Voices: 6GbJjwgR=Steve US, JBFqnCBs=George, mIrm7gNC=old Italian clone, wBXNqKUA=Adam, onwK4e9Z=Daniel.
- Uploaded files (customer-assets/.wav): NONE in any in-scope field -> 'to verify' list EMPTY. Adam wBXNqKUA only in out-of-scope wordExample.url (ae-trap, er-nurse-ame, oh-thought-ame).

## Studio / redo
- No studio.clips entries on any card -> ZERO clips in state 'redo'.
- studio.clips={} (present empty): u-foot,i-fleece,i-kit,e-dress,ae-trap,ah-strut,o-lot,schwa,a-palm,er-nurse,o-thought,u-goose (12).
- studio absent: epsilon-dress-ame, ah-palm-ame, er-nurse-ame, oh-thought-ame, schwar-letter-ame, u-goose-ame (6).

## Per-card NC counts (AmE/RP), voice cause
u-foot (U): AmE voices Steve-post x2, Steve-pre x13; RP George x24 Daniel x7. NC AmE=13(Steve-pre) RP=7(Daniel) TOTAL=20
i-fleece (i:): AmE Steve-pre x35; RP George x27 Daniel x3. NC 35/3 =38
i-kit (I): AmE Steve-pre x16; RP George x26 Daniel x4. NC 16/4 =20
e-dress (e): AmE Italian x14; RP George x28 Daniel x1 Italian x1. NC 14/2 =16
ae-trap (ae): AmE Steve-pre x15; RP George x26 Daniel x4. NC 15/4 =19
ah-strut (^): AmE Steve-pre x16; RP George x30. NC 16/0 =16
o-lot (open-o short): AmE Italian x15; RP George x21 Daniel x6 Italian x3. NC 15/9 =24
schwa: AmE Steve-pre x35; RP George x24 Daniel x6. NC 35/6 =41
a-palm (A:): AmE Italian x34; RP George x18 Daniel x12. NC 34/12 =46
er-nurse (3:): AmE Italian x31; RP George x29 Italian x1. NC 31/1 =32
o-thought (O:): AmE Italian x33; RP George x26 Daniel x4. NC 33/4 =37
u-goose (u:): AmE Steve-pre x34; RP George x29 Daniel x1. NC 34/1 =35
epsilon-dress-ame: AmE Italian x34; RP Italian x34. NC 34/34 =68
ah-palm-ame: Italian/Italian 34/34 =68
er-nurse-ame: Italian/Italian 34/34 =68
oh-thought-ame: Italian/Italian 34/34 =68
schwar-letter-ame: Italian/Italian 34/34 =68
u-goose-ame: Italian/Italian 34/34 =68

## Empty-dialect fallback
RP-empty-while-AmE-set: 0 (none across all cards).
AmE-empty-while-RP-set (public AmE falls back to RP): 124 total:
 u-foot 20(words#10-29), i-kit 19(#11-29), e-dress 21(mnemonic+#10-29), ae-trap 20(#10-29), ah-strut 19(#11-29), o-lot 20(mnemonic+19 words), a-palm 1(mnemonic), er-nurse 1(mnemonic), o-thought 2(mnemonic+#19), u-goose 1(#22).
er-nurse: audio.AmE.examples AND audio.RP.examples both empty [].
6 -ame cards: mnemonic.audioAmE/audioRP both empty (legacy mnemonic.audio present).

## GLOBAL TOTALS
Cards audited: 18. Non-compliant clips: 752.
 AmE NC = 495 => Steve pre-Dec-10 (multilingual_v2) 164; Italian clone 331.
 RP NC = 257 => Daniel(onwK4e9Z) 48; Italian clone(mIrm7gNC) 209.
 6 -ame cards are 100% old Italian clone both dialects (408 of 752 NC).
 Uploaded/'to verify': 0. redo studio clips: 0.

## FULL DETAIL u-foot (U)
isolated AmE: u-foot_isolated_AmE_6GbJjwgR_1797502242.mp3 Steve 2026-12-17 COMPLIANT
isolated RP:  u-foot_isolated_RP_JBFqnCBs_1797500736.mp3 George COMPLIANT
examples AmE: example_AmE_1_6GbJjwgR_1797500748 Steve 12-17 COMPLIANT; example-1-AmE_6GbJjwgR_1796316210 Steve 12-03 NON-COMPLIANT; example-2-AmE_6GbJjwgR_1796316211 Steve 12-03 NON-COMPLIANT
examples RP: example_RP_1/2/3_JBFqnCBs_1783448282/283/284 George COMPLIANT
mnemonic AmE: mnemonic-AmE_6GbJjwgR_1796316211 Steve 12-03 NON-COMPLIANT
mnemonic RP:  mnemonic-RP_JBFqnCBs_1796316212 George COMPLIANT
mnemonic legacy audio: mnemonic_6GbJjwgR_1797502251 Steve-post (dialect-less legacy)
commonWords audioAmE idx0-9 (set): word-0..9-AmE_6GbJjwgR_1796316212-216 ALL Steve 12-03 NON-COMPLIANT (10). idx10-29 = "" empty (20 fallback).
commonWords audioRP (all 30 set): George x23 COMPLIANT; Daniel x7 NON-COMPLIANT = security(onwK4e9Z_1783637453), european(1783637466), europe(1783637468), tour(1783637470), insurance(1783637473), yours(1783637494), ensure(1783637499).
commonWords legacy audio (30): Steve 6GbJjwgR_1797502262..338 post-cutoff (dialect-less legacy).
u-foot NC total = 20 (13 AmE Steve-pre + 7 RP Daniel). studio={} clips. AmE-empty/RP-set=20.
