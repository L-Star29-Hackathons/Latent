import { preview } from 'vite'
export default async function start() {
  const app = await preview({ preview: { host: '127.0.0.1', port: 0 } })
  process.env.LAB_URL = app.resolvedUrls!.local[0]
  return async () => {
    await app.close()
  }
}
