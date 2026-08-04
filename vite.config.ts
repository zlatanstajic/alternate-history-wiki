import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const VIRTUAL_MODULE_ID = 'virtual:timelines-data';
const RESOLVED_MODULE_ID = '\0' + VIRTUAL_MODULE_ID;

function timelinesPlugin() {
  return {
    name: 'timelines-data',
    resolveId(id: string) {
      if (id === VIRTUAL_MODULE_ID) {
        return RESOLVED_MODULE_ID;
      }
    },
    load(id: string) {
      if (id === RESOLVED_MODULE_ID) {
        // Dynamically import and execute loadTimelines
        const { loadTimelines, buildPeopleIndex, buildTagIndex } = require('./src/lib/loadTimelines.ts');
        const { loadPeopleBios, attachBios } = require('./src/lib/peopleBios.ts');
        const en = loadTimelines(join(ROOT, 'data', 'timelines', 'en'), 'en');
        const sr = loadTimelines(join(ROOT, 'data', 'timelines', 'sr'), 'sr');
        const people = attachBios(
          buildPeopleIndex(en.timelines),
          loadPeopleBios(join(ROOT, 'data', 'people', 'en'))
        );
        const enTags = buildTagIndex(en.timelines, 'en');
        const srTags = buildTagIndex(sr.timelines, 'sr');

        // Escape < in JSON to prevent breaking inline <script> tags
        const j = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');

        return `
          export const timelines = ${j(en.timelines)};
          export const index = ${j(en.index)};
          export const people = ${j(people)};
          export const tags = ${j(enTags)};
          export const timelinesByLang = { en: timelines, sr: ${j(sr.timelines)} };
          export const indexByLang = { en: index, sr: ${j(sr.index)} };
          export const tagsByLang = { en: tags, sr: ${j(srTags)} };
        `;
      }
    },
  };
}

export default defineConfig({
  plugins: [timelinesPlugin(), react()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/[name].js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name].[ext]'
      }
    }
  },
  server: {
    port: 5173
  }
});
