"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import "./glass-controls.css";

export interface GlassSelectOption<T extends string | number = string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

export interface GlassSelectProps<T extends string | number = string> {
  value: T;
  options: readonly GlassSelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  variant?: "chip" | "compact" | "sort" | "modal";
  leadingIcon?: ReactNode;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
}

export function GlassSelect<T extends string | number = string>({
  value,
  options,
  onChange,
  ariaLabel,
  variant = "chip",
  leadingIcon,
  className,
  placeholder,
  disabled = false,
}: GlassSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const listboxId = useId();

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const margin = 8;
    const gap = 6;
    const spaceBelow = window.innerHeight - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const estimatedHeight = Math.min(280, options.length * 38 + 14);
    const openAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    const minWidth = variant === "modal" ? rect.width : Math.max(rect.width, 152);
    const maxWidth = Math.min(340, window.innerWidth - margin * 2);
    const width = variant === "modal" ? rect.width : Math.min(minWidth, maxWidth);
    const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));
    const maxHeight = Math.max(120, Math.min(280, (openAbove ? spaceAbove : spaceBelow) - gap));

    setMenuStyle({
      left,
      minWidth: width,
      width: variant === "modal" ? rect.width : undefined,
      maxWidth,
      maxHeight,
      ...(openAbove
        ? { bottom: window.innerHeight - rect.top + gap, top: "auto" }
        : { top: rect.bottom + gap, bottom: "auto" }),
    });
  }, [options.length, variant]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) {
        setIsOpen(false);
      }
    };

    const handleViewportChange = (e: Event) => {
      if (e.type === "scroll" && menuRef.current?.contains(e.target as Node)) return;
      updatePosition();
    };

    document.addEventListener("pointerdown", handleOutside);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    const activeEl = menuRef.current?.children[activeIndex] as HTMLElement | undefined;
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [isOpen, activeIndex]);

  const openMenu = (startIndex?: number) => {
    if (disabled || options.length === 0) return;
    setActiveIndex(startIndex ?? (selectedIndex >= 0 ? selectedIndex : 0));
    setIsOpen(true);
  };

  const selectOption = (opt: GlassSelectOption<T>) => {
    onChange(opt.value);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || options.length === 0) return;

    if (!isOpen) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openMenu();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        openMenu(selectedIndex >= 0 ? selectedIndex : options.length - 1);
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % options.length);
        break;
      case "ArrowUp":
        e.preventDefault();
        setActiveIndex((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
        break;
      case "Home":
        e.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        e.preventDefault();
        setActiveIndex(options.length - 1);
        break;
      case "Enter":
      case " ": {
        e.preventDefault();
        const opt = options[activeIndex];
        if (opt) selectOption(opt);
        break;
      }
      case "Escape":
        e.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
        break;
      case "Tab":
        setIsOpen(false);
        break;
    }
  };

  const triggerClass = [
    "gc-select-trigger",
    `gc-select--${variant}`,
    isOpen ? "is-open" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  const activeOptionId =
    isOpen && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={triggerClass}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-activedescendant={activeOptionId}
        disabled={disabled}
        onClick={() => (isOpen ? setIsOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
      >
        {leadingIcon && (
          <span className="gc-select-leading" aria-hidden="true">
            {leadingIcon}
          </span>
        )}
        <span className="gc-select-label">
          {selectedOption ? (
            <>
              {selectedOption.icon && (
                <span aria-hidden="true">{selectedOption.icon}</span>
              )}
              <span>{selectedOption.label}</span>
            </>
          ) : (
            <span className="gc-select-placeholder">{placeholder ?? "Chọn..."}</span>
          )}
        </span>
        <svg
          className="gc-select-chevron"
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {isOpen &&
        menuStyle &&
        typeof document !== "undefined" &&
        createPortal(
          <ul
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            className="gc-listbox"
            style={menuStyle}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIndex;
              return (
                <li
                  key={String(opt.value)}
                  id={`${listboxId}-opt-${idx}`}
                  role="option"
                  aria-selected={isSelected}
                  className={`gc-option${isSelected ? " is-selected" : ""}${
                    isActive ? " is-active" : ""
                  }`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectOption(opt)}
                >
                  <span className="gc-option-content">
                    {opt.icon && <span aria-hidden="true">{opt.icon}</span>}
                    <span>{opt.label}</span>
                  </span>
                  {isSelected && (
                    <svg
                      className="gc-option-check"
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  )}
                </li>
              );
            })}
          </ul>,
          document.body
        )}
    </>
  );
}
