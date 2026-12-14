"use client";

import { useState } from "react";

interface SearchBarProps {
  onSearch: (query: string) => void;
  onUseCurrentLocation: () => void;
  isLoading: boolean;
}

export function SearchBar({ onSearch, onUseCurrentLocation, isLoading }: SearchBarProps) {
  const [query, setQuery] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || isLoading) return;
    onSearch(query);
  };

  return (
    <form className="sec-search" onSubmit={handleSubmit}>
      <div className="search">
        <img src="/images/icon-search.svg" alt="" />
        <input
          id="search"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm kiếm địa điểm..."
          aria-label="Tìm kiếm địa điểm"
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

      <button id="btn-search" type="submit" disabled={isLoading}>
        {isLoading ? "..." : "Tìm kiếm"}
      </button>
    </form>
  );
}
