import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const VIEWPORT_MARGIN = 8
const GAP = 4

interface PopoverProps {
  /** Element the popover hangs from; clicks on it don't count as "outside", so it can act as a toggle. */
  anchor: HTMLElement
  onClose: () => void
  children: ReactNode
  className?: string
}

export function Popover({ anchor, onClose, children, className = 'w-72' }: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null)
  // Callers usually pass an inline onClose; keep the listeners below from being re-attached every render.
  const onCloseRef = useRef(onClose)

  const position = useCallback(() => {
    const el = ref.current
    if (!el) return
    const rect = anchor.getBoundingClientRect()
    const { width, height } = el.getBoundingClientRect()
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight
    const fitsBelow = rect.bottom + GAP + height <= viewportHeight - VIEWPORT_MARGIN
    el.style.left = `${Math.max(VIEWPORT_MARGIN, Math.min(rect.left, window.innerWidth - width - VIEWPORT_MARGIN))}px`
    el.style.top = `${fitsBelow ? rect.bottom + GAP : Math.max(VIEWPORT_MARGIN, rect.top - GAP - height)}px`
  }, [anchor])

  useLayoutEffect(() => {
    onCloseRef.current = onClose
    position()
  })

  useEffect(() => {
    const close = () => onCloseRef.current()
    const isOutside = (target: EventTarget | null) => {
      const node = target as Node | null
      if (ref.current?.contains(node) || anchor.contains(node)) return false
      // Keep open while a ConfirmDialog / Modal (native <dialog>) is in use.
      if (node instanceof Element && node.closest('dialog')) return false
      return true
    }
    const onPointerDown = (event: PointerEvent) => {
      if (isOutside(event.target)) close()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (document.querySelector('dialog[open]')) return
      event.preventDefault()
      event.stopPropagation()
      close()
    }
    // Scrolls and resizes also happen on their own (on-screen keyboard opening, iOS scrolling the
    // focused input into view), so follow the anchor instead of closing — closing here made the
    // popover open and vanish right away on touch devices. Close only once the anchor is gone.
    const follow = () => {
      if (!anchor.isConnected) {
        close()
        return
      }
      const rect = anchor.getBoundingClientRect()
      if (rect.bottom < 0 || rect.top > window.innerHeight || (rect.width === 0 && rect.height === 0)) {
        close()
        return
      }
      position()
    }
    const onScroll = (event: Event) => {
      if (isOutside(event.target)) follow()
    }
    const viewport = window.visualViewport
    window.addEventListener('pointerdown', onPointerDown, true)
    // Capture so Escape closes the popover before a parent drawer handles it.
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', follow)
    viewport?.addEventListener('resize', follow)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', follow)
      viewport?.removeEventListener('resize', follow)
    }
  }, [anchor, position])

  return createPortal(
    <div
      ref={ref}
      className={`fixed top-0 left-0 z-[70] rounded-lg border border-zinc-700 bg-zinc-900 text-sm text-zinc-100 shadow-xl shadow-black/40 ${className}`}
    >
      {children}
    </div>,
    document.body,
  )
}
