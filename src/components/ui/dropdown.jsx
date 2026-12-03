import { createPortal } from "react-dom"
import {
    useCallback,
    useRef,
    useState,
    useLayoutEffect,
    createContext,
    useContext,
    useEffect
} from "react"

const ModalPortalContext = createContext<HTMLElement | null>(null)
export const useModalPortal = () => useContext(ModalPortalContext)

export function useClickOutSide(
    refs,
    handler,
    enabled = true,
    closeOnEscape = false
) {
    const savedHandler = useRef(handler)
    const savedRefs = useRef(refs)

    useLayoutEffect(() => {
        savedHandler.current = handler
        savedRefs.current = refs
    }, [handler, refs])

    useEffect(() => {
        if (!enabled) return

        const handleOutSide = (event) => {
            if (event instanceof MouseEvent && event.button !== 0) return

            const target = event.target
            if (!target) return

            const path = typeof event.composedPath === "function" ? event.composedPath() : []
            const isInside = (savedRefs.current ?? []).some((ref) => {
                const el = ref?.current
                if (!el) return false
                return el.contains(target) || path.includes(el)
            })

            if (!isInside) {
                savedHandler.current?.()
            }
        }

        const handleKeyDown = (event) => {
            if (closeOnEscape && event.key === "Escape") {
                savedHandler.current?.()
            }
        }

        document.addEventListener("mousedown", handleOutSide)
        document.addEventListener("touchstart", handleOutSide, { passive: true })
        if (closeOnEscape) {
            document.addEventListener("keydown", handleKeyDown)
        }

        return () => {
            document.removeEventListener("mousedown", handleOutSide)
            document.removeEventListener("touchstart", handleOutSide)
            if (closeOnEscape) {
                document.removeEventListener("keydown", handleKeyDown)
            }
        }
    }, [enabled, closeOnEscape])
}

export function Dropdown({
    open,
    onClose,
    children,
    anchorRef,
    className = "",
    matchWidth = true,
    minWidth = 220,
    position = "auto"
}) {
    const modalPortal = useModalPortal()
    const [coords, setCoords] = useState(null)
    const dropdownRef = useRef(null)
    const rafRef = useRef(null)
    const clickOutsideRefs = useRef([anchorRef, dropdownRef])

    useLayoutEffect(() => {
        clickOutsideRefs.current = [anchorRef, dropdownRef]
    }, [anchorRef])

    const updatePosition = useCallback(() => {
        const anchor = anchorRef?.current
        if (!anchor) return

        const rect = anchor.getBoundingClientRect()
        const spaceBelow = window.innerHeight - rect.bottom
        const openUpwards = spaceBelow < 220 && rect.top > 220

        const computeWidth = Math.round(Math.max(rect.width, 70))
        const effectiveWidth = matchWidth ? computeWidth : minWidth

        const shouldAlignRight =
            position === "end" ||
            (position === "auto" && rect.left + effectiveWidth > window.innerWidth - 12)

        const nextCoords = {
            top: openUpwards ? undefined : Math.round(rect.bottom + 6),
            bottom: openUpwards ? Math.round(window.innerHeight - rect.top + 6) : undefined,
            left: shouldAlignRight ? undefined : Math.round(Math.max(8, rect.left)),
            right: shouldAlignRight ? Math.round(Math.max(8, window.innerWidth - rect.right)) : undefined,
            width: computeWidth
        }

        setCoords((prev) => {
            if (
                prev &&
                prev.top === nextCoords.top &&
                prev.bottom === nextCoords.bottom &&
                prev.left === nextCoords.left &&
                prev.right === nextCoords.right &&
                prev.width === nextCoords.width
            ) {
                return prev
            }
            return nextCoords
        })
    }, [anchorRef, position, matchWidth, minWidth])

    useLayoutEffect(() => {
        if (!open) {
            if (rafRef.current !== null) {
                window.cancelAnimationFrame(rafRef.current)
                rafRef.current = null
            }
            return
        }

        updatePosition()

        const scheduleUpdate = () => {
            if (rafRef.current !== null) return
            rafRef.current = window.requestAnimationFrame(() => {
                rafRef.current = null
                updatePosition()
            })
        }

        window.addEventListener("scroll", scheduleUpdate, true)
        window.addEventListener("resize", scheduleUpdate)

        return () => {
            if (rafRef.current !== null) {
                window.cancelAnimationFrame(rafRef.current)
                rafRef.current = null
            }
            window.removeEventListener("scroll", scheduleUpdate, true)
            window.removeEventListener("resize", scheduleUpdate)
        }
    }, [open, updatePosition])

    useClickOutSide(clickOutsideRefs.current, onClose, open, true)

    if (!open || !coords) return null

    const targetContainer =
        modalPortal instanceof HTMLElement ? modalPortal : document.body

    return createPortal(
        <section
            ref={dropdownRef}
            data-dropdown-portal="true"
            className={`bg-white text-black rounded-xl p-2 shadow-2xl shadow-black/50 ${className}`}
            style={{
                position: "fixed",
                top: coords.top !== undefined ? `${coords.top}px` : "auto",
                bottom: coords.bottom !== undefined ? `${coords.bottom}px` : "auto",
                left: coords.left !== undefined ? `${coords.left}px` : "auto",
                right: coords.right !== undefined ? `${coords.right}px` : "auto",
                width: matchWidth ? `${coords.width}px` : undefined,
                minWidth: !matchWidth && minWidth ? `${minWidth}px` : undefined,
                pointerEvents: "auto",
                zIndex: 9999
            }}
        >
            {children}
        </section>,
        targetContainer
    )
}