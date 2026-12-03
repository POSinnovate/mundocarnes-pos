import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronDown, ChevronUp } from "lucide-react"
import { Label } from "./label"
import { Dropdown } from "./dropdown"

export function Select({
    label,
    icon,
    disabled,
    loading,
    className = "",
    filterable = false,
    value,
    onChange,
    placeholder = "Seleccione una opción",
    options = []
}) {
    const [isOpen, setIsOpen] = useState(false)
    const [highlightedIndex, setHighlightedIndex] = useState(-1)
    const [searchQuery, setSearchQuery] = useState("")

    const containerRef = useRef(null)
    const inputRef = useRef(null)
    const comboboxRef = useRef(null)
    const listRef = useRef(null)
    const closeRafRef = useRef(null)

    const isDisabled = Boolean(disabled || loading)

    const filteredOptions = useMemo(() => {
        if (!filterable || !searchQuery.trim()) return options
        const q = searchQuery.toLowerCase()
        return options.filter((opt) => String(opt.label).toLowerCase().includes(q))
    }, [options, filterable, searchQuery])

    const selectedOption = useMemo(
        () => options.find((opt) => opt.value === value) ?? null,
        [options, value]
    )

    useEffect(() => {
        return () => {
            if (closeRafRef.current !== null) {
                window.cancelAnimationFrame(closeRafRef.current)
            }
        }
    }, [])

    const handleClose = useCallback(() => {
        const wasFocusedInside = containerRef.current?.contains(document.activeElement)
        setIsOpen(false)
        setSearchQuery("")
        setHighlightedIndex(-1)

        if (wasFocusedInside) {
            if (closeRafRef.current !== null) {
                window.cancelAnimationFrame(closeRafRef.current)
            }
            closeRafRef.current = window.requestAnimationFrame(() => {
                closeRafRef.current = null
                comboboxRef.current?.focus()
            })
        }
    }, [])

    const handleOpen = useCallback(() => {
        if (isDisabled) return
        setIsOpen(true)
        setHighlightedIndex(filteredOptions.length > 0 ? 0 : -1)
    }, [isDisabled, filteredOptions.length])

    const handleSelect = useCallback(
        (opt) => {
            onChange?.(opt.value)
            handleClose()
        },
        [onChange, handleClose]
    )

    useEffect(() => {
        if (isDisabled && isOpen) {
            handleClose()
        }
    }, [isDisabled, isOpen, handleClose])

    useEffect(() => {
        if (isOpen && filterable) {
            inputRef.current?.focus()
        }
    }, [isOpen, filterable])

    useEffect(() => {
        setHighlightedIndex(filteredOptions.length > 0 ? 0 : -1)
    }, [searchQuery, filteredOptions.length, isOpen])

    useEffect(() => {
        if (!isOpen || highlightedIndex < 0 || !listRef.current) return
        const el = listRef.current.children[highlightedIndex]
        el?.scrollIntoView({ block: "nearest" })
    }, [highlightedIndex, isOpen])

    const handleKeyDown = (e) => {
        if (isDisabled) return

        if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ")) {
            e.preventDefault()
            handleOpen()
            return
        }

        if (!isOpen || filteredOptions.length === 0) return

        if (e.key === "ArrowDown") {
            e.preventDefault()
            setHighlightedIndex((prev) => (prev < filteredOptions.length - 1 ? prev + 1 : 0))
        } else if (e.key === "ArrowUp") {
            e.preventDefault()
            setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : filteredOptions.length - 1))
        } else if (e.key === "Enter" && highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
            e.preventDefault()
            handleSelect(filteredOptions[highlightedIndex])
        } else if (e.key === "Escape") {
            e.preventDefault()
            handleClose()
        }
    }

    const showFilterInput = filterable && isOpen

    return (
        <div
            ref={containerRef}
            onKeyDown={handleKeyDown}
            className={`w-full min-w-64 flex flex-col gap-1.5 text-left relative ${isOpen ? "z-50" : "z-10"} ${className}`}
        >
            {label && <Label icon={icon} label={label} />}

            <div className="relative z-10 w-full">
                <div
                    ref={comboboxRef}
                    role="combobox"
                    tabIndex={isDisabled ? -1 : 0}
                    aria-haspopup="listbox"
                    aria-expanded={isOpen}
                    aria-disabled={isDisabled}
                    onClick={() => {
                        if (isDisabled) return
                        if (isOpen && !filterable) {
                            handleClose()
                        } else if (!isOpen) {
                            handleOpen()
                        }
                    }}
                    className={`flex items-center justify-between ${isDisabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
                >
                    {showFilterInput ? (
                        <input
                            ref={inputRef}
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                            placeholder={selectedOption ? selectedOption.label : placeholder}
                            aria-label={label ?? placeholder}
                            className="w-full bg-transparent outline-none text-inherit placeholder:text-muted min-w-0"
                        />
                    ) : (
                        <span className={`truncate ${!selectedOption ? "text-muted" : ""}`}>
                            {selectedOption ? selectedOption.label : placeholder}
                        </span>
                    )}

                    <button
                        type="button"
                        tabIndex={-1}
                        disabled={isDisabled}
                        onClick={(e) => {
                            e.stopPropagation()
                            if (isOpen) handleClose()
                            else handleOpen()
                        }}
                        aria-label={isOpen ? "Cerrar Opciones" : "Abrir Opciones"}
                        className="flex items-center ml-2 text-muted shrink-0"
                    >
                        {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                </div>

                <Dropdown
                    open={isOpen}
                    onClose={handleClose}
                    anchorRef={containerRef}
                >
                    <ul
                        ref={listRef}
                        role="listbox"
                        className="w-full text-sm max-h-60 overflow-y-auto"
                    >
                        {filteredOptions.length === 0 ? (
                            <li className="text-muted py-2 px-3 text-center select-none">
                                No hay opciones
                            </li>
                        ) : (
                            filteredOptions.map((opt, idx) => {
                                const isSelected = opt.value === value
                                const isHighlighted = idx === highlightedIndex
                                return (
                                    <li
                                        key={String(opt.value)}
                                        role="option"
                                        aria-selected={isSelected}
                                        onMouseEnter={() => setHighlightedIndex(idx)}
                                        onMouseLeave={() => setHighlightedIndex(-1)}
                                        onClick={() => handleSelect(opt)}
                                        className={`py-2 px-3 rounded-xl cursor-pointer transition-colors ${
                                            isSelected
                                                ? "bg-foreground text-amber-100 font-semibold"
                                                : isHighlighted
                                                    ? "bg-black/15"
                                                    : ""
                                        }`}
                                    >
                                        <span>{opt.label}</span>
                                    </li>
                                )
                            })
                        )}
                    </ul>
                </Dropdown>
            </div>
        </div>
    )
}