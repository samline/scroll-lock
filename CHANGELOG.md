# Changelog

All notable changes to this package. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [semver](https://semver.org/).

## [1.3.1] - 2026-12-21

### Fixed

- Resolve CommonJS imports to CommonJS declarations in TypeScript node16 and node18 modes.

## [1.3.0] - 2026-11-25

### Added

- Lock individual scroll containers with `target` or `data-scroll-lock-target`. Each panel keeps its own lock count, scrollbar gutter and scroll position.
- Query or reset a panel by passing its element or selector to `isScrollLocked`, `getScrollLockState` or `resetScrollLock`.
- Live and copyable inbox and two-panel editor examples.

## [1.2.0] - 2026-11-25

Tagged on GitHub but not published to npm; its changes reached npm with 1.3.0.

### Added

- `allowScroll` and `data-scroll-lock-allow` restrict scroll gestures to selected regions while locking the page. Explicit policies follow the active layer and restore the previous layer on release.
- A checkout example with two scrollable columns, an input and a separately mounted country picker.

## [1.1.0] - 2026-11-25

Tagged on GitHub but not published to npm; its changes reached npm with 1.3.0.

### Added

- `lockScroll({ signal })` releases its lock on abort. `createScrollLock({ signal })` destroys its controller on abort.
- `getScrollLockState()` returns a snapshot with `locked` and the active lock `count`, in JavaScript modules and on `window.ScrollLock`.
- Live and copyable vanilla examples for view cleanup and animated overlay dismissal.

## [1.0.0] - 2026-11-18

### Added

- First release, the successor of the archived `disable-scroll.js`. The engine comes from `@samline/drawer` 6.0.1.
- `lockScroll(options)` locks the page and returns an idempotent release. Locks nest: the page unlocks after the last release, in any order.
- `createScrollLock(options)` returns `{ lock, unlock, toggle, isLocked, destroy }`, one lock per component.
- `scrollLock(target, options)` locks while an element is open (`open` on `<dialog>` and `<details>`, `:popover-open` on popovers, no `hidden` or `aria-hidden="true"` otherwise, or a custom `isOpen`), and returns `{ refresh, isLocked, destroy }`. `autoScrollLock(options)` watches every `[data-scroll-lock]`, including elements added later.
- `isScrollLocked()` and `resetScrollLock()`.
- Options `mode` (`auto`, `overflow`, `ios`), `reserveGap` and `positionFixed` (`never`, `safari`, `always`), and the attributes `data-scroll-lock-mode`, `data-scroll-lock-gap` and `data-scroll-lock-position-fixed`. `data-scroll-lock="false"` turns an element off.
- `data-scroll-lock-state` on `<html>` (`locked`) and on watched elements (`locked` or `unlocked`), and the `--scroll-lock-gap` custom property.
- The Mobile Safari workaround and the `position: fixed` body pin, adapted from vaul (MIT) and React Spectrum (Apache-2.0); their notices are in `LICENSE.md`.
- `window.ScrollLock` browser global with `lock()`, `unlock()`, `auto()` and `data-manual`.

[1.3.0]: https://github.com/samline/scroll-lock/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/samline/scroll-lock/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/samline/scroll-lock/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/samline/scroll-lock/releases/tag/v1.0.0
