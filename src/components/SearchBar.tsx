"use client";

import { useEffect, useRef, useState } from "react";
import { searchLocations } from "@/services/weatherApi";
import type { PlaceSearchResult } from "@/types/trip";

interface SearchBarProps {
  onSearch: (query: string) => void;
  onSelectPlace: (place: PlaceSearchResult) => void;
  onUseCurrentLocation: () => void;
  isLoading: boolean;
}

export function SearchBar({
  onSearch,
  onSelectPlace,
  onUseCurrentLocation,
  isLoading,
}: SearchBarProps) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSearchResult[]>([]);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      abortRef.current?.abort();
      setSuggestions([]);
      setIsSuggesting(false);
      setIsOpen(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      abortRef.current = controller;
      setIsSuggesting(true);
      setIsOpen(true);
      try {
        const items = await searchLocations(trimmed, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setSuggestions(items.slice(0, 6));
        }
      } finally {
        if (!controller.signal.aborted) setIsSuggesting(false);
      }
    }, 220);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || isLoading) return;
    abortRef.current?.abort();
    setIsSuggesting(false);
    setIsOpen(false);
    onSearch(query);
  };

  const handlePickSuggestion = (place: PlaceSearchResult) => {
    setQuery(place.name);
    setIsOpen(false);
    onSelectPlace(place);
  };

  return (
    <form className="sec-search" onSubmit={handleSubmit}>
      <div className="search-wrap" ref={wrapRef}>
        <div className="search">
          <img src="/images/icon-search.svg" alt="" />
          <input
            id="search"
            type="text"
            value={query}
            onFocus={() => {
              if (suggestions.length > 0) setIsOpen(true);
            }}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm kiếm địa điểm..."
            aria-label="Tìm kiếm địa điểm"
            autoComplete="off"
          />
          <button
            type="button"
            className="btn-locate"
            onClick={onUseCurrentLocation}
            disabled={isLoading}
            aria-label="Chọn vị trí đang đứng"
            title="Chọn vị trí đang đứng"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
              <circle cx="12" cy="12" r="7" />
            </svg>
          </button>
        </div>

        {isOpen && (
          <div className="search-suggest-dropdown" role="listbox" aria-label="Gợi ý địa điểm">
            {isSuggesting && suggestions.length === 0 ? (
              <div className="search-suggest-status">Đang tìm địa điểm...</div>
            ) : suggestions.length === 0 ? (
              <div className="search-suggest-status">Không tìm thấy địa điểm phù hợp.</div>
            ) : (
              suggestions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected="false"
                  className="search-suggest-item"
                  onClick={() => handlePickSuggestion(item)}
                >
                  <span className="search-suggest-name">{item.name}</span>
                  <span className="search-suggest-addr">{item.displayName}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      <button id="btn-search" type="submit" disabled={isLoading} aria-label="Tìm kiếm">
        <span className="btn-search-text">{isLoading ? "..." : "Tìm kiếm"}</span>
        <img
          src={isLoading ? "/images/icon-loading.svg" : "/images/icon-search.svg"}
          alt=""
          className="btn-search-icon"
          aria-hidden="true"
        />
      </button>
    </form>
  );
}
