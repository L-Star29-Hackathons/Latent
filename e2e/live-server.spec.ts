import { expect, test } from '@playwright/test'

test('static entry under a workspace folder handles a missing build and preserves lesson links', async ({
  page,
}) => {
  const folder = new URL('workspace/Latent/', process.env.LAB_URL).href
  const url = folder + 'index.html?view=lab#edges'
  let built = false
  // Serve the raw launcher just as Live Server does, and use the preview server for built files.
  await page.route(folder + '**', (route) => {
    const path = route.request().url().slice(folder.length).split('?')[0]
    if (['index.html', 'scripts/live-server.js', 'public/latent.svg'].includes(path))
      return route.fulfill({ path })
    if (built && path.startsWith('dist/'))
      return route.continue({ url: new URL(path.slice(5), process.env.LAB_URL).href })
    return route.fulfill({ status: 404 })
  })
  await page.goto(url)
  await expect(page.locator('#root')).toContainText('pnpm build')
  built = true
  await page.reload({ waitUntil: 'commit' })
  await expect(page).toHaveURL(folder + 'dist/index.html?view=lab#edges')
  await expect(page.locator('h1')).toContainText('The Falling Edge')
  await expect(page.locator('.graph')).toBeVisible()
})
