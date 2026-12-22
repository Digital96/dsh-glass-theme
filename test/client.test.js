import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const SOURCE_ID = manifest.name
const tokenNames = [
  '--dsw-alias-bg-base',
  '--dsw-alias-bg-layer-1',
  '--dsw-alias-bg-layer-2',
  '--dsw-alias-bg-overlay',
  '--dsw-alias-border-l1',
  '--dsw-alias-border-l2',
  '--dsw-alias-brand-primary',
  '--dsw-alias-label-primary',
  '--dsw-alias-label-secondary',
  '--dsw-alias-state-error-primary',
  '--dsw-alias-state-idle-primary',
  '--dsw-alias-state-success-primary',
  '--dsw-alias-state-warn-primary',
  '--dsw-specific-sidebar-fill',
]

function contrastRatio(foreground, background) {
  const luminance = (hex) => {
    const channels = [1, 3, 5]
      .map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
      .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
  }
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

function createHarness(initialScheme = 'light') {
  let moduleDefinition
  let listener
  let effectCleanup
  let removed = false
  let overrideCount = 0
  let disposalCount = 0
  let sequence = 0
  const layers = new Map()
  const style = {
    id: '',
    textContent: '',
    disabled: true,
    remove() { removed = true },
  }

  const compose = (colorScheme) => {
    const tokens = {}
    for (const layer of [...layers.values()].sort((left, right) => left.sequence - right.sequence)) {
      for (const [name, pair] of Object.entries(layer.tokens)) tokens[name] = pair[colorScheme]
    }
    return tokens
  }

  let snapshot = {
    preference: initialScheme,
    active: { id: initialScheme, colorScheme: initialScheme, tokens: {} },
    themes: [],
    revision: 0,
  }

  const publish = () => {
    snapshot = {
      ...snapshot,
      active: { ...snapshot.active, tokens: compose(snapshot.active.colorScheme) },
      revision: snapshot.revision + 1,
    }
    listener?.(snapshot)
  }

  const theme = {
    getTheme: () => snapshot,
    overrideTokens(source, tokens) {
      overrideCount += 1
      const layer = { sequence: sequence++, source, tokens }
      layers.set(source, layer)
      publish()
      return () => {
        if (layers.get(source) !== layer) return
        layers.delete(source)
        disposalCount += 1
        publish()
      }
    },
  }

  const ctx = {
    theme,
    effect(callback) {
      effectCleanup = callback()
    },
    on(name, callback) {
      assert.equal(name, 'theme/change')
      listener = callback
      return () => {
        if (listener === callback) listener = undefined
      }
    },
  }

  const window = {
    __ModuleLoader__: {
      load(definition) { moduleDefinition = definition },
    },
  }
  const document = {
    head: { appendChild(element) { assert.equal(element, style) } },
    createElement(name) {
      assert.equal(name, 'style')
      return style
    },
  }
  vm.runInNewContext(source, { window, document })
  const api = moduleDefinition.factory()
  assert.deepEqual([...api.inject], ['theme'])
  api.apply(ctx)

  return {
    style,
    layers,
    overrideCount: () => overrideCount,
    disposalCount: () => disposalCount,
    snapshot: () => snapshot,
    cleanup: () => effectCleanup(),
    removed: () => removed,
    listener: () => listener,
    override: (name) => layers.get(SOURCE_ID)?.tokens[name],
    activate(id, preference = id) {
      const colorScheme = id === 'dark' ? 'dark' : 'light'
      snapshot = {
        ...snapshot,
        preference,
        active: { id, colorScheme, tokens: compose(colorScheme) },
      }
      listener?.(snapshot)
    },
    adopt(preference, resolvedId = preference === 'dark' ? 'dark' : 'light') {
      this.activate(resolvedId, preference)
    },
  }
}

test('layers both palettes instead of registering a non-persisted theme preference', () => {
  assert.deepEqual(manifest.dsh.client.inject, ['@deepseek-ai/dsh-client-ui-theme'])

  const light = createHarness('light')
  assert.equal(light.overrideCount(), 1, 'the synchronous theme/change echo must not add a second layer')
  assert.equal(light.style.id, 'dsh-glass-theme')
  assert.equal(light.style.disabled, false)
  assert.equal(light.layers.size, 1)

  const layer = light.layers.get(SOURCE_ID)
  assert.doesNotThrow(() => assert.ok(layer))
  assert.deepEqual(Object.keys(layer.tokens).sort(), [...tokenNames].sort())
  for (const [name, pair] of Object.entries(layer.tokens)) {
    assert.deepEqual(Object.keys(pair).sort(), ['dark', 'light'], name)
    assert.equal(typeof pair.light, 'string', name)
    assert.equal(typeof pair.dark, 'string', name)
  }
  assert.equal(layer.tokens['--dsw-alias-bg-base'].light, 'rgba(231, 237, 245, 0.78)')
  assert.equal(layer.tokens['--dsw-alias-bg-base'].dark, 'rgba(12, 18, 28, 0.82)')
  assert.match(light.style.textContent, /backdrop-filter: var\(--dsh-liquid-glass-blur\)/)
  assert.match(light.style.textContent, /prefers-reduced-transparency/)
  assert.match(light.style.textContent, /body:has\(\.dsh-bloom-overlay\)/)

  const dark = createHarness('dark')
  assert.equal(dark.style.disabled, false)
  assert.equal(dark.layers.size, 1)
  assert.equal(dark.override('--dsw-alias-bg-base').light, 'rgba(231, 237, 245, 0.78)')
  assert.equal(dark.override('--dsw-alias-bg-base').dark, 'rgba(12, 18, 28, 0.82)')
})

test('keeps the glass layer through settings adoption and color-scheme changes', () => {
  const harness = createHarness('light')
  assert.equal(harness.overrideCount(), 1)

  // Switching the session model saves the default model and makes the settings
  // mirror reload; ThemeRuntime then adopts the durable built-in preference.
  harness.adopt('system', 'light')
  assert.equal(harness.overrideCount(), 1)
  assert.equal(harness.layers.size, 1)
  assert.equal(harness.style.disabled, false)

  harness.activate('dark', 'system')
  assert.equal(harness.overrideCount(), 1)
  assert.equal(harness.layers.size, 1)
  assert.equal(harness.style.disabled, false)
  assert.equal(harness.snapshot().active.tokens['--dsw-alias-bg-base'], 'rgba(12, 18, 28, 0.82)')

  harness.adopt('light')
  assert.equal(harness.overrideCount(), 1)
  assert.equal(harness.style.disabled, false)
  assert.equal(harness.snapshot().active.tokens['--dsw-alias-bg-base'], 'rgba(231, 237, 245, 0.78)')
})

test('steps aside for another custom theme and restores when a built-in theme returns', () => {
  const harness = createHarness('light')
  assert.equal(harness.overrideCount(), 1)

  harness.activate('other-theme', 'other-theme')
  assert.equal(harness.style.disabled, true)
  assert.equal(harness.layers.size, 0)
  assert.equal(harness.overrideCount(), 1)
  assert.equal(harness.disposalCount(), 1)

  harness.activate('light')
  assert.equal(harness.style.disabled, false)
  assert.equal(harness.layers.size, 1)
  assert.equal(harness.overrideCount(), 2)
})

test('cleanup removes the layer and the style element', () => {
  const harness = createHarness('dark')
  assert.equal(harness.layers.size, 1)

  harness.cleanup()
  assert.equal(harness.layers.size, 0)
  assert.equal(harness.disposalCount(), 1)
  assert.equal(harness.removed(), true)
  assert.equal(harness.listener(), undefined)
})

test('keeps text accents readable and honors reduced transparency with Bloom', () => {
  for (const colorScheme of ['light', 'dark']) {
    const harness = createHarness(colorScheme)
    const background = colorScheme === 'light' ? '#e7edf5' : '#0c121c'
    for (const token of [
      '--dsw-alias-label-primary',
      '--dsw-alias-label-secondary',
      '--dsw-alias-brand-primary',
      '--dsw-alias-state-error-primary',
      '--dsw-alias-state-idle-primary',
      '--dsw-alias-state-success-primary',
      '--dsw-alias-state-warn-primary',
    ]) {
      const foreground = harness.override(token)[colorScheme]
      assert.ok(contrastRatio(foreground, background) >= 4.5, `${colorScheme} ${token}`)
      if (colorScheme === 'light') {
        assert.ok(contrastRatio(foreground, '#f2f3f9') >= 4.5, `${colorScheme} glass ${token}`)
      }
    }

    const reducedTransparency = harness.style.textContent
      .split('@media (prefers-reduced-transparency: reduce)')[1]
      .split('@media (prefers-contrast: more)')[0]
    assert.match(reducedTransparency, /body:has\(\.dsh-bloom-overlay\)/)
    assert.match(reducedTransparency, /backdrop-filter: none/)
    assert.match(reducedTransparency, /\bpre\b/)
    assert.doesNotMatch(harness.style.textContent, /blur\(14px\)/)
    assert.match(harness.style.textContent, /@media \(forced-colors: active\)/)
    assert.match(harness.style.textContent, /:focus-within/)
  }
})

test('does not turn arbitrary page headers into glass cards', () => {
  const harness = createHarness('light')
  assert.match(harness.style.textContent, /header\[class\*="_header"\]/)
  assert.doesNotMatch(harness.style.textContent, /header\[class\]/)
})

test('flushes the center column corner that shows through the glass seam', () => {
  const harness = createHarness('light')
  assert.match(
    harness.style.textContent,
    /div\[class\*="_centerCol"\]\s*\{[^}]*border-top-left-radius:\s*0 !important/,
  )
  assert.doesNotMatch(harness.style.textContent, /div\[class\*="_centerCol"\]\s*\{[^}]*border-top-left-radius:\s*[1-9][0-9]*px/)
})

test('unifies the header, content field and native chrome strip', () => {
  const harness = createHarness('light')
  assert.match(
    harness.style.textContent,
    /body header\[class\*="_header"\]\[class\*="_header"\]\s*\{[^}]*background:\s*transparent !important/,
  )
  assert.match(
    harness.style.textContent,
    /div\[class\*="_root"\]:has\(header\[class\*="_header"\]\)\s*\{[^}]*linear-gradient\(90deg/,
  )
  assert.match(
    harness.style.textContent,
    /div\[class\*="_frame"\]:has\(div\[class\*="_centerCol"\]\)::before\s*\{[^}]*height:\s*40px[^}]*light-dark\(#e5ecf5/,
  )
  assert.doesNotMatch(harness.style.textContent, /body header\[class\*="_header"\]\s*\{[^}]*background:\s*transparent/)
})

test('gives the page field a slow flowing aurora', () => {
  const harness = createHarness('light')
  assert.match(
    harness.style.textContent,
    /div\[class\*="_frame"\]:has\(div\[class\*="_composer"\]\)\s*\{[^}]*background-image:[^}]*rgba\(14, 165, 233, 0\.24\)/,
  )
  assert.match(
    harness.style.textContent,
    /div\[class\*="_root"\]:has\(div\[class\*="_mainPanel"\]\)\s*\{[^}]*background-image:[^}]*rgba\(14, 165, 233, 0\.24\)/,
  )
  assert.match(harness.style.textContent, /@keyframes dsh-content-flow/)
  assert.match(harness.style.textContent, /animation:\s*dsh-content-flow 44s/)
})

