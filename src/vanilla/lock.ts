import { isBrowser, noop } from '@samline/internal'

import { chain } from './ios.js'
import { acquire, lockPage, pageEffects, shared } from './page.js'
import type { Shared } from './page.js'
import { lockPanel, resolveLockTarget } from './panel.js'
import type { ScrollLockTarget } from './panel.js'
import { registerScrollRegions } from './regions.js'
import type { ScrollLockRegionOptions } from './regions.js'

type Cleanup = () => void

export interface ScrollLockScopeOptions extends ScrollLockRegionOptions {
  /** An independent scroll container. Omit to lock the page. */
  target?: ScrollLockTarget
}

export interface ScrollLockLifecycleOptions extends ScrollLockScopeOptions {
  /** Abort to release an individual lock or destroy its controller. */
  signal?: AbortSignal
}

const panels = new WeakMap<HTMLElement, Shared>()
/** Every held lock and its scope, in acquisition order. */
const holders = new Map<Cleanup, HTMLElement | undefined>()

const acquirePage = (options: ScrollLockRegionOptions): Cleanup => {
  const locked = lockPage(options)
  const regions = options.allowScroll
  return chain(regions === undefined ? null : registerScrollRegions(() => regions), locked)
}

const acquirePanel = (target: HTMLElement, options: ScrollLockScopeOptions): Cleanup => {
  let effect = panels.get(target)
  if (!effect) {
    effect = shared()
    panels.set(target, effect)
  }
  return acquire(effect, () => lockPanel(target, options.reserveGap ?? true))
}

const acquireScrollLock = (
  options: ScrollLockScopeOptions,
  target: HTMLElement | undefined,
  signal?: AbortSignal,
  onRelease?: Cleanup
): Cleanup => {
  const undo = target ? acquirePanel(target, options) : acquirePage(options)
  const release = (): void => {
    if (!holders.delete(release)) return
    signal?.removeEventListener('abort', release)
    chain(undo, onRelease)()
  }
  holders.set(release, target)
  if (signal?.aborted) release()
  else signal?.addEventListener('abort', release)
  return release
}

/** Lock the page or a panel until released or aborted. */
export const lockScroll = (options: ScrollLockLifecycleOptions = {}): Cleanup => {
  if (!isBrowser() || options.signal?.aborted) return noop
  const target = resolveLockTarget(options.target)
  return target === null || target?.isConnected === false
    ? noop
    : acquireScrollLock(options, target, options.signal)
}

const lockCount = (target?: ScrollLockTarget): number => {
  if (!isBrowser()) return 0
  if (target === undefined) return pageEffects().state.count
  const element = resolveLockTarget(target)
  return element ? (panels.get(element)?.count ?? 0) : 0
}

/** True while at least one lock is held for this scope. */
export const isScrollLocked = (target?: ScrollLockTarget): boolean => lockCount(target) > 0

export interface ScrollLockState {
  readonly locked: boolean
  readonly count: number
}

/** Snapshot of currently held locks for the page or the requested panel. */
export const getScrollLockState = (target?: ScrollLockTarget): ScrollLockState => {
  const count = lockCount(target)
  return { locked: count > 0, count }
}

/**
 * Release every lock taken through this copy of the package at once, for
 * example after a client-side navigation left one behind. Locks from
 * `lockPage()` or another bundled copy stay. Controllers that held one report themselves unlocked.
 */
export const resetScrollLock = (target?: ScrollLockTarget): void => {
  if (target !== undefined && !isBrowser()) return
  const scope = target === undefined ? undefined : resolveLockTarget(target, document)
  if (scope === null) return
  for (const [release, lockedTarget] of Array.from(holders).reverse()) {
    if (scope === undefined || scope === lockedTarget) release()
  }
  for (const listener of Array.from(resetListeners)) listener()
}

const resetListeners = new Set<Cleanup>()

/** @internal Called after `resetScrollLock()`, so controllers can update. */
export const onReset = (listener: Cleanup): Cleanup => {
  resetListeners.add(listener)
  return () => resetListeners.delete(listener)
}

export interface ScrollLock {
  /** Take this controller's lock. Does nothing while it already holds it. */
  lock: () => void
  /** Release this controller's lock. Does nothing while it holds none. */
  unlock: () => void
  /** Lock when unlocked and the other way round, or force one with `force`. */
  toggle: (force?: boolean) => void
  /** True while this controller holds its lock. */
  isLocked: () => boolean
  /** Release the lock and stop. Safe to call more than once. */
  destroy: () => void
}

/**
 * A controller that holds at most one lock: call `lock()` and `unlock()` as
 * often as your modal opens and closes, and other controllers' locks are
 * never released by mistake.
 */
export const createScrollLock = (options: ScrollLockLifecycleOptions = {}): ScrollLock => {
  const { signal } = options
  let release: Cleanup | null = null
  let destroyed = signal?.aborted ?? false
  const active = !destroyed && isBrowser()
  const lock = () => {
    if (destroyed || release || !isBrowser()) return
    const target = resolveLockTarget(options.target)
    if (target === null || target?.isConnected === false) return
    release = acquireScrollLock(options, target, undefined, () => {
      release = null
    })
    if (destroyed) unlock()
  }
  const unlock = () => {
    release?.()
    release = null
  }
  const destroy = () => {
    if (destroyed) return
    destroyed = true
    signal?.removeEventListener('abort', destroy)
    unlock()
  }
  if (active) signal?.addEventListener('abort', destroy)

  return {
    lock,
    unlock,
    toggle: (force?: boolean) => ((force ?? !release) ? lock() : unlock()),
    isLocked: () => release !== null,
    destroy,
  }
}
