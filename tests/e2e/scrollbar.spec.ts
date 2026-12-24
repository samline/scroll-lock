import { expect, test } from './fixtures'

// Playwright hides scrollbars in headless Chromium; the lock needs a real one.
test.use({
  launchOptions: async ({ browserName }, use) => {
    await use(browserName === 'chromium' ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {})
  },
})

for (const mode of ['overflow', 'ios']) {
  for (const gutter of ['auto', 'stable', 'stable both-edges']) {
    test(`mode ${mode} keeps the page in place with scrollbar-gutter: ${gutter}`, async ({
      load,
      browserName,
    }) => {
      test.skip(browserName === 'firefox', 'Firefox has no ::-webkit-scrollbar to force a width')
      const page = await load(
        `<style>
          html { scrollbar-gutter: ${gutter}; }
          ::-webkit-scrollbar { width: 15px; background: #ccc; }
        </style>
        <main id="content" style="height: 3000px">Page</main>`,
        'scroll-lock'
      )
      const content = page.locator('#content')
      // WebKit does not report the left gutter of both-edges to scripts, so
      // only the width can be kept there.
      const widthOnly = browserName === 'webkit' && gutter === 'stable both-edges'
      const box = async () => {
        const { x, width } = (await content.boundingBox())!
        return widthOnly ? { width } : { x, width }
      }
      const before = await box()
      // Guard against a vacuous pass: a scrollbar must take up space.
      expect(before.width).toBeLessThan(await page.evaluate(() => innerWidth))

      await page.evaluate(mode => {
        ;(window as any).release = (window as any).ScrollLock.lockScroll({ mode })
      }, mode)
      expect(await box()).toEqual(before)

      await page.evaluate(() => (window as any).release())
      expect(await box()).toEqual(before)
    })
  }
}

test('keeps the width when positionFixed pins the body', async ({ load, browserName }) => {
  test.skip(browserName === 'firefox', 'Firefox has no ::-webkit-scrollbar to force a width')
  const page = await load(
    `<style>::-webkit-scrollbar { width: 15px; background: #ccc; }</style>
    <main id="content" style="height: 3000px">Page</main>`,
    'scroll-lock'
  )
  const content = page.locator('#content')
  const before = await content.boundingBox()
  expect(before!.width).toBeLessThan(await page.evaluate(() => innerWidth))
  await page.evaluate(() => {
    ;(window as any).release = (window as any).ScrollLock.lockScroll({ positionFixed: 'always' })
  })
  expect(await content.boundingBox()).toEqual(before)
  await page.evaluate(() => (window as any).release())
  expect(await content.boundingBox()).toEqual(before)
})
