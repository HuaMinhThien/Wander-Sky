"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import "./glass-controls.css";

export interface Time24PickerProps {
  value: string; // strict 24h "HH:MM"
  onChange: (nextHHMM: string) => void;
  ariaLabel?: string;
  prefixLabel?: string; // e.g. "Xuất phát"
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));
const PRESETS = ["06:00", "08:30", "12:00", "15:00", "18:30", "20:00"] as const;

function parseHHMM(raw: string): string | null {
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function Time24Picker({
  value,
  onChange,
  ariaLabel = "Chọn giờ xuất phát (24 giờ)",
  prefixLabel,
}: Time24PickerProps) {
  const normalized = parseHHMM(value) ?? "08:00";
  const [hourStr, minuteStr] = normalized.split(":");

  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState(normalized);
  const [isInvalid, setIsInvalid] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<CSSProperties | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const hourListRef = useRef<HTMLDivElement>(null);
  const minuteListRef = useRef<HTMLDivElement>(null);
  const popoverId = useId();

  useEffect(() => {
    setDraft(normalized);
    setIsInvalid(false);
  }, [normalized]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const margin = 8;
    const gap = 8;
    const width = 256;
    const estimatedHeight = 310;
    const spaceBelow = window.innerHeight - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;

    const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));

    setPopoverStyle({
      left,
      ...(openAbove
        ? { bottom: window.innerHeight - rect.top + gap, top: "auto" }
        : { top: rect.bottom + gap, bottom: "auto" }),
    });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    const scrollSelected = (container: HTMLDivElement | null) => {
      const selected = container?.querySelector<HTMLElement>(".is-selected");
      selected?.scrollIntoView({ block: "center" });
    };
    scrollSelected(hourListRef.current);
    scrollSelected(minuteListRef.current);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!triggerRef.current?.contains(target) && !popoverRef.current?.contains(target)) {
        setIsOpen(false);
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleViewportChange = (e: Event) => {
      if (e.type === "scroll" && popoverRef.current?.contains(e.target as Node)) return;
      updatePosition();
    };

    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("scroll", handleViewportChange, true);

    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [isOpen, updatePosition]);

  const applyTime = (nextHHMM: string) => {
    setDraft(nextHHMM);
    setIsInvalid(false);
    onChange(nextHHMM);
  };

  const handleManualChange = (nextRaw: string) => {
    setDraft(nextRaw);
    if (/^([01]\d|2[0-3]):([0-5]\d)$/.test(nextRaw)) {
      setIsInvalid(false);
      onChange(nextRaw);
    } else if (isInvalid) {
      setIsInvalid(false);
    }
  };

  const commitDraft = (closeOnValid: boolean) => {
    const parsed = parseHHMM(draft);
    if (parsed) {
      applyTime(parsed);
      if (closeOnValid) {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    } else if (closeOnValid) {
      setIsInvalid(true);
    } else {
      setDraft(normalized);
      setIsInvalid(false);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`gc-time-trigger${isOpen ? " is-open" : ""}`}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? popoverId : undefined}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <svg
          className="gc-time-icon"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
        {prefixLabel && <span className="gc-time-prefix">{prefixLabel}</span>}
        <span className="gc-time-value">{normalized}</span>
      </button>

      {isOpen &&
        popoverStyle &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            id={popoverId}
            role="dialog"
            aria-label={ariaLabel}
            className="gc-time-popover"
            style={popoverStyle}
          >
            <div className="gc-time-manual-row">
              <label htmlFor={`${popoverId}-input`} className="gc-time-manual-label">
                Định dạng 24h
              </label>
              <input
                id={`${popoverId}-input`}
                type="text"
                inputMode="numeric"
                maxLength={5}
                placeholder="HH:MM"
                aria-invalid={isInvalid}
                className={`gc-time-manual-input${isInvalid ? " is-invalid" : ""}`}
                value={draft}
                onChange={(e) => handleManualChange(e.target.value)}
                onBlur={() => commitDraft(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitDraft(true);
                  }
                }}
              />
            </div>

            <div className="gc-time-columns">
              <div className="gc-time-col">
                <div className="gc-time-col-head">Giờ</div>
                <div ref={hourListRef} className="gc-time-col-list" role="group" aria-label="Giờ">
                  {HOURS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      className={`gc-time-cell${h === hourStr ? " is-selected" : ""}`}
                      onClick={() => applyTime(`${h}:${minuteStr}`)}
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>

              <div className="gc-time-col">
                <div className="gc-time-col-head">Phút</div>
                <div ref={minuteListRef} className="gc-time-col-list" role="group" aria-label="Phút">
                  {MINUTES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`gc-time-cell${m === minuteStr ? " is-selected" : ""}`}
                      onClick={() => applyTime(`${hourStr}:${m}`)}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="gc-time-presets" role="group" aria-label="Khung giờ nhanh">
              {PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`gc-time-preset${preset === normalized ? " is-selected" : ""}`}
                  onClick={() => applyTime(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