test('adds a moving ambient field and a specular popover sweep', () => {
  const harness = createHarness('light')
  assert.match(harness.style.textContent, /body:not\(:has\(\.dsh-bloom-overlay\)\)::before/)
  assert.match(harness.style.textContent, /dsh-liquid-drift/)
  assert.match(harness.style.textContent, /dsh-liquid-sweep/)
  assert.match(harness.style.textContent, /--dsh-liquid-glass-tint-a/)
  assert.match(harness.style.textContent, /prefers-reduced-motion: reduce/)
  assert.match(harness.style.textContent, /\[role="menu"\], \[role="listbox"\]/)
})

test('gives a focused composer a glass edge instead of a solid brand ring', () => {
  const harness = createHarness('light')
  assert.match(
    harness.style.textContent,
    /:is\(\s*div\[class\*="_composer"\] div\[class\*="_card"\],\s*\[data-composer-seat\] div\[class\*="_card"\]\s*\):focus-within\s*\{[^}]*outline:\s*1px solid light-dark/,
  )
  assert.match(harness.style.textContent, /:focus-within\s*\{[^}]*0 0 0 4px light-dark/)
})

test('never puts a backdrop filter on the host of a fixed-position popover', () => {
  const css = createHarness('light').style.textContent
  assert.match(
    css,
    /:is\(\[role="dialog"\], \[role="menu"\], \[role="listbox"\]\)\s*\{\s*isolation:\s*isolate !important;[^}]*backdrop-filter:\s*none !important/,
  )
  assert.match(
    css,
    /:is\(\[role="dialog"\], \[role="menu"\], \[role="listbox"\]\)::before\s*\{[^}]*backdrop-filter:\s*var\(--dsh-liquid-glass-blur\) !important/,
  )
  const blurred = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter((match) => /backdrop-filter:\s*var\(--dsh-liquid-glass-blur\) !important/.test(match[2]))
  assert.ok(blurred.length > 0, 'expected at least one surface to keep the glass blur')
  for (const [, selector] of blurred) {
    if (/\[role="(?:dialog|menu|listbox)"\]/.test(selector)) {
      assert.match(selector.trimEnd(), /::before$/, `popover blur belongs on ::before, not ${selector.trim()}`)
    }
  }
})
