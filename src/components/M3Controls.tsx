import {
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { Icon } from "./Icon";

/* ---------- M3 Button ---------- */
type ButtonVariant =
  | "filled"
  | "tonal"
  | "outlined"
  | "text"
  | "danger"
  | "danger-tonal";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  icon?: string;
  compact?: boolean;
}

export function Button({
  variant = "filled",
  icon,
  compact = false,
  className = "",
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  const classes = [
    "md-btn",
    `md-btn--${variant}`,
    icon ? "md-btn--with-icon" : "",
    compact ? "md-btn--compact" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button type={type} className={classes} {...rest}>
      {icon && <Icon name={icon} size="sm" />}
      <span>{children}</span>
    </button>
  );
}

/* ---------- M3 Icon Button ---------- */
interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: string;
  label: string;
  variant?: "standard" | "tonal" | "filled" | "outlined";
  filledIcon?: boolean;
  large?: boolean;
}

export function IconButton({
  icon,
  label,
  variant = "standard",
  filledIcon = false,
  large = false,
  className = "",
  type = "button",
  ...rest
}: IconButtonProps) {
  const classes = [
    "md-icon-btn",
    variant !== "standard" ? `md-icon-btn--${variant}` : "",
    large ? "md-icon-btn--lg" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type={type}
      className={classes}
      aria-label={label}
      title={label}
      {...rest}
    >
      <Icon name={icon} filled={filledIcon} />
    </button>
  );
}

/* ---------- M3 Switch ---------- */
interface SwitchProps {
  id?: string;
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}

export function Switch({
  id,
  checked,
  disabled = false,
  label,
  onChange,
}: SwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`md-switch ${checked ? "md-switch--checked" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="md-switch__thumb">
        {checked && <Icon name="check" size="sm" style={{ fontSize: 16 }} />}
      </span>
    </button>
  );
}

/* ---------- M3 Segmented Button ---------- */
export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  icon?: string;
  disabled?: boolean;
}

interface SegmentedButtonProps<T extends string | number> {
  value: T;
  options: readonly SegmentedOption<T>[];
  disabled?: boolean;
  ariaLabel: string;
  onChange: (value: T) => void;
}

export function SegmentedButton<T extends string | number>({
  value,
  options,
  disabled = false,
  ariaLabel,
  onChange,
}: SegmentedButtonProps<T>) {
  return (
    <div className="md-segmented" role="radiogroup" aria-label={ariaLabel}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled || opt.disabled}
            className={`md-segmented__item ${
              selected ? "md-segmented__item--selected" : ""
            }`}
            onClick={() => {
              if (!selected) onChange(opt.value);
            }}
          >
            {selected ? (
              <Icon name="check" size="sm" />
            ) : opt.icon ? (
              <Icon name={opt.icon} size="sm" />
            ) : null}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- M3 Status Chip ---------- */
interface StatusChipProps {
  icon?: string;
  tone?: "default" | "primary" | "selected" | "tertiary" | "error";
  children: ReactNode;
}

export function StatusChip({
  icon,
  tone = "default",
  children,
}: StatusChipProps) {
  const toneClass = tone === "default" ? "" : `md-chip--${tone}`;
  return (
    <span className={`md-chip md-chip--static ${toneClass}`}>
      {icon && <Icon name={icon} size="sm" filled={tone !== "default"} />}
      <span>{children}</span>
    </span>
  );
}

/* ---------- M3 Basic Dialog ---------- */
interface DialogProps {
  open: boolean;
  icon?: string;
  title: string;
  children: ReactNode;
  actions: ReactNode;
  onClose: () => void;
}

export function Dialog({
  open,
  icon,
  title,
  children,
  actions,
  onClose,
}: DialogProps) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="md-dialog-scrim"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="md-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="md-dialog-title"
      >
        {icon && (
          <div className="md-dialog__icon">
            <Icon name={icon} size="lg" />
          </div>
        )}
        <h2 id="md-dialog-title" className="md-dialog__title">
          {title}
        </h2>
        <div className="md-dialog__body">{children}</div>
        <div className="md-dialog__actions">{actions}</div>
      </div>
    </div>
  );
}

/* ---------- M3 Snackbar ---------- */
interface SnackbarProps {
  noticeId?: number;
  message: string | null;
  severity?: "info" | "error";
  durationMs?: number;
  onDismiss: () => void;
}

export function Snackbar({
  noticeId,
  message,
  severity = "info",
  durationMs,
  onDismiss,
}: SnackbarProps) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const timeoutMs = durationMs ?? (severity === "error" ? 6000 : 4000);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => {
      onDismissRef.current();
    }, timeoutMs);
    return () => window.clearTimeout(timer);
  }, [noticeId, message, timeoutMs]);

  if (!message) return null;

  return (
    <div className="md-snackbar-host" role="status" aria-live="polite">
      <div
        key={noticeId ?? message}
        className={`md-snackbar ${
          severity === "error" ? "md-snackbar--error" : ""
        }`}
      >
        <span className="md-snackbar__text">{message}</span>
        <button
          type="button"
          className="md-snackbar__action"
          onClick={() => onDismissRef.current()}
        >
          关闭
        </button>
      </div>
    </div>
  );
}

/* ---------- M3 Linear Progress ---------- */
export function LinearProgress({ label }: { label?: string }) {
  return (
    <div
      className="md-linear-progress"
      role="progressbar"
      aria-label={label ?? "加载中"}
    >
      <div className="md-linear-progress__bar" />
    </div>
  );
}
