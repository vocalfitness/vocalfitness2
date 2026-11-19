import EXAMPLES from './examples.json';

export { EXAMPLES };

export const FAMILIES = [
  { id: 'linking', t: { it: 'Collegamento', en: 'Linking' }, d: { it: 'Le parole si saldano: si aggiungono legami o suoni di transizione.', en: 'Words are joined: links or transition sounds are added.' } },
  { id: 'elision', t: { it: 'Elisione', en: 'Elision' }, d: { it: 'Un fonema previsto nella forma di citazione non viene realizzato.', en: 'A phoneme present in the citation form is not realised.' } },
  { id: 'assimilation', t: { it: 'Assimilazione', en: 'Assimilation' }, d: { it: 'Un suono prende tratti dal vicino: luogo, sonorità o fusione.', en: 'A sound takes on features of its neighbour: place, voicing or fusion.' } },
  { id: 'juncture', t: { it: 'Giunture consonantiche', en: 'Consonant junctures' }, d: { it: 'Cosa succede quando due consonanti si incontrano al confine di parola.', en: 'What happens when two consonants meet across a word boundary.' } },
  { id: 'reduction', t: { it: 'Riduzione', en: 'Reduction' }, d: { it: 'Le parole grammaticali non accentate passano alla forma debole.', en: 'Unstressed function words switch to their weak form.' } },
];

