import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  // Required for GitHub Pages project site
  base: '/ambika-store/',

  plugins: [
    react(),
    tailwindcss(),

    // Copies src/assets into both dist/src/assets and dist/assets
    // so unbundled image paths still resolve after build.
    {
      name: 'copy-unbundled-src-assets',
      apply: 'build',
      closeBundle(error?: Error): void {
        if (error) return;

        const distDir = path.resolve(__dirname, 'dist');
        const srcAssets = path.resolve(__dirname, 'src/assets');

        if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
          fs.cpSync(srcAssets, path.resolve(distDir, 'src/assets'), {
            recursive: true,
            force: true,
          });
          fs.cpSync(srcAssets, path.resolve(distDir, 'assets'), {
            recursive: true,
            force: true,
          });
        }
      },
    },
  ],

  optimizeDeps: {
    include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
  },

  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },

  server: {
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
});
