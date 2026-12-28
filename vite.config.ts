import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('.', import.meta.url));

/** PR previews set VITE_PREVIEW=1: isolated database, no service worker. */
const isPreview = process.env.VITE_PREVIEW === '1';
/** Shown in Settings, to tell which build a phone is running. */
const version = `${new Date().toISOString().slice(0, 10)} ${(process.env.GITHUB_SHA ?? 'local').slice(0, 7)}`;
const outDir = process.env.BUILD_OUT_DIR ?? 'dist';

/** Publishes docs/design/concept.html at design/concept.html beside the app. */
function designConcept(): Plugin {
  return {
    name: 'design-concept',
    apply: 'build',
    closeBundle() {
      mkdirSync(resolve(root, outDir, 'design'), { recursive: true });
      copyFileSync(
        resolve(root, 'docs/design/concept.html'),
        resolve(root, outDir, 'design/concept.html'),
      );
    },
  };
}

/** Marks the page with the kind of build it came from, for tests and bug reports. */
function buildMarker(): Plugin {
  return {
    name: 'build-marker',
    transformIndexHtml: (html) =>
      html.replace('<html ', `<html data-build="${isPreview ? 'preview' : 'production'}" `),
  };
}

export default defineConfig({
  // Relative URLs, so the same build works under any sub-path.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: { alias: { '@': resolve(root, 'src') } },
  build: {
    outDir,
    target: 'es2022',
    // Each file has to stay below 2 MB, or the service worker leaves it out and nothing works
    // offline. What seldom changes is also kept on the phone when the rest is updated.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'crops', test: /src[\\/]data[\\/]crops[\\/]/ },
            { name: 'vendor', test: /node_modules/ },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      disable: isPreview,
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'Allotment Planner',
        short_name: 'Allotment',
        description: 'Plan and run your allotment plot.',
        lang: 'en-GB',
        // No `id`: './' would resolve to the origin root. The default is start_url, our own path.
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#F8F4E9',
        theme_color: '#F8F4E9',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Only Latin subsets are needed offline; the rest load on demand.
        globIgnores: ['design/**', '**/*-{vietnamese,cyrillic,cyrillic-ext,greek}-*.woff2'],
        // All of the app has to be on the phone. A file over the limit would be left out, so the build
        // fails instead. The usual 2 MiB is too little for one with the whole crop library in it.
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
        // Previews and the concept page live under our scope but are not this app.
        navigateFallbackDenylist: [/\/pr-preview\//, /\/design\//],
        cleanupOutdatedCaches: true,
      },
    }),
    designConcept(),
    buildMarker(),
  ],
  test: {
    projects: [
      {
        // These know nothing of a page (docs/03-architecture.md), and to set one up for each of the
        // files took longer than most of the tests.
        extends: true,
        test: {
          name: 'logic',
          environment: 'node',
          include: ['src/{domain,data}/**/*.test.{ts,tsx}', '{scripts,server}/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'screens',
          environment: 'happy-dom',
          setupFiles: ['src/test/setup.ts'],
          include: ['src/**/*.test.{ts,tsx}'],
          exclude: ['src/{domain,data}/**'],
        },
      },
    ],
  },
});
