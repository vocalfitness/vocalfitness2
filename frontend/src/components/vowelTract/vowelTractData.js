// Vowel tract data shared by the vowel lesson and the phoneme cards.
// x = backness (0 front → 100 back), y = openness (0 close → 100 open), round 0–1, bunch 0–1 (AmE r-colouring).
export const POS = {
  'iː': [8, 8], 'ɪ': [24, 22], e: [22, 44], 'æ': [26, 82], 'ʌ': [66, 62], 'ɐ': [52, 78],
  'ɑː': [82, 90], 'ɒ': [85, 86], 'ɔː': [88, 40], 'ʊ': [72, 24], 'uː': [90, 10],
  'ɜː': [50, 46], 'ə': [52, 46], a: [40, 88],
  i: [8, 8], u: [90, 12], 'ɛ': [22, 58], 'ɑ': [80, 90], 'ɔ': [88, 62],
  o: [88, 42], 'ɝ': [56, 40], 'ɚ': [56, 50], r: [60, 34],
};
// RP lesson points: STRUT keeps the /ʌ/ symbol but sits at its RP [ɐ] position.
export const POS_RP = { ...POS, 'ʌ': POS['ɐ'] };
const ROUND = { 'ɒ': 0.6, 'ɔː': 0.9, 'ʊ': 0.6, 'uː': 1, u: 1, 'ɔ': 0.8, o: 0.85, 'ɝ': 0.35, 'ɚ': 0.3, r: 0.3 };
const BUNCH = { 'ɝ': 1, 'ɚ': 0.8, r: 1 };

export const REST = { x: 55, y: 60, round: 0, bunch: 0 };
export const target = (ipa) => {
  const [x, y] = POS[ipa];
  return { x, y, round: ROUND[ipa] || 0, bunch: BUNCH[ipa] || 0, ipa };
};

// Elements per card and dialect: one element = monophthong, two = glide (diphthong or vowel + /r/).
export const CARD_TRACT = {
  'i-fleece': { RP: ['iː'], AmE: ['i'] }, 'i-kit': { RP: ['ɪ'], AmE: ['ɪ'] }, 'e-dress': { RP: ['e'], AmE: ['ɛ'] },
  'ae-trap': { RP: ['æ'], AmE: ['æ'] }, 'ah-strut': { RP: ['ɐ'], AmE: ['ʌ'] }, 'o-lot': { RP: ['ɒ'], AmE: ['ɑ'] },
  'a-palm': { RP: ['ɑː'], AmE: ['ɑ'] }, 'o-thought': { RP: ['ɔː'], AmE: ['ɔ'] }, 'u-foot': { RP: ['ʊ'], AmE: ['ʊ'] },
  'u-goose': { RP: ['uː'], AmE: ['u'] }, 'er-nurse': { RP: ['ɜː'], AmE: ['ɝ'] }, schwa: { RP: ['ə'], AmE: ['ə'] },
  'ei-face': { RP: ['e', 'ɪ'], AmE: ['e', 'ɪ'] }, 'ai-price': { RP: ['a', 'ɪ'], AmE: ['a', 'ɪ'] },
  'oi-choice': { RP: ['ɔ', 'ɪ'], AmE: ['ɔ', 'ɪ'] }, 'ou-goat': { RP: ['ə', 'ʊ'], AmE: ['o', 'ʊ'] },
  'au-mouth': { RP: ['a', 'ʊ'], AmE: ['a', 'ʊ'] }, 'ie-near': { RP: ['ɪ', 'ə'], AmE: ['ɪ', 'r'] },
  'ee-square': { RP: ['e', 'ə'], AmE: ['ɛ', 'r'] }, 'ue-cure': { RP: ['ʊ', 'ə'], AmE: ['ʊ', 'r'] },
};

// Owner timings (s): rest 0.6 · to vowel 1.0 · hold 0.5 · back 0.8; glides hold 0.3 on the 1st element, 0.8 s glide.
export const timeline = (t) => {
  const k = [{ at: 0, s: REST }, { at: 0.6, s: REST }, { at: 1.6, s: t[0] }];
  if (t.length === 1) k.push({ at: 2.1, s: t[0] }, { at: 2.9, s: REST });
  else k.push({ at: 1.9, s: t[0] }, { at: 2.7, s: t[1] }, { at: 3.2, s: t[1] }, { at: 4.0, s: REST });
  return k;
};
