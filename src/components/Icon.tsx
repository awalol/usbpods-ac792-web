import type { CSSProperties } from "react";

interface IconProps {
  name: string;
  filled?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
  style?: CSSProperties;
  label?: string;
}

export function Icon({
  name,
  filled = false,
  size = "md",
  className = "",
  style,
  label,
}: IconProps) {
  const classes = [
    "md-symbol",
    filled ? "md-symbol--filled" : "",
    size === "sm" ? "md-symbol--sm" : "",
    size === "lg" ? "md-symbol--lg" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span
      className={classes}
      style={style}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
    >
      {name}
    </span>
  );
}
