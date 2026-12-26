import { expect, test } from './fixtures'

test('two copies of the package release in any order', async ({ load }) => {
  const page = await load('<main style="height: 3000px">Page</main>', 'scroll-lock')
  await page.evaluate(() => {
    ;(window as any).first = (window as any).ScrollLock
  })
  await page.addScriptTag({
    path: new URL('../../dist/browser/scroll-lock.global.js', import.meta.url).pathname,
  })
  const result = await page.evaluate(() => {
    const { first, ScrollLock: second } = window as any
    const overflow = () => getComputedStyle(document.documentElement).overflowY
    const a = first.lockScroll()
    const b = second.lockScroll()
    const states = [first !== second, overflow()]
    a()
    states.push(overflow(), first.isScrollLocked())
    b()
    return [...states, overflow(), first.isScrollLocked()]
  })
  expect(result).toEqual([true, 'hidden', 'hidden', true, 'visible', false])
})

for (const [where, css] of [
  ['body', 'body { overflow-x: hidden }'],
  ['html', 'html { overflow-x: hidden }'],
  ['both', 'html, body { overflow-x: hidden }'],
] as const) {
  test(`keeps a sticky header with overflow-x: hidden on ${where}`, async ({ load }) => {
    const page = await load(
      `<style>
        ${css}
        header { position: sticky; top: 0; height: 40px; background: #ccc }
      </style>
      <header>Header</header>
      <main style="height: 3000px">Page</main>`,
      'scroll-lock'
    )
    const top = () =>
      page.evaluate(() => Math.round(document.querySelector('header')!.getBoundingClientRect().top))
    const scrollY = () => page.evaluate(() => Math.round(window.scrollY))
    await page.evaluate(() => window.scrollTo(0, 1000))
    await expect.poll(scrollY).toBe(1000)
    const before = await top()

    await page.evaluate(() => {
      ;(window as any).release = (window as any).ScrollLock.lockScroll()
    })
    expect(await top()).toBe(before)
    await page.mouse.move(200, 200)
    await page.mouse.wheel(0, 600)
    await page.waitForTimeout(300)
    expect(await scrollY()).toBe(1000)

    await page.evaluate(() => (window as any).release())
    expect(await top()).toBe(before)
    expect(await scrollY()).toBe(1000)
  })
}

for (const css of [
  'html { contain: paint }',
  'body { contain: layout }',
  'html { container-type: inline-size }',
  'body { container-type: inline-size }',
]) {
  test(`locks a page with body { overflow-x: hidden } and ${css}`, async ({ load }) => {
    const page = await load(
      `<style>body { overflow-x: hidden } ${css}</style><main style="height: 3000px">Page</main>`,
      'scroll-lock'
    )
    await page.evaluate(() => {
      ;(window as any).release = (window as any).ScrollLock.lockScroll()
    })
    await page.mouse.move(200, 200)
    await page.mouse.wheel(0, 600)
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)

    await page.evaluate(() => (window as any).release())
    await page.mouse.wheel(0, 300)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  })
}

// The iOS workaround and the pin both move the window to 0.
const plain = { mode: 'ios', positionFixed: 'never' }
const pinned = { mode: 'ios', positionFixed: 'always' }
const pinOnly = { mode: 'overflow', positionFixed: 'always' }
for (const [name, locks] of [
  ['plain, then pinned', [plain, pinned]],
  ['pinned, then plain', [pinned, plain]],
  ['pin alone, then plain', [pinOnly, plain]],
  ['plain, then pin alone', [plain, pinOnly]],
  ['plain, pinned, plain', [plain, pinned, plain]],
] as const) {
  for (const order of ['first', 'last']) {
    test(`keeps the page still with ${name}, releasing the ${order} lock first`, async ({
      load,
    }) => {
      const page = await load(
        '<main id="content" style="height: 3000px">Page</main>',
        'scroll-lock'
      )
      const result = await page.evaluate(
        async ({ locks, order }) => {
          const { lockScroll } = (window as any).ScrollLock
          // Two frames: the workaround reacts to `scroll` events.
          const settle = () =>
            new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
          const top = () =>
            Math.round(document.getElementById('content')!.getBoundingClientRect().top)
          window.scrollTo(0, 1000)
          const tops = []
          const releases = []
          for (const options of locks) {
            releases.push(lockScroll(options))
            await settle()
            tops.push(top())
          }
          if (order === 'last') releases.reverse()
          for (const release of releases) {
            release()
            await settle()
            tops.push(top())
          }
          return { tops, scrollY: Math.round(window.scrollY), style: document.body.style.cssText }
        },
        { locks, order }
      )
      expect(result).toEqual({
        tops: Array(locks.length * 2).fill(-1000),
        scrollY: 1000,
        // The fixture's own inline style.
        style: 'margin: 0px;',
      })
    })
  }
}
