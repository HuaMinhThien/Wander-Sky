"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import "@/components/auth.css";
import {
  getCurrentUser,
  signInWithEmail,
  signInWithGoogle,
  signOut,
  signUpWithEmail,
  type AuthUserSummary,
} from "@/services/supabaseRoutes";

type AuthMode = "signin" | "signup";

export function openAuthModal(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("weather-app:open-auth"));
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return "U";
  if (parts.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

function mapOAuthUrlError(errorCode: string, description: string): string {
  const combined = `${errorCode} ${description}`.toLowerCase();
  if (combined.includes("access_denied") || combined.includes("cancel")) {
    return "Bạn đã hủy đăng nhập bằng Google.";
  }
  if (combined.includes("provider is not enabled") || combined.includes("unsupported_provider")) {
    return "Đăng nhập Google chưa được kích hoạt trên hệ thống.";
  }
  if (combined.includes("redirect")) {
    return "Đường dẫn chuyển hướng OAuth không hợp lệ.";
  }
  return description.trim()
    ? `Đăng nhập Google thất bại: ${description.trim()}`
    : "Đăng nhập Google thất bại. Vui lòng thử lại.";
}

function consumeOAuthUrlError(): string | null {
  if (typeof window === "undefined") return null;

  const url = new URL(window.location.href);
  let errorCode = url.searchParams.get("error") ?? "";
  let errorDescription = url.searchParams.get("error_description") ?? "";
  let changed = false;

  if (
    url.searchParams.has("error") ||
    url.searchParams.has("error_code") ||
    url.searchParams.has("error_description")
  ) {
    url.searchParams.delete("error");
    url.searchParams.delete("error_code");
    url.searchParams.delete("error_description");
    changed = true;
  }

  if (url.hash.startsWith("#")) {
    const hashParams = new URLSearchParams(url.hash.slice(1));
    if (hashParams.has("error") || hashParams.has("error_description")) {
      errorCode ||= hashParams.get("error") ?? "";
      errorDescription ||= hashParams.get("error_description") ?? "";
      hashParams.delete("error");
      hashParams.delete("error_code");
      hashParams.delete("error_description");
      const nextHash = hashParams.toString();
      url.hash = nextHash ? `#${nextHash}` : "";
      changed = true;
    }
  }

  if (!changed) return null;
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  return mapOAuthUrlError(errorCode, errorDescription);
}

export function AuthButton() {
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [mounted, setMounted] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isEmailLoading, setIsEmailLoading] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const googleBtnRef = useRef<HTMLButtonElement>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);

  const titleId = useId();
  const nameInputId = useId();
  const emailInputId = useId();
  const passwordInputId = useId();

  const refreshUser = useCallback(async () => {
    const current = await getCurrentUser();
    setUser(current);
    setAvatarFailed(false);
    if (current) {
      setIsModalOpen(false);
      setIsGoogleLoading(false);
      setPassword("");
      setErrorMessage(null);
      setInfoMessage(null);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    void refreshUser();

    const oauthError = consumeOAuthUrlError();
    if (oauthError) {
      setErrorMessage(oauthError);
      setInfoMessage(null);
      setIsModalOpen(true);
    }

    const handleOpenAuth = () => {
      setIsMenuOpen(false);
      setErrorMessage(null);
      setInfoMessage(null);
      setIsModalOpen(true);
    };
    const handleAuthChanged = () => {
      void refreshUser();
    };

    window.addEventListener("weather-app:open-auth", handleOpenAuth);
    window.addEventListener("weather-app:auth-changed", handleAuthChanged);
    return () => {
      window.removeEventListener("weather-app:open-auth", handleOpenAuth);
      window.removeEventListener("weather-app:auth-changed", handleAuthChanged);
    };
  }, [refreshUser]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMenuOpen(false);
    };
    document.addEventListener("click", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("click", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isMenuOpen]);

  useEffect(() => {
    if (!isModalOpen) return;
    lastFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusTimer = window.setTimeout(() => googleBtnRef.current?.focus(), 0);
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsModalOpen(false);
    };
    document.addEventListener("keydown", handleEscape);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleEscape);
      lastFocusRef.current?.focus();
    };
  }, [isModalOpen]);

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setInfoMessage(null);
    setIsGoogleLoading(true);
    const { error } = await signInWithGoogle();
    if (error) {
      setErrorMessage(error);
      setIsGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);
    setIsEmailLoading(true);

    if (mode === "signin") {
      const { user: signedInUser, error } = await signInWithEmail(email, password);
      setIsEmailLoading(false);
      if (error || !signedInUser) {
        setErrorMessage(error ?? "Đăng nhập thất bại.");
        return;
      }
      setUser(signedInUser);
      setPassword("");
      setIsModalOpen(false);
      return;
    }

    const { user: signedUpUser, error } = await signUpWithEmail(email, password, displayName);
    setIsEmailLoading(false);
    if (signedUpUser) {
      setUser(signedUpUser);
      setPassword("");
      setIsModalOpen(false);
      return;
    }
    if (error?.startsWith("Đăng ký thành công")) {
      setInfoMessage(error);
      setPassword("");
      setMode("signin");
      return;
    }
    setErrorMessage(error ?? "Đăng ký thất bại.");
  };

  const handleSignOut = async () => {
    setIsSigningOut(true);
    await signOut();
    setIsSigningOut(false);
    setIsMenuOpen(false);
    setUser(null);
  };

  const isBusy = isGoogleLoading || isEmailLoading;
  const showAvatarImg = Boolean(user?.avatarUrl) && !avatarFailed;

  return (
    <div className="auth-wrapper" ref={menuRef}>
      {user ? (
        <>
          <button
            type="button"
            className="auth-user-pill"
            aria-expanded={isMenuOpen}
            aria-haspopup="menu"
            onClick={() => setIsMenuOpen((prev) => !prev)}
          >
            {showAvatarImg ? (
              <img
                src={user.avatarUrl}
                alt=""
                className="auth-avatar-img"
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
              />
            ) : (
              <span className="auth-avatar-fallback" aria-hidden="true">
                {getInitials(user.displayName)}
              </span>
            )}
            <span className="auth-user-name">{user.displayName}</span>
            <svg
              className={`auth-chevron${isMenuOpen ? " is-open" : ""}`}
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          {isMenuOpen && (
            <div className="auth-popover" role="menu" aria-label="Tài khoản">
              <div className="auth-popover-profile">
                <span className="auth-popover-name">{user.displayName}</span>
                {user.email && <span className="auth-popover-email">{user.email}</span>}
              </div>
              <div className="auth-popover-status">
                <span className="auth-status-dot" aria-hidden="true" />
                <span>Đã kết nối Cloud (Supabase)</span>
              </div>
              <button
                type="button"
                role="menuitem"
                className="auth-popover-signout"
                disabled={isSigningOut}
                onClick={() => void handleSignOut()}
              >
                {isSigningOut ? "Đang đăng xuất..." : "Đăng xuất"}
              </button>
            </div>
          )}
        </>
      ) : (
        <button
          type="button"
          className="auth-trigger-btn"
          onClick={() => {
            setErrorMessage(null);
            setInfoMessage(null);
            setIsModalOpen(true);
          }}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
            <polyline points="10 17 15 12 10 7" />
            <line x1="15" y1="12" x2="3" y2="12" />
          </svg>
          <span>Đăng nhập</span>
        </button>
      )}

      {mounted &&
        isModalOpen &&
        createPortal(
          <div
            className="auth-modal-scrim"
            onClick={(event) => {
              if (event.target === event.currentTarget) setIsModalOpen(false);
            }}
          >
            <div
              className="auth-modal-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
            >
              <div className="auth-modal-header">
                <div>
                  <h2 id={titleId} className="auth-modal-title">
                    {mode === "signin" ? "Đăng nhập tài khoản" : "Tạo tài khoản mới"}
                  </h2>
                  <p className="auth-modal-subtitle">
                    Đồng bộ lộ trình lên Cloud và chia sẻ với cộng đồng.
                  </p>
                </div>
                <button
                  type="button"
                  className="auth-modal-close"
                  aria-label="Đóng hộp thoại đăng nhập"
                  onClick={() => setIsModalOpen(false)}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M18 6 6 18" />
                    <path d="m6 6 12 12" />
                  </svg>
                </button>
              </div>

              {errorMessage && (
                <div className="auth-alert auth-alert--error" role="alert">
                  {errorMessage}
                </div>
              )}

              {infoMessage && (
                <div className="auth-alert auth-alert--info" role="status">
                  {infoMessage}
                </div>
              )}

              <button
                ref={googleBtnRef}
                type="button"
                className="auth-google-btn"
                disabled={isBusy}
                onClick={() => void handleGoogleSignIn()}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{isGoogleLoading ? "Đang chuyển hướng tới Google..." : "Tiếp tục với Google"}</span>
              </button>

              <div className="auth-divider">hoặc sử dụng Email</div>

              <div className="auth-tabs" role="tablist" aria-label="Chế độ xác thực email">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signin"}
                  className={`auth-tab-btn${mode === "signin" ? " is-active" : ""}`}
                  onClick={() => {
                    setMode("signin");
                    setErrorMessage(null);
                  }}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signup"}
                  className={`auth-tab-btn${mode === "signup" ? " is-active" : ""}`}
                  onClick={() => {
                    setMode("signup");
                    setErrorMessage(null);
                    setInfoMessage(null);
                  }}
                >
                  Đăng ký
                </button>
              </div>

              <form className="auth-form" onSubmit={(event) => void handleEmailSubmit(event)}>
                {mode === "signup" && (
                  <div className="auth-field">
                    <label htmlFor={nameInputId} className="auth-label">
                      Tên hiển thị
                    </label>
                    <input
                      id={nameInputId}
                      type="text"
                      className="auth-input"
                      placeholder="Ví dụ: Minh Anh"
                      autoComplete="name"
                      value={displayName}
                      onChange={(event) => setDisplayName(event.target.value)}
                      required
                    />
                  </div>
                )}

                <div className="auth-field">
                  <label htmlFor={emailInputId} className="auth-label">
                    Email
                  </label>
                  <input
                    id={emailInputId}
                    type="email"
                    className="auth-input"
                    placeholder="ban@example.com"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>

                <div className="auth-field">
                  <label htmlFor={passwordInputId} className="auth-label">
                    Mật khẩu
                  </label>
                  <input
                    id={passwordInputId}
                    type="password"
                    className="auth-input"
                    placeholder="Tối thiểu 6 ký tự"
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                    minLength={6}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </div>

                <button type="submit" className="auth-submit-btn" disabled={isBusy}>
                  {isEmailLoading
                    ? mode === "signin"
                      ? "Đang đăng nhập..."
                      : "Đang tạo tài khoản..."
                    : mode === "signin"
                      ? "Đăng nhập"
                      : "Đăng ký"}
                </button>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
