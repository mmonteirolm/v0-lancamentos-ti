'use client'

import { useCallback, useEffect, useRef, useState, type PointerEvent, type KeyboardEvent, type RefObject } from 'react'

type ScrollMetrics = {
  scrollable: boolean
  thumbWidth: number
  thumbLeft: number
  valueNow: number
}

const MIN_THUMB_WIDTH = 64

export function TableHorizontalScrollbar({
  scrollRef,
  controlsId,
  label,
}: {
  scrollRef: RefObject<HTMLDivElement | null>
  controlsId: string
  label: string
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ startX: number; startScrollLeft: number; maxScroll: number; range: number } | null>(null)
  const [metrics, setMetrics] = useState<ScrollMetrics>({ scrollable: false, thumbWidth: 0, thumbLeft: 0, valueNow: 0 })

  const sync = useCallback(() => {
    const scroller = scrollRef.current
    const track = trackRef.current
    if (!scroller || !track) return

    const trackWidth = track.clientWidth
    const maxScroll = scroller.scrollWidth - scroller.clientWidth
    const scrollable = maxScroll > 1 && trackWidth > 0

    if (!scrollable) {
      setMetrics((previous) => previous.scrollable ? { scrollable: false, thumbWidth: 0, thumbLeft: 0, valueNow: 0 } : previous)
      return
    }

    const thumbWidth = Math.max(MIN_THUMB_WIDTH, Math.min(trackWidth, Math.round(trackWidth * (scroller.clientWidth / scroller.scrollWidth))))
    const maxThumbLeft = Math.max(0, trackWidth - thumbWidth)
    const thumbLeft = Math.round((scroller.scrollLeft / maxScroll) * maxThumbLeft)
    const valueNow = Math.round((scroller.scrollLeft / maxScroll) * 100)

    setMetrics((previous) =>
      previous.scrollable === scrollable && previous.thumbWidth === thumbWidth && previous.thumbLeft === thumbLeft && previous.valueNow === valueNow
        ? previous
        : { scrollable, thumbWidth, thumbLeft, valueNow },
    )
  }, [scrollRef])

  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return

    let frame = 0
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(sync)
    }

    schedule()
    scroller.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)

    const observer = new ResizeObserver(schedule)
    observer.observe(scroller)
    if (scroller.firstElementChild) observer.observe(scroller.firstElementChild)

    return () => {
      cancelAnimationFrame(frame)
      scroller.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      observer.disconnect()
    }
  }, [scrollRef, sync])

  function beginDrag(event: PointerEvent<HTMLDivElement>) {
    const scroller = scrollRef.current
    const track = trackRef.current
    if (!scroller || !track || !metrics.scrollable) return

    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      startX: event.clientX,
      startScrollLeft: scroller.scrollLeft,
      maxScroll: scroller.scrollWidth - scroller.clientWidth,
      range: Math.max(1, track.clientWidth - metrics.thumbWidth),
    }
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    const scroller = scrollRef.current
    if (!drag || !scroller) return

    const delta = event.clientX - drag.startX
    scroller.scrollLeft = drag.startScrollLeft + (delta / drag.range) * drag.maxScroll
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  function handleTrackPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    const scroller = scrollRef.current
    const track = trackRef.current
    if (!scroller || !track || !metrics.scrollable) return

    const rect = track.getBoundingClientRect()
    const maxScroll = scroller.scrollWidth - scroller.clientWidth
    const range = Math.max(1, rect.width - metrics.thumbWidth)
    const offset = Math.min(range, Math.max(0, event.clientX - rect.left - metrics.thumbWidth / 2))
    scroller.scrollLeft = (offset / range) * maxScroll
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const scroller = scrollRef.current
    if (!scroller || !metrics.scrollable) return

    const step = Math.max(120, scroller.clientWidth * 0.25)
    const maxScroll = scroller.scrollWidth - scroller.clientWidth

    if (event.key === 'ArrowLeft') scroller.scrollLeft = Math.max(0, scroller.scrollLeft - step)
    else if (event.key === 'ArrowRight') scroller.scrollLeft = Math.min(maxScroll, scroller.scrollLeft + step)
    else if (event.key === 'Home') scroller.scrollLeft = 0
    else if (event.key === 'End') scroller.scrollLeft = maxScroll
    else return

    event.preventDefault()
  }

  return (
    <div className={`table-hscroll ${metrics.scrollable ? 'visible' : ''}`} aria-hidden={!metrics.scrollable}>
      <div
        ref={trackRef}
        className="table-hscroll-track"
        role="scrollbar"
        aria-label={label}
        aria-orientation="horizontal"
        aria-controls={controlsId}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={metrics.valueNow}
        tabIndex={metrics.scrollable ? 0 : -1}
        onPointerDown={handleTrackPointerDown}
        onKeyDown={handleKeyDown}
      >
        <div
          className="table-hscroll-thumb"
          style={{ width: metrics.thumbWidth, transform: `translateX(${metrics.thumbLeft}px)` }}
          onPointerDown={beginDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
      </div>
    </div>
  )
}
