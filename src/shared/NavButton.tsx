import type { ReactNode } from "react";
export function NavButton({
  active,
  children,
  icon,
  onClick,
}: {
  active: boolean;
  children: ReactNode;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      aria-current={active ? "page" : undefined}
      className={`nav-button ${active ? "is-active" : ""}`}
      onClick={onClick}
      type="button"
    >
      {icon}
      {children}
    </button>
  );
}
