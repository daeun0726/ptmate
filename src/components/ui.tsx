"use client";

/**
 * 앱 공통 UI.
 * - 색·반경 토큰은 shadcn/ui 의 neutral 테마(흑백)를 따른다.
 * - 화면 구조(상단 앱바, 하단 탭, 리스트 행, 굵은 섹션 구분선, FAB, 바텀시트)는
 *   국내 앱 디자인 시스템(당근 SEED, 토스)의 모바일 패턴을 참고했다.
 */

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ---------------- 상단 앱바 ---------------- */
export function AppBar({
  title,
  back,
  right,
  large,
}: {
  title?: React.ReactNode;
  back?: string;
  right?: React.ReactNode;
  large?: boolean;
}) {
  return (
    <header className="sticky top-0 z-20 -mx-5 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="relative flex h-14 items-center justify-between px-2">
        <div className="flex min-w-10 items-center">
          {back && (
            <Link href={back} aria-label="뒤로" className="flex size-10 items-center justify-center rounded-md active:bg-paper">
              <ChevronLeft className="size-6" strokeWidth={2} />
            </Link>
          )}
        </div>
        {!large && title && (
          <h1 className="pointer-events-none absolute inset-x-14 truncate text-center text-[17px] font-semibold">{title}</h1>
        )}
        <div className="flex min-w-10 items-center justify-end gap-1">{right}</div>
      </div>
      {large && title && <h1 className="px-5 pb-2 text-[26px] font-bold leading-tight">{title}</h1>}
    </header>
  );
}

export function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button onClick={onClick} aria-label={label} className="flex size-10 items-center justify-center rounded-md active:bg-paper">
      {children}
    </button>
  );
}