// rule: phonological environment in standard notation (A → B / X _ Y).
export const PHENOMENA = [
  {
    id: 'linking', family: 'linking', rule: 'C# V → .CV',
    t: { it: 'Catenazione (consonante + vocale)', en: 'Catenation (consonant + vowel)' },
    d: { it: "La consonante finale di una parola si lega alla vocale iniziale della parola seguente e viene risillabificata: diventa l'attacco della sillaba successiva. «an apple» si sillaba /ə.ˈnæpl̩/.", en: 'A word-final consonant links to the next word\'s initial vowel and is resyllabified as the onset of the following syllable: "an apple" is syllabified /ə.ˈnæpl̩/.' },
    why: { it: "L'inglese preferisce sillabe con attacco consonantico: spostare la consonante evita l'attacco vuoto.", en: 'English favours syllables with a consonant onset: moving the consonant avoids an empty onset.' },
    tip: { it: "L'italiano tende a staccare le parole con un piccolo colpo di glottide davanti alla vocale: eliminalo.", en: 'Italian speakers often insert a glottal catch before the vowel: remove it.' },
  },
  {
    id: 'linking-r', family: 'linking', rule: { it: 'ə, ɑː, ɔː, ɜː (+ <r> grafica) # V → r', en: 'ə, ɑː, ɔː, ɜː (+ spelt <r>) # V → r' },
    t: { it: '/r/ di collegamento', en: 'Linking /r/' },
    d: { it: "L'RP non è rotico: la <r> finale non si pronuncia davanti a consonante o pausa (for /fɔː/). Davanti a vocale invece la /r/ ricompare: for a /fər‿ə/.", en: 'RP is non-rhotic: final <r> is silent before a consonant or pause (for /fɔː/). Before a vowel the /r/ reappears: for a /fər‿ə/.' },
    why: { it: 'È la /r/ etimologica, presente nella grafia, che emerge solo quando segue una vocale.', en: 'It is the etymological /r/, present in the spelling, surfacing only before a vowel.' },
    tip: { it: "È un'approssimante postalveolare [ɹ], mai la vibrante italiana.", en: 'It is a post-alveolar approximant [ɹ], never a trill.' },
  },
  {
    id: 'intrusive-r', family: 'linking', rule: { it: 'ə, ɑː, ɔː, ɪə (senza <r> grafica) # V → r', en: 'ə, ɑː, ɔː, ɪə (no spelt <r>) # V → r' },
    t: { it: '/r/ intrusiva', en: 'Intrusive /r/' },
    d: { it: "Per analogia con la /r/ di collegamento, molti parlanti RP inseriscono una /r/ anche dove la grafia non ha <r>: law and order /ˈlɔːr‿ənd‿ˈɔːdə/, the media are /ˈmiːdiər‿ɑː/.", en: 'By analogy with linking /r/, many RP speakers insert /r/ where the spelling has no <r>: law and order /ˈlɔːr‿ənd‿ˈɔːdə/, the media are /ˈmiːdiər‿ɑː/.' },
    why: { it: "Dopo le vocali non alte la /r/ è la transizione più naturale per il sistema non rotico. È diffusissima, anche se a volte stigmatizzata nella lettura formale.", en: 'After non-high vowels /r/ is the most natural transition in a non-rhotic system. It is very common, though sometimes stigmatised in formal reading.' },
    tip: { it: 'Riconoscerla è fondamentale per capire i nativi; usarla è facoltativo.', en: 'Recognising it is essential for listening; using it is optional.' },
  },
  {
    id: 'glides', family: 'linking', rule: 'iː, eɪ, aɪ, ɔɪ # V → j  ·  uː, əʊ, aʊ # V → w',
    t: { it: 'Approssimanti di transizione /j/ e /w/', en: 'Linking glides /j/ and /w/' },
    d: { it: 'Tra due vocali si sente una semivocale di passaggio: /j/ dopo vocali anteriori o dittonghi che chiudono in /ɪ/ (he asked), /w/ dopo vocali posteriori arrotondate o dittonghi che chiudono in /ʊ/ (go away).', en: 'Between two vowels a transition glide is heard: /j/ after front vowels or diphthongs closing to /ɪ/ (he asked), /w/ after rounded back vowels or diphthongs closing to /ʊ/ (go away).' },
    why: { it: "Il glide nasce dalla posizione della lingua e delle labbra al termine della prima vocale: non è un suono aggiunto, è il passaggio.", en: 'The glide arises from the tongue and lip position at the end of the first vowel: it is the transition itself, not an added sound.' },
    tip: { it: 'Evita lo iato netto: scivola da una vocale all\'altra senza interruzione.', en: 'Avoid a sharp hiatus: glide from one vowel to the next without a break.' },
  },
  {
    id: 'elision-td', family: 'elision', rule: '/t, d/ → ∅ / C _ # C',
    t: { it: 'Elisione di /t/ e /d/', en: 'Elision of /t/ and /d/' },
    d: { it: "In un nesso di tre consonanti a cavallo del confine di parola, la /t/ o /d/ centrale tende a cadere: next week /neks ˈwiːk/, my friend Larry /ˈfren ˈlæri/. Non cade quando segue una vocale (next of kin).", en: 'In a three-consonant cluster across a word boundary, the middle /t/ or /d/ tends to drop: next week /neks ˈwiːk/, my friend Larry /ˈfren ˈlæri/. It does not drop before a vowel (next of kin).' },
    why: { it: "Semplificazione dei nessi: l'occlusiva alveolare tra due consonanti ha poca salienza acustica.", en: 'Cluster simplification: an alveolar plosive between two consonants has little acoustic salience.' },
    tip: { it: "Attenzione al senso: in «I can't stand it» la negazione resta chiara grazie alla vocale lunga /ɑː/ di can't.", en: 'Meaning is preserved: in "I can\'t stand it" the negative stays clear thanks to the long /ɑː/ of can\'t.' },
  },
  {
    id: 'elision-h', family: 'elision', rule: { it: '/h/ → ∅ in he, him, his, her, have (non accentati)', en: '/h/ → ∅ in unstressed he, him, his, her, have' },
    t: { it: 'Caduta della /h/ nelle forme deboli', en: 'H-dropping in weak forms' },
    d: { it: "Nei pronomi e ausiliari non accentati (he, him, his, her, have, has, had) la /h/ cade dopo una parola, specie se termina in consonante: tell him /ˈtel‿ɪm/. In inizio di frase o sotto accento la /h/ resta: Harold and Hannah.", en: 'In unstressed pronouns and auxiliaries (he, him, his, her, have, has, had) /h/ drops after another word, especially after a consonant: tell him /ˈtel‿ɪm/. At the start of an utterance or under stress /h/ is kept: Harold and Hannah.' },
    why: { it: 'È una caratteristica delle forme deboli, non una caduta libera: le parole lessicali conservano sempre la /h/.', en: 'It belongs to weak forms, not free dropping: content words always keep their /h/.' },
    tip: { it: 'Dopo la caduta, la consonante precedente si lega alla vocale (catenazione).', en: 'After the drop, the preceding consonant links to the vowel (catenation).' },
  },
  {
    id: 'assim-place', family: 'assimilation', rule: '/t d n/ → [p b m] / _ # {p b m}  ·  → [k ɡ ŋ] / _ # {k ɡ}',
    t: { it: 'Assimilazione regressiva di luogo', en: 'Regressive place assimilation' },
    d: { it: "Le alveolari /t d n/ a fine parola anticipano il luogo della consonante successiva: diventano bilabiali davanti a /p b m/ (ten pairs /tem ˈpeəz/, good boy /ɡʊb ˈbɔɪ/) e velari davanti a /k ɡ/ (ten cups /teŋ ˈkʌps/, red carpet /reɡ ˈkɑːpɪt/).", en: 'Word-final alveolars /t d n/ anticipate the place of the following consonant: they become bilabial before /p b m/ (ten pairs /tem ˈpeəz/, good boy /ɡʊb ˈbɔɪ/) and velar before /k ɡ/ (ten cups /teŋ ˈkʌps/, red carpet /reɡ ˈkɑːpɪt/).' },
    why: { it: "È regressiva perché il suono che segue modifica quello che precede. Le alveolari sono «deboli» nel luogo: cedono, mentre bilabiali e velari non cambiano.", en: 'It is regressive because the following sound changes the preceding one. Alveolars are "weak" in place: they yield, while bilabials and velars do not change.' },
    tip: { it: "L'italiano lo fa già dentro la parola (in + possibile = impossibile): estendilo al confine di parola.", en: 'Italian already does this word-internally (in + possibile = impossibile): extend it across word boundaries.' },
  },
  {
    id: 'coalescence', family: 'assimilation', rule: '/t d s z/ + /j/ → [tʃ dʒ ʃ ʒ]',
    t: { it: 'Assimilazione coalescente (yod)', en: 'Coalescent (yod) assimilation' },
    d: { it: "Un'alveolare seguita da /j/ si fonde con essa in un unico suono postalveolare: would you /ˈwʊdʒu/, don't you /ˈdəʊntʃu/, bless you /ˈbleʃu/, as usual /əˈʒuːʒuəl/.", en: 'An alveolar followed by /j/ fuses with it into a single post-alveolar sound: would you /ˈwʊdʒu/, don\'t you /ˈdəʊntʃu/, bless you /ˈbleʃu/, as usual /əˈʒuːʒuəl/.' },
    why: { it: 'È reciproca: nessuno dei due suoni resta, ne nasce un terzo con il luogo intermedio tra alveolare e palatale.', en: 'It is reciprocal: neither sound survives; a third one emerges with a place between alveolar and palatal.' },
    tip: { it: '/tʃ/ come la «c» di ciao, /dʒ/ come la «g» di gioco.', en: '/tʃ/ as in "church", /dʒ/ as in "judge".' },
  },
  {
    id: 'gemination', family: 'juncture', rule: 'C₁ # C₁ → [Cː]',
    t: { it: 'Consonanti identiche (geminazione)', en: 'Identical consonants (gemination)' },
    d: { it: "Quando una parola finisce e la successiva inizia con la stessa consonante, si produce un'unica articolazione prolungata: pet turtle [pe ˈtːɜːtl̩], social life [ˈsəʊʃə ˈlːaɪf]. Non si rilascia due volte.", en: 'When one word ends and the next begins with the same consonant, a single prolonged articulation is produced: pet turtle [pe ˈtːɜːtl̩], social life [ˈsəʊʃə ˈlːaɪf]. It is not released twice.' },
    why: { it: 'Per le occlusive la chiusura si tiene più a lungo e si rilascia una volta sola; per le continue il suono dura di più.', en: 'For plosives the closure is held longer and released once; for continuants the sound simply lasts longer.' },
    tip: { it: "È come il raddoppiamento italiano (fatto): sentirai una consonante lunga, non due.", en: 'Like Italian geminates (fatto): one long consonant, not two.' },
  },
  {
    id: 'unreleased', family: 'juncture', rule: '/p t k b d ɡ/ → [p̚ t̚ k̚ b̚ d̚ ɡ̚] / _ # C',
    t: { it: 'Occlusive senza rilascio udibile', en: 'Plosives with no audible release' },
    d: { it: "Un'occlusiva davanti a un'altra consonante perde lo scoppio udibile: la chiusura c'è, ma il rilascio avviene sotto la consonante successiva. a quick chat [ə ˈkwɪk̚ ˈtʃæt], sit down [ˈsɪt̚ ˈdaʊn].", en: 'A plosive before another consonant loses its audible burst: the closure is made, but the release is masked by the next consonant. a quick chat [ə ˈkwɪk̚ ˈtʃæt], sit down [ˈsɪt̚ ˈdaʊn].' },
    why: { it: "Il suono non sparisce: la sua presenza si percepisce dal breve silenzio e dalla transizione della vocale precedente.", en: 'The sound does not disappear: it is perceived through the short silence and the formant transition of the preceding vowel.' },
    tip: { it: 'Non aggiungere la vocale di appoggio tipica italiana (quick-a chat).', en: 'Do not add a supporting vowel (quick-a chat).' },
  },
  {
    id: 'weak-forms', family: 'reduction', rule: { it: 'parole grammaticali non accentate → forma debole (ə, n̩, …)', en: 'unstressed function words → weak form (ə, n̩, …)' },
    t: { it: 'Forme deboli e schwa', en: 'Weak forms and schwa' },
    d: { it: "Articoli, preposizioni, congiunzioni, ausiliari e pronomi non accentati hanno una forma debole, quasi sempre con /ə/: a /ə/, of /əv/, for /fə/, and /ən, n̩/, can /kən/. In have to la /v/ si desonorizza davanti a /t/: /ˈhæftə/.", en: 'Unstressed articles, prepositions, conjunctions, auxiliaries and pronouns have a weak form, usually with /ə/: a /ə/, of /əv/, for /fə/, and /ən, n̩/, can /kən/. In have to, /v/ devoices before /t/: /ˈhæftə/.' },
    why: { it: "L'inglese è a isocronia accentuale: le sillabe non accentate si comprimono tra un accento e l'altro, e la vocale si centralizza in /ə/.", en: 'English is stress-timed: unstressed syllables are compressed between stresses and their vowel centralises to /ə/.' },
    tip: { it: 'La forma forte si usa solo in fine frase, in contrasto o in citazione: «Yes, I can /kæn/».', en: 'The strong form is used only phrase-finally, for contrast or citation: "Yes, I can /kæn/".' },
  },
];

export const phenomenon = (id) => PHENOMENA.find((p) => p.id === id);
export const ruleText = (p, L) => (typeof p.rule === 'string' ? p.rule : L(p.rule));
export const gaps = (ex) => (Array.isArray(ex.at) ? ex.at : [ex.at]);
const CHARS = encodeURIComponent([...new Set(JSON.stringify([EXAMPLES, PHENOMENA, FAMILIES]) + ' abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,;:!?\'"()[]/«»—–·…→∅‿#_+<>{}%')].join('')).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29');
// Charis SIL subset built from the lesson's own text: covers U+031A (no audible release) on every OS.
export const IPA_FONT = `@import url('https://fonts.googleapis.com/css2?family=Charis+SIL:wght@400;700&text=${CHARS}');.ipa{font-family:'Charis SIL','Noto Sans','Doulos SIL','Gentium Plus','DejaVu Sans',sans-serif}`;
