import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import en from './src/lib/legal/en.json';
import bn from './src/lib/legal/bn.json';
import { enforceLegalBuild } from './scripts/lib/legal-build.mjs';

export default defineConfig({
  plugins: [{
    name: 'legal-release-check',
    apply: 'build',
    enforce: 'pre',
    buildStart() {
      enforceLegalBuild({ en, bn }, process.env);
    }
  }, sveltekit()]
});
