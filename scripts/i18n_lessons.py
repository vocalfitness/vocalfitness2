"""One-off dev script: make lesson files bilingual (IT/EN) with an LLM. Usage: python i18n_lessons.py <file> [context files...]"""
import asyncio
import os
import re
import sys

from dotenv import load_dotenv
from emergentintegrations.llm.chat import LlmChat, UserMessage

load_dotenv('/app/backend/.env')

RULES = """You convert React/JS source files of an Italian phonetics lesson site into bilingual Italian/English files.
Helpers (already exist) in src/lib/lessonI18n.jsx: `useT()` returns T(it, en); `useL()` returns L(v) which returns v.it/v.en if v is an {it, en} object, else v unchanged.
Rules:
1. Every user-visible Italian string (JSX text, labels, titles, aria-label, placeholder, captions inside SVG <text>, toast text, page meta title) must become bilingual. Keep the Italian text EXACTLY as is; write a natural, accurate British-English translation using standard phonetics terminology (e.g. 'occlusiva'→'plosive', 'sonora'→'voiced', 'sorda'→'voiceless', 'luogo di articolazione'→'place of articulation', 'modo'→'manner', 'trapezoide'→'trapezium/vowel chart', 'arrotondata'→'rounded', 'dittongo'→'diphthong').
2. Inside React components: add `const T = useT();` (and/or `const L = useL();`) at the top of each component that needs it, and wrap strings: T('testo', 'text'). For JSX text with nested elements, split into several T() calls or use a ternary on a `en` boolean via T(<>..</>, <>..</>).
3. Module-level constants/data (arrays/objects outside components): convert each user-visible string field into an object { it: '...', en: '...' }. Do NOT translate IPA symbols, example English words (key words like 'pen', 'water'), drills of English words, ids, testids, CSS classes, URLs.
4. If a module-level helper returns or uses those fields, keep it working; consumers must call L(field) when rendering.
5. If CONTEXT files are given, they show data modules ALREADY converted: any field that is an {it,en} object there must be rendered with L(...) in this file.
6. Never change logic, data-testid values, ids, imports of other modules (add only the import of useT/useL from the correct relative path to src/lib/lessonI18n), exports or component names. Keep formatting style.
7. Output ONLY the complete new file content, no markdown fences, no explanations."""


async def main():
    path = sys.argv[1]
    ctx = ''.join(f"\n\n=== CONTEXT (already converted) {p} ===\n{open(p).read()}" for p in sys.argv[2:])
    rel = os.path.relpath('/app/frontend/src/lib/lessonI18n', os.environ.get('FRAG_DIR') or os.path.dirname(path))
    src = open(path).read()
    frag = os.environ.get('FRAG')
    if frag:
        src = f"(NOTE: this is a FRAGMENT of {frag}; output only the converted fragment. " + ("Add the helper import at the end of the imports." if os.environ.get('FRAG_IMPORTS') else "Do NOT add any import: useT/useL are already imported in the full file.") + ")\n" + src
    chat = LlmChat(api_key=os.environ['EMERGENT_LLM_KEY'], session_id=f'i18n-{os.path.basename(path)}', system_message=RULES) \
        .with_model('anthropic', 'claude-sonnet-4-5-20250929')
    out = await chat.send_message(UserMessage(text=f"Relative import path for helpers from this file: '{rel}'.{ctx}\n\n=== FILE TO CONVERT: {path} ===\n{src}"))
    out = re.sub(r'^```[a-z]*\n|\n```\s*$', '', out.strip())
    open(path + '.i18n', 'w').write(out + '\n')
    print(path, len(src), '->', len(out))


asyncio.run(main())
