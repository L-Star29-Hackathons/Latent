// Plain static servers cannot transform TSX. Keep the current lesson when opening the build.
const build = new URL('./dist/index.html', location.href)
build.search = location.search
build.hash = location.hash
const root = document.getElementById('root')
root.textContent = 'Opening Latent…'
try {
  const response = await fetch(build, { method: 'HEAD', cache: 'no-store' })
  if (!response.ok) throw new Error('Build unavailable')
  location.replace(build)
} catch {
  root.textContent =
    'Latent could not open dist/index.html. In the Latent folder, run pnpm install --frozen-lockfile and pnpm build, then refresh this page.'
}
