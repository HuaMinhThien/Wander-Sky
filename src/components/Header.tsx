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
      <Link href="/" className="header-logo" aria-label="Wander Sky">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="34"
          height="34"
          fill="none"
          viewBox="0 0 40 40"
          aria-hidden="true"
        >
          <path fill="#FF820A" d="M25.093 1.054 21.16 0l-3.315 12.37-2.992-11.168-3.933 1.054 3.233 12.066L6.1 6.269l-2.88 2.88 8.834 8.832-11-2.947L0 18.967l12.019 3.22a8.144 8.144 0 1 1 15.869-.011l10.922 2.926 1.054-3.933-12.066-3.233 11-2.947-1.054-3.934-12.066 3.234 8.053-8.053-2.88-2.88-8.71 8.711 2.952-11.013Z"/>
          <path fill="#FF820A" d="M27.877 22.221a8.127 8.127 0 0 1-2.026 3.733l7.913 7.913 2.88-2.88-8.767-8.766ZM25.771 26.037a8.137 8.137 0 0 1-3.639 2.151l2.88 10.746 3.933-1.054-3.174-11.843ZM21.985 28.227a8.157 8.157 0 0 1-2.033.256c-.753 0-1.481-.102-2.173-.293l-2.881 10.756L18.83 40l3.154-11.773ZM17.64 28.15a8.142 8.142 0 0 1-3.574-2.183L6.133 33.9l2.88 2.88 8.628-8.63ZM14 25.897a8.125 8.125 0 0 1-1.976-3.686L1.066 25.147 2.12 29.08 14 25.897Z"/>
        </svg>
        <span className="header-brand-text">Wander Sky</span>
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
