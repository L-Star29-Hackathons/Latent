import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
const scheduler = createRequire(import.meta.resolve('react-dom')).resolve('scheduler/package.json')
const notices = [
  'react',
  'react-dom',
  'lucide-react',
  '@fontsource-variable/geist',
  '@fontsource/ibm-plex-mono',
].map((pkg) => [pkg, 'node_modules/' + pkg + '/LICENSE'])
notices.push(['scheduler', scheduler.replace(/package.json$/, 'LICENSE')])
const credits = notices.map(([name, path]) => name + '\n' + readFileSync(path, 'utf8')).join('\n\n')
writeFileSync('dist/licenses.txt', credits)
const files = [
  './',
  './index.html',
  './licenses.txt',
  './latent.svg',
  ...readdirSync('dist/assets').map((name) => './assets/' + name),
]
const hash = createHash('sha256')
for (const file of files.slice(1)) hash.update(readFileSync('dist/' + file))
const version = hash.digest('hex').slice(0, 16)
writeFileSync(
  'dist/sw.js',
  `
const prefix='latent-'+self.registration.scope+'-'
const key=prefix+'${version}'
const files=${JSON.stringify(files)}
self.addEventListener('install',event=>event.waitUntil(caches.open(key).then(c=>c.addAll(files))))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const old of await caches.keys())if(old.startsWith(prefix)&&old!==key)await caches.delete(old)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||!event.request.url.startsWith(self.registration.scope))return
 // Only the build's public, same-origin files are cached. Vite varies asset headers by Origin.
 event.respondWith(caches.open(key).then(async c=>(await c.match(event.request,{ignoreVary:true}))||fetch(event.request)))
})
`,
)
