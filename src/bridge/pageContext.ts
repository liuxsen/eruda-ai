import type { UpEvent } from '../protocol/index.js'

export function currentPageUrl(): string {
  if (typeof window === 'undefined') return ''
  return window.location.href
}

/** Attach the page URL active when the event was captured (for dashboard display). */
export function stampPageUrl(event: UpEvent): UpEvent {
  if (event.type === 'meta' || event.type === 'commandResult') return event
  const pageUrl = currentPageUrl()
  if (!pageUrl) return event
  if ('pageUrl' in event && event.pageUrl === pageUrl) return event
  return { ...event, pageUrl }
}