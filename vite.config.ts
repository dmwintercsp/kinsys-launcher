import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({mode}) => {
  const android = mode === 'android';
  return {
    base: android ? './' : '/',
    build: { outDir: android ? 'dist-android' : 'dist' },
    plugins: [
      android && {
        name: 'android-local-page',
        // The desktop source-export panel contains the old Compose generator.
        // It is unreachable in HOME mode and must stay out of the APK.
        resolveId(id) {
          if (id === './components/KotlinSourcePanel') return '\0desktop-export';
        },
        load(id) {
          if (id === '\0desktop-export') return 'export const KotlinSourcePanel = () => null;';
        },
        transformIndexHtml: {
          order: 'pre',
          handler(html) {
            return html.replace('<html lang="en">', '<html lang="en" data-native>')
              .replace(/<script>[\s\S]*?<\/script>/, '')
              .replace(/<link\s+[^>]*fonts\.(?:googleapis|gstatic)[^>]*>/g, '')
              .replace('</head>', '<link rel="stylesheet" href="/src/android-fonts.css" /></head>');
          },
        },
      },
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, android ? 'dist-android' : 'dist');
          if (android) {
            const licenses = path.join(distDir, 'licenses');
            fs.mkdirSync(licenses, {recursive: true});
            for (const family of fs.readdirSync(path.resolve(import.meta.dirname, 'node_modules/@fontsource'))) {
              fs.copyFileSync(path.resolve(import.meta.dirname, 'node_modules/@fontsource', family, 'LICENSE'),
                path.join(licenses, family + '.txt'));
            }
          }
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
