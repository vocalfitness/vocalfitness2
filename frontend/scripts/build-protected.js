/* Builds premium lesson pages into standalone bundles served (gated) by the backend.
   Run: yarn build:protected  — output: /app/backend/protected_bundles/<resource-id>.js */
const path = require('path');
const esbuild = require('esbuild');

const SRC = path.resolve(__dirname, '../src');
const OUT = path.resolve(__dirname, '../../backend/protected_bundles');
const ENTRIES = {
  'lesson-vowels': 'protected/lessons/VowelTourPage.jsx',
  'lesson-consonants': 'protected/lessons/ConsonantTourPage.jsx',
  'lesson-connected-speech': 'protected/lessons/ConnectedSpeechPage.jsx',
};
// Modules shared with the host app (same React / router / language context instance).
const SHARED = { react: 'react', 'react/jsx-runtime': 'react/jsx-runtime', 'react-router-dom': 'react-router-dom' };

const sharedPlugin = {
  name: 'vf-shared',
  setup(b) {
    b.onResolve({ filter: /^(react|react\/jsx-runtime|react-router-dom)$/ }, (a) => ({ path: SHARED[a.path], namespace: 'vf-shared' }));
    b.onResolve({ filter: /context\/LanguageContext$/ }, () => ({ path: 'LanguageContext', namespace: 'vf-shared' }));
    b.onResolve({ filter: /(lib\/lessonI18n|hooks\/usePageMeta)$/ }, (a) => {
      const base = path.join(SRC, a.path.replace(/^(\.\.\/)+/, ''));
      return { path: ['.js', '.jsx'].map((x) => base + x).find((f) => require('fs').existsSync(f)) };
    });
    b.onLoad({ filter: /.*/, namespace: 'vf-shared' }, (a) => ({ contents: `module.exports = window.__VF_SHARED[${JSON.stringify(a.path)}];`, loader: 'js' }));
  },
};

(async () => {
  for (const [id, entry] of Object.entries(ENTRIES)) {
    await esbuild.build({
      entryPoints: [path.resolve(__dirname, '..', entry)],
      bundle: true, minify: true, format: 'iife', target: 'es2018',
      jsx: 'automatic', loader: { '.js': 'jsx' },
      globalName: '__vfBundle',
      footer: { js: `window.__VF_BUNDLES=window.__VF_BUNDLES||{};window.__VF_BUNDLES[${JSON.stringify(id)}]=__vfBundle.default;` },
      outfile: path.join(OUT, `${id}.js`),
      plugins: [sharedPlugin],
      logLevel: 'warning',
    });
    console.log(`built ${id}`);
  }
})().catch((e) => { console.error(e); process.exit(1); });
