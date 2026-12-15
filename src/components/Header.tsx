"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AuthButton } from "@/components/AuthButton";

interface HeaderProps {
  onToggleFavourites?: () => void;
}

export function Header({ onToggleFavourites }: HeaderProps) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, []);

  const isPlanner = pathname.startsWith("/planner");
  const isCommunity = pathname.startsWith("/community");

  return (
    <header>
      <Link href="/" className="header-logo">
        <img src="/images/logo.svg" alt="Logo Ứng dụng Thời tiết" />
      </Link>

      <nav className="header-nav" aria-label="Điều hướng chính">
        <Link href="/" className={`header-nav-tab${!isPlanner && !isCommunity ? " is-active" : ""}`}>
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
            <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
          </svg>
          <span>Thời tiết</span>
        </Link>
        <Link href="/planner" className={`header-nav-tab${isPlanner ? " is-active" : ""}`}>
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
            <circle cx="6" cy="19" r="3" />
            <path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15" />
            <circle cx="18" cy="5" r="3" />
          </svg>
          <span>Lập lộ trình</span>
        </Link>
        <Link href="/community" className={`header-nav-tab${isCommunity ? " is-active" : ""}`}>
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
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <span>Cộng đồng</span>
        </Link>
      </nav>

      <div className="header-right">
        <AuthButton />
        {onToggleFavourites && (
          <div className="settings-dropdown" ref={dropdownRef}>
            <button
              type="button"
              className="settings-summary"
              id="settings"
              aria-expanded={isOpen}
              onClick={() => setIsOpen((prev) => !prev)}
            >
              <img src="/images/icon-units.svg" alt="" />
              <span>Cài đặt</span>
              <img src="/images/icon-dropdown.svg" alt="" style={{ height: "10px" }} />
            </button>

            {isOpen && (
              <div className="settings-content">
                <button
                  id="btn-show-favourite"
                  type="button"
                  className="btn-settings-action"
                  onClick={() => {
                    onToggleFavourites();
                    setIsOpen(false);
                  }}
                >
                  ⭐ Xem yêu thích
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
