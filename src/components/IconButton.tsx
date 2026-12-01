import type { ButtonHTMLAttributes, ReactNode } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  children: ReactNode;
  active?: boolean;
  danger?: boolean;
};

export function IconButton({
  label,
  children,
  active,
  danger,
  className = "",
  ...props
}: Props) {
  return (
    <button
      type="button"
      className={`icon-button ${active ? "active" : ""} ${danger ? "danger" : ""} ${className}`}
      title={label}
      aria-label={label}
      {...props}
    >
      {children}
    </button>
  );
}
