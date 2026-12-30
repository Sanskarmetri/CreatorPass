import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const alias = {
  '@ext': path.join(rootDir, 'src'),
  '@': path.resolve(rootDir, '../web/src'),
};

rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });

// 1. Build React UI entry points (popup.html, onboarding.html, dashboard.html)
await build({
  configFile: false,
  root: rootDir,
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: { alias },
  build: {
    outDir: distDir,
    emptyOutDir: false,
    rollupOptions: {
      input: {
        popup: path.join(rootDir, 'popup.html'),
        onboarding: path.join(rootDir, 'onboarding.html'),
        dashboard: path.join(rootDir, 'dashboard.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) {
            return 'vendor-charts';
          }
          if (id.includes('node_modules/react')) {
            return 'vendor-react';
          }
        },
      },
    },
  },
});

// 2. Build MV3 Background Service Worker as a self-contained ES module
await build({
  configFile: false,
  root: rootDir,
  resolve: { alias },
  build: {
    outDir: distDir,
    emptyOutDir: false,
    lib: {
      entry: path.join(rootDir, 'src/background/index.ts'),
      formats: ['es'],
      fileName: () => 'background.js',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});

// 3. Build MV3 Content Script as a self-contained IIFE (content scripts cannot use ESM imports)
await build({
  configFile: false,
  root: rootDir,
  resolve: { alias },
  build: {
    outDir: distDir,
    emptyOutDir: false,
    lib: {
      entry: path.join(rootDir, 'src/content/index.ts'),
      name: 'CreatorPassContentTracker',
      formats: ['iife'],
      fileName: () => 'content.js',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});

// 4. Copy public assets (manifest.json and icons) into dist/
cpSync(path.join(rootDir, 'public'), distDir, { recursive: true });
console.log('Built Chrome MV3 extension into', distDir);
