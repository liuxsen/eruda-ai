export const MAX_SELECTOR_LENGTH = 512
export const MAX_MATCH_PREVIEW = 8
export const DEFAULT_ANCESTOR_DEPTH = 5
export const DEFAULT_CHILD_LIMIT = 8

/** Computed properties useful for layout / safe-area / overlay debugging. */
export const LAYOUT_COMPUTED_KEYS = [
  'color',
  'backgroundColor',
  'fontSize',
  'fontWeight',
  'fontFamily',
  'lineHeight',
  'display',
  'position',
  'top',
  'right',
  'bottom',
  'left',
  'width',
  'height',
  'minWidth',
  'minHeight',
  'maxWidth',
  'maxHeight',
  'padding',
  'paddingTop',
  'paddingBottom',
  'margin',
  'marginTop',
  'marginBottom',
  'boxSizing',
  'border',
  'borderRadius',
  'overflow',
  'overflowX',
  'overflowY',
  'zIndex',
  'flex',
  'flexDirection',
  'flexGrow',
  'flexShrink',
  'alignItems',
  'justifyContent',
  'alignSelf',
  'gap',
  'transform',
  'visibility',
  'opacity',
  'pointerEvents',
  'touchAction',
  'webkitOverflowScrolling',
] as const

export interface InspectSelectorOptions {
  index?: number
  ancestorDepth?: number
  childLimit?: number
}

export interface InspectNodeBrief {
  tag: string
  id?: string
  className: string
}

export interface InspectSelectorResult {
  page: {
    url: string
    viewport: { width: number; height: number }
    devicePixelRatio: number
  }
  selector: string
  matchCount: number
  index: number
  matchesPreview: Array<InspectNodeBrief & { index: number }>
  element: null | {
    tag: string
    id?: string
    className: string
    role: string | null
    textPreview: string
    rect: {
      x: number
      y: number
      width: number
      height: number
      top: number
      left: number
      bottom: number
      right: number
    }
    computed: Record<string, string>
    ancestors: InspectNodeBrief[]
    children: InspectNodeBrief[]
    /** Elements hit-tested at target center (top = frontmost). */
    stackAtCenter: Array<InspectNodeBrief & { index: number }>
  }
}

export function normalizeSelector(selector: string): string {
  const s = selector.trim()
  if (!s) throw new Error('selector required')
  if (s.length > MAX_SELECTOR_LENGTH) {
    throw new Error(`selector exceeds ${MAX_SELECTOR_LENGTH} characters`)
  }
  return s
}

export function normalizeMatchIndex(index: number, matchCount: number): number {
  if (!Number.isFinite(index) || index < 0) throw new Error('index must be a non-negative integer')
  if (matchCount === 0) return 0
  if (index >= matchCount) {
    throw new Error(`index ${index} out of range (matchCount ${matchCount})`)
  }
  return index
}

function briefEl(el: Element): InspectNodeBrief {
  const htmlEl = el as HTMLElement
  return {
    tag: el.tagName.toLowerCase(),
    id: el.id || undefined,
    className: typeof htmlEl.className === 'string' ? htmlEl.className.slice(0, 200) : '',
  }
}

function pickComputed(style: CSSStyleDeclaration): Record<string, string> {
  const out: Record<string, string> = {}
  for (const key of LAYOUT_COMPUTED_KEYS) {
    const val = style[key as keyof CSSStyleDeclaration]
    out[key] = typeof val === 'string' ? val : String(val ?? '')
  }
  return out
}

export function inspectSelector(
  selector: string,
  options: InspectSelectorOptions = {},
): InspectSelectorResult {
  if (typeof document === 'undefined') {
    throw new Error('inspect_selector requires a browser document')
  }

  const sel = normalizeSelector(selector)
  const index = options.index ?? 0
  const ancestorDepth = options.ancestorDepth ?? DEFAULT_ANCESTOR_DEPTH
  const childLimit = options.childLimit ?? DEFAULT_CHILD_LIMIT

  let matches: Element[]
  try {
    matches = Array.from(document.querySelectorAll(sel))
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    throw new Error(`invalid selector: ${msg}`)
  }

  const matchCount = matches.length
  const page = {
    url: location.href,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    devicePixelRatio: window.devicePixelRatio,
  }

  const matchesPreview = matches.slice(0, MAX_MATCH_PREVIEW).map((el, i) => ({
    index: i,
    ...briefEl(el),
  }))

  if (matchCount === 0) {
    return {
      page,
      selector: sel,
      matchCount: 0,
      index: 0,
      matchesPreview: [],
      element: null,
    }
  }

  const picked = normalizeMatchIndex(index, matchCount)
  const el = matches[picked]!
  const htmlEl = el as HTMLElement
  const rect = el.getBoundingClientRect()
  const style = getComputedStyle(el)

  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2
  const stackAtCenter = document.elementsFromPoint(cx, cy).slice(0, 8).map((node, i) => ({
    index: i,
    ...briefEl(node),
  }))

  const ancestors: InspectNodeBrief[] = []
  let parent = el.parentElement
  while (parent && ancestors.length < ancestorDepth) {
    ancestors.push(briefEl(parent))
    parent = parent.parentElement
  }

  const children = Array.from(el.children).slice(0, childLimit).map(briefEl)

  const text =
    (htmlEl.innerText ?? htmlEl.textContent ?? '').replace(/\s+/g, ' ').trim()

  return {
    page,
    selector: sel,
    matchCount,
    index: picked,
    matchesPreview,
    element: {
      tag: el.tagName.toLowerCase(),
      id: el.id || undefined,
      className: typeof htmlEl.className === 'string' ? htmlEl.className.slice(0, 200) : '',
      role: el.getAttribute('role'),
      textPreview: text.slice(0, 160),
      rect: {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        top: rect.top,
        left: rect.left,
        bottom: rect.bottom,
        right: rect.right,
      },
      computed: pickComputed(style),
      ancestors,
      children,
      stackAtCenter,
    },
  }
}
