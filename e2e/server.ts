import { preview } from 'vite'
export default async function start() {
  // Mirror the GitHub Pages project path so root-relative assets fail in tests.
  const app = await preview({ base: '/Latent/', preview: { host: '127.0.0.1', port: 0 } })
  process.env.LAB_URL = app.resolvedUrls!.local[0]
  return async () => {
    await app.close()
  }
}
