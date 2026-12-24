import { isBrowser, noop } from '@samline/internal'

import {
  GAP_PROPERTY,
  resolveMode,
  resolveOptions,
  usesPositionFixed,
} from '../core/scroll-lock.js'
import type { PlatformInfo, ScrollLockOptions } from '../core/scroll-lock.js'
import { chain, pinBody, preventScrollMobileSafari, setStyle } from './ios.js'
import { markLocked } from './state.js'

type Cleanup = () => void

/**
 * One page-level effect shared by every lock that needs it: applied by the
 * first, undone by the last.
 */
export interface Shared {
  count: number
  undo: Cleanup | null
}

export const shared = (): Shared => ({ count: 0, undo: null })

type PageEffects = Record<'state' | 'overflow' | 'ios' | 'fixed', Shared>

// Packages bundle their own copy of this module, and the CommonJS entries do
// not share chunks. The counters live on the document so every copy shares one
// owner count: otherwise releasing two copies out of order leaves the page
// locked for good. Published versions read this shape: change the key with it.
const KEY = Symbol.for('@samline/scroll-lock/page')

export const pageEffects = (): PageEffects => {
  const host = document as Document & { [KEY]?: PageEffects }
  return (host[KEY] ??= { state: shared(), overflow: shared(), ios: shared(), fixed: shared() })
}

export const acquire = (effect: Shared, apply: () => Cleanup): Cleanup => {
  if (effect.count++ === 0) effect.undo = apply()
  return () => {
    if (--effect.count > 0) return
    const undo = effect.undo
    effect.undo = null
    undo?.()
  }
}

const platform = (): PlatformInfo => ({
  userAgent: navigator.userAgent,
  platform: navigator.platform,
  maxTouchPoints: navigator.maxTouchPoints,
  standalone: typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches,
})

const pageWidth = (): number => document.documentElement.getBoundingClientRect().width

const isContained = (element: Element): boolean => {
  const { contain, containerType } = getComputedStyle(element)
  return (contain || 'none') !== 'none' || (containerType || 'normal') !== 'normal'
}

/** `width` is the page's width before anything was locked. */
const lockOverflow = (reserveGap: boolean, width: number): Cleanup => {
  const html = document.documentElement
  const body = document.body
  const padding = parseFloat(getComputedStyle(body).paddingRight) || 0
  // The viewport takes its overflow from <body> only while <html> is visible.
  // Hiding <html> then would turn a <body> with `overflow-x: hidden` (computed
  // `overflow-y: auto`) into a scroll container and unstick its sticky elements.
  // A <body> already hidden belongs to another lock: leave it alone.
  // Containment on either element also keeps the viewport from reading <body>.
  const bodyScrolls =
    getComputedStyle(html).overflowY === 'visible' &&
    /auto|scroll/.test(getComputedStyle(body).overflowY) &&
    !isContained(html) &&
    !isContained(body)
  const scroller = bodyScrolls ? body : html
  // Longhands: an inline `overflow-x` alone is not readable as `overflow`, so
  // removing the shorthand would lose it.
  const restoreX = setStyle(scroller, 'overflow-x', 'hidden')
  const restoreY = setStyle(scroller, 'overflow-y', 'hidden')
  // Compensate the width the page gains, not the scrollbar's: browsers with
  // overlay scrollbars ignore `scrollbar-gutter: stable`, so its CSS value
  // cannot tell whether the gutter stays.
  const gap = reserveGap ? Math.max(0, pageWidth() - width) : 0
  return chain(
    setStyle(html, GAP_PROPERTY, `${gap}px`),
    gap > 0 ? setStyle(body, 'padding-right', `${padding + gap}px`) : null,
    restoreY,
    restoreX
  )
}

// Every lock publishes a gap of 0; the overflow lock replaces it while held.
// The iOS workaround keeps the scrollbar, so it has nothing to compensate.
const lockState = (): Cleanup => {
  const html = document.documentElement
  return chain(setStyle(html, GAP_PROPERTY, '0px'), markLocked(html))
}

/**
 * Lock the page until the returned function is called. The same lock as
 * `lockScroll()`, without panels, allowed regions or `signal`.
 */
export const lockPage = (options: ScrollLockOptions = {}): Cleanup => {
  if (!isBrowser()) return noop
  const { mode, reserveGap, positionFixed } = resolveOptions(options)
  const info = platform()
  const effects = pageEffects()
  // Measured before the pin, which already removes the scrollbar.
  const width = pageWidth()

  // Pin first: the iOS workaround scrolls to the top, and the pin has to
  // capture the real position before that.
  const marked = acquire(effects.state, lockState)
  const pinned = usesPositionFixed(positionFixed, info) ? acquire(effects.fixed, pinBody) : null
  const locked =
    resolveMode(mode, info) === 'ios'
      ? acquire(effects.ios, preventScrollMobileSafari)
      : acquire(effects.overflow, () => lockOverflow(reserveGap, width))
  // Release in reverse: the iOS workaround scrolls back before the unpin.
  const undo = chain(locked, pinned, marked)
  let released = false
  return () => {
    if (released) return
    released = true
    undo()
  }
}
