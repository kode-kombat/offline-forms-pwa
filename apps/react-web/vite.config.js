import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
function offlineShell() {
  let root;
  return {
    name: 'fieldnotes-offline-shell',
    configResolved(config) {
      root = config.root;
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const files = [
          '/',
          '/index.html',
          '/manifest.webmanifest',
          '/icon-192.png',
          '/icon-512.png',
          ...Object.keys(bundle)
            .filter((name) => name.startsWith('assets/'))
            .map((name) => '/' + name)
        ];
        const hash = createHash('sha256');
        for (const [name, file] of Object.entries(bundle).sort())
          hash.update(name).update(file.code || file.source || '');
        for (const name of ['manifest.webmanifest', 'icon-192.png', 'icon-512.png'])
          hash.update(fs.readFileSync(path.join(root, 'public', name)));
        const version =
          (process.env.SHELL_VERSION || 'build') +
          '-' +
          hash.digest('hex').slice(0, 16);
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: `const CACHE=${JSON.stringify('fieldnotes-shell-' + version)};const SHELL=${JSON.stringify(files)};
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('fieldnotes-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(url.origin!==location.origin||event.request.method!=='GET'||(url.pathname==='/api'||url.pathname.startsWith('/api/')))return;if(event.request.mode==='navigate')event.respondWith(fetch(event.request).catch(()=>caches.match('/')));else if(SHELL.includes(url.pathname))event.respondWith(caches.match(url.pathname).then(cached=>cached||fetch(event.request)));});`
        });
      }
    }
  };
}
export default defineConfig({
  plugins: [react(), offlineShell()],
  server: {
    proxy: { '/api': { target: 'http://127.0.0.1:54260', changeOrigin: false } }
  }
});
