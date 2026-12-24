import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GAP_PROPERTY, getScrollLockState, isScrollLocked, resetScrollLock } from '../src/index.js'
import { lockPage } from '../src/page/index.js'
import { page, platform, reset } from './helpers.js'

const html = document.documentElement
const body = document.body

beforeEach(() => platform('windows'))

afterEach(() => {
  reset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.resetModules()
})

/** A second copy of the package, as another bundle on the page would carry. */
const otherCopy = async () => {
  vi.resetModules()
  return import('../src/index.js')
}

describe('lockPage', () => {
  it('locks like lockScroll and releases once', () => {
    page({ gap: 15 })
    const first = lockPage()
    const second = lockPage()
    expect(html.style.overflow).toBe('hidden')
    expect(body.style.paddingRight).toBe('15px')
    expect(getScrollLockState()).toEqual({ locked: true, count: 2 })

    first()
    first()
    expect(html.style.overflow).toBe('hidden')
    second()
    expect(html.style.overflow).toBe('')
    expect(body.style.paddingRight).toBe('')
    expect(isScrollLocked()).toBe(false)
  })
})

describe('several copies of the package', () => {
  it.each(['first', 'second'])('unlocks when the %s copy releases first', async order => {
    page({ gap: 15 })
    const other = await otherCopy()
    expect(other.lockScroll).not.toBe(lockPage)
    const releases = [lockPage(), other.lockScroll()]
    if (order === 'second') releases.reverse()

    expect(body.style.paddingRight).toBe('15px')
    expect(other.getScrollLockState().count).toBe(2)
    expect(getScrollLockState().count).toBe(2)

    releases[0]!()
    expect(html.style.overflow).toBe('hidden')
    expect(html.getAttribute('data-scroll-lock-state')).toBe('locked')
    releases[1]!()
    expect(html.style.overflow).toBe('')
    expect(body.style.paddingRight).toBe('')
    expect(html.style.getPropertyValue(GAP_PROPERTY)).toBe('')
    expect(html.hasAttribute('data-scroll-lock-state')).toBe(false)
  })

  it('shares the pin and the iOS workaround', async () => {
    platform('ios')
    const { state } = page({ y: 300 })
    const other = await otherCopy()
    const first = lockPage({ positionFixed: 'always' })
    const second = other.lockScroll({ positionFixed: 'always' })
    first()
    expect(body.style.position).toBe('fixed')
    expect(state.y).toBe(0)
    second()
    expect(body.style.position).toBe('')
    expect(state.y).toBe(300)
  })

  it('resets only the locks of its own copy', async () => {
    page()
    const other = await otherCopy()
    const release = other.lockScroll()
    resetScrollLock()
    expect(isScrollLocked()).toBe(true)
    release()
    expect(isScrollLocked()).toBe(false)
  })
})

describe('a <body> that gives the viewport its overflow', () => {
  // jsdom does not compute `overflow-y: auto` from `overflow-x: hidden`.
  const computed = (htmlY: string, bodyY: string) => {
    const original = window.getComputedStyle
    vi.spyOn(window, 'getComputedStyle').mockImplementation(element => {
      const style = original(element)
      const overflowY = element === html ? htmlY : element === body ? bodyY : style.overflowY
      return new Proxy(style, {
        get: (target, key) => (key === 'overflowY' ? overflowY : Reflect.get(target, key, target)),
      })
    })
  }

  it('locks <body> and restores it', () => {
    page({ gap: 15 })
    body.style.overflowX = 'hidden'
    computed('visible', 'auto')
    const release = lockPage()
    expect(body.style.overflow).toBe('hidden')
    expect(html.style.overflow).toBe('')
    expect(body.style.paddingRight).toBe('15px')
    release()
    expect(body.style.overflowX).toBe('hidden')
    expect(body.style.overflowY).toBe('')
    expect(body.style.paddingRight).toBe('')
  })

  it.each([
    ['<html> sets its own overflow', 'auto', 'auto'],
    ['another lock already hid <body>', 'visible', 'hidden'],
    ['<body> does not scroll', 'visible', 'visible'],
  ])('locks <html> when %s', (_, htmlY, bodyY) => {
    page()
    computed(htmlY, bodyY)
    const release = lockPage()
    expect(html.style.overflow).toBe('hidden')
    expect(body.style.overflow).toBe('')
    release()
    expect(html.style.overflow).toBe('')
  })
})