/* ---------------- 하단 탭바 ---------------- */
export function TabBar<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; badge?: boolean }[];
  value: T;
  onChange: (k: T) => void;
}) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex h-[58px] max-w-md">
        {tabs.map(({ key, label, icon: Icon, badge }) => {
          const on = key === value;
          return (
            <li key={key} className="flex-1">
              <button
                onClick={() => onChange(key)}
                aria-current={on ? "page" : undefined}
                className={cx("relative flex h-full w-full flex-col items-center justify-center gap-0.5", on ? "text-ink" : "text-[#a1a1aa]")}
              >
                <Icon className="size-[22px]" strokeWidth={on ? 2.2 : 1.8} />
                <span className={cx("text-[11px]", on ? "font-semibold" : "font-medium")}>{label}</span>
                {badge && <span className="absolute top-2 left-[calc(50%+8px)] size-1.5 rounded-full bg-ink" />}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* ---------------- 섹션·리스트 ---------------- */
/** 섹션 사이의 굵은 회색 구분선 (전체 폭) */
export function Divider() {
  return <div className="-mx-5 h-2 bg-paper" />;
}

export function Section({
  title,
  action,
  children,
  className,
}: {
  title?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cx("py-5", className)}>
      {(title || action) && (
        <div className="mb-2 flex items-center justify-between gap-3">
          {title && <h2 className="text-[17px] font-bold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function TextAction({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="-mr-2 rounded-md px-2 py-1 text-sm font-medium text-mute active:bg-paper">
      {children}
    </button>
  );
}

export function ListRow({
  leading,
  title,
  sub,
  trailing,
  onClick,
  href,
  chevron,
  className,
}: {
  leading?: React.ReactNode;
  title: React.ReactNode;
  sub?: React.ReactNode;
  trailing?: React.ReactNode;
  onClick?: () => void;
  href?: string;
  chevron?: boolean;
  className?: string;
}) {
  const body = (
    <>
      {leading}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-medium">{title}</div>
        {sub && <div className="mt-0.5 truncate text-[13px] text-mute">{sub}</div>}
      </div>
      {trailing}
      {chevron && <ChevronRight className="size-5 shrink-0 text-[#c4c4c8]" />}
    </>
  );
  const cls = cx("-mx-5 flex min-h-[60px] w-[calc(100%+2.5rem)] items-center gap-3 px-5 py-3 text-left", (onClick || href) && "active:bg-paper", className);
  if (href) return <Link href={href} className={cls}>{body}</Link>;
  if (onClick) return <button onClick={onClick} className={cls}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

/** 리스트 행 사이 얇은 구분선이 들어간 묶음 */
export function List({ children }: { children: React.ReactNode }) {
  return <div className="divide-y divide-line">{children}</div>;
}

/* ---------------- 버튼·입력 ---------------- */
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "lg" | "md" | "sm";
  block?: boolean;
};
export function Button({ variant = "primary", size = "lg", block, className, ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={cx(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors disabled:pointer-events-none disabled:opacity-35",
        size === "lg" && "h-[52px] px-5 text-base",
        size === "md" && "h-11 px-4 text-[15px]",
        size === "sm" && "h-9 px-3 text-sm",
        variant === "primary" && "bg-ink text-white active:bg-[#333]",
        variant === "secondary" && "bg-paper text-ink active:bg-line",
        variant === "outline" && "border border-line bg-white text-ink active:bg-paper",
        variant === "ghost" && "text-ink active:bg-paper",
        variant === "danger" && "bg-[#e5484d] text-white active:bg-[#d13438]",
        block && "w-full",
        className,
      )}
    />
  );
}

export function Field({ label, hint, children }: { label?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      {label && <span className="mb-2 block text-[13px] font-medium text-mute">{label}</span>}
      {children}
      {hint && <span className="mt-1.5 block text-xs text-mute">{hint}</span>}
    </label>
  );
}

/** 채워진(filled) 입력창: 회색 면, 포커스 시 검은 테두리 */
export const inputCls =
  "h-12 w-full rounded-lg border border-transparent bg-paper px-3.5 text-base outline-none placeholder:text-[#a1a1aa] focus:border-ink focus:bg-white";

/* ---------------- 세그먼트·칩·배지 ---------------- */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: [T, string][];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="grid rounded-lg bg-paper p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
      {options.map(([k, label]) => (
        <button
          type="button"
          key={k}
          onClick={() => onChange(k)}
          aria-pressed={value === k}
          className={cx("h-9 rounded-md text-sm font-semibold", value === k ? "bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "text-mute")}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function Chip({ on, children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean }) {
  return (
    <button
      type="button"
      {...p}
      className={cx(
        "tabular inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium disabled:opacity-30",
        on ? "border-ink bg-ink text-white" : "border-line bg-white text-ink",
        p.className,
      )}
    >
      {children}
    </button>
  );
}

export function Badge({ tone = "muted", children }: { tone?: "solid" | "muted" | "outline"; children: React.ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex h-[22px] shrink-0 items-center rounded px-1.5 text-[12px] font-semibold",
        tone === "solid" && "bg-ink text-white",
        tone === "muted" && "bg-paper text-[#52525b]",
        tone === "outline" && "border border-ink text-ink",
      )}
    >
      {children}
    </span>
  );
}

/* ---------------- FAB ---------------- */
export function Fab({ onClick, icon, label }: { onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(58px+env(safe-area-inset-bottom)+16px)] z-20">
      <div className="mx-auto flex max-w-md justify-end px-5">
        <button
          onClick={onClick}
          className="pointer-events-auto flex h-12 items-center gap-1.5 rounded-full bg-ink pr-5 pl-4 text-[15px] font-semibold text-white shadow-[0_4px_14px_rgba(0,0,0,0.25)] active:bg-[#333]"
        >
          {icon}
          {label}
        </button>
      </div>
    </div>
  );
}

/* ---------------- 바텀시트 ---------------- */
export function Sheet({
  title,
  onClose,
  children,
  footer,
  full,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  full?: boolean;
}) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/45 motion-safe:animate-[fade_.15s_ease-out]" onClick={onClose}>
      <div
        role="dialog"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={cx(
          "mx-auto flex w-full max-w-md flex-col rounded-t-2xl bg-white motion-safe:animate-[up_.22s_cubic-bezier(.2,.8,.2,1)]",
          full ? "h-[94dvh]" : "max-h-[90dvh]",
        )}
      >
        <div className="flex justify-center pt-2.5">
          <span className="h-1 w-9 rounded-full bg-line" />
        </div>
        <div className="flex h-12 shrink-0 items-center justify-between px-5">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="닫기" className="-mr-2 flex size-10 items-center justify-center rounded-md active:bg-paper">
            <X className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
        {footer && <div className="border-t border-line px-5 pt-3 pb-[max(env(safe-area-inset-bottom),12px)]">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------------- 빈 상태·알림 ---------------- */
export function Empty({ icon, title, sub }: { icon?: React.ReactNode; title: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center py-10 text-center">
      {icon && <div className="mb-3 text-[#c4c4c8]">{icon}</div>}
      <p className="text-[15px] font-semibold">{title}</p>
      {sub && <p className="mt-1 max-w-[260px] text-[13px] leading-relaxed text-mute">{sub}</p>}
    </div>
  );
}

export function Notice({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  const cls = "flex w-full items-center gap-2 rounded-lg bg-paper px-4 py-3 text-left text-sm";
  return onClick ? (
    <button onClick={onClick} className={cls}>
      <span className="flex-1">{children}</span>
      <ChevronRight className="size-4 text-mute" />
    </button>
  ) : (
    <div className={cls}>{children}</div>
  );
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <p className="mt-2 text-sm text-[#e5484d]">{children}</p>;
}
