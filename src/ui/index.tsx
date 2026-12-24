import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  className = '',
  ...props
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]';
  const sz = size === 'sm' ? 'min-h-[36px] px-3 text-xs' : 'min-h-[40px] md:min-h-[38px] px-4 text-sm';
  const vr =
    variant === 'primary'
      ? 'bg-[var(--accent)] text-white hover:opacity-90'
      : variant === 'danger'
        ? 'bg-[var(--error)] text-white hover:opacity-90'
        : variant === 'ghost'
          ? 'bg-transparent text-[var(--text)] hover:bg-[var(--surface-2)]'
          : 'bg-[var(--surface-2)] text-[var(--text)] border border-[var(--border)] hover:opacity-90';
  return <button className={`${base} ${sz} ${vr} ${className}`} {...props} />;
};

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
}

export const IconButton: React.FC<IconButtonProps> = ({
  label,
  active = false,
  className = '',
  children,
  ...props
}) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={`inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-lg transition-colors cursor-pointer ${
      active
        ? 'bg-[var(--accent)] text-white'
        : 'text-[var(--text)] hover:bg-[var(--surface-2)]'
    } ${className}`}
    {...props}
  >
    {children}
  </button>
);

export interface TabOption {
  id: string;
  label: string;
  count?: number;
}

export const Tabs: React.FC<{
  options: readonly TabOption[];
  value: string;
  onChange: (id: string) => void;
}> = ({ options, value, onChange }) => (
  <div role="tablist" className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-1 gap-1">
    {options.map((opt) => {
      const selected = opt.id === value;
      return (
        <button
          key={opt.id}
          role="tab"
          type="button"
          aria-selected={selected}
          onClick={() => onChange(opt.id)}
          className={`min-h-[36px] px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            selected
              ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm'
              : 'text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          {opt.label}
          {opt.count !== undefined ? ` (${opt.count})` : ''}
        </button>
      );
    })}
  </div>
);

export const Field: React.FC<{
  label: string;
  hint?: string;
  children: React.ReactNode;
}> = ({ label, hint, children }) => (
  <label className="flex flex-col gap-1.5 text-sm text-[var(--text)]">
    <span className="font-medium text-xs text-[var(--text-muted)]">{label}</span>
    {children}
    {hint ? <span className="text-xs text-[var(--text-muted)]">{hint}</span> : null}
  </label>
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  className = '',
  ...props
}) => (
  <select
    className={`min-h-[38px] rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm text-[var(--text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${className}`}
    {...props}
  />
);

export const Panel: React.FC<{
  title?: string;
  actions?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}> = ({ title, actions, className = '', children }) => (
  <section className={`rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 ${className}`}>
    {title || actions ? (
      <header className="mb-3 flex items-center justify-between gap-2">
        {title ? <h2 className="text-sm font-semibold text-[var(--text)]">{title}</h2> : <div />}
        {actions}
      </header>
    ) : null}
    {children}
  </section>
);

export const Dialog: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({ open, title, onClose, footer, children }) => {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--text)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-semibold">{title}</h3>
          <IconButton label="Đóng" onClick={onClose}>
            ✕
          </IconButton>
        </div>
        <div className="text-sm text-[var(--text-muted)]">{children}</div>
        {footer ? <div className="mt-4 flex justify-end gap-2">{footer}</div> : null}
      </div>
    </div>
  );
};

export const Toast: React.FC<{
  message: string | null;
  tone?: 'info' | 'success' | 'warning' | 'error';
  onDismiss?: () => void;
}> = ({ message, tone = 'info', onDismiss }) => {
  if (!message) return null;
  const border =
    tone === 'success'
      ? 'border-[var(--success)]'
      : tone === 'warning'
        ? 'border-[var(--warning)]'
        : tone === 'error'
          ? 'border-[var(--error)]'
          : 'border-[var(--accent)]';
  return (
    <div
      role="status"
      className={`fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-lg border-l-4 ${border} bg-[var(--surface)] px-4 py-3 text-sm text-[var(--text)] shadow-lg border border-[var(--border)]`}
    >
      <span>{message}</span>
      {onDismiss ? (
        <button
          type="button"
          className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          onClick={onDismiss}
        >
          Đóng
        </button>
      ) : null}
    </div>
  );
};

export const Progress: React.FC<{
  value: number;
  label?: string;
}> = ({ value, label }) => {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="w-full">
      {label ? (
        <div className="mb-1 flex justify-between text-xs text-[var(--text-muted)]">
          <span>{label}</span>
          <span>{pct}%</span>
        </div>
      ) : null}
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
        <div
          className="h-full bg-[var(--accent)] transition-all duration-150"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center">
    <h3 className="text-sm font-semibold text-[var(--text)]">{title}</h3>
    <p className="mt-1 max-w-sm text-xs text-[var(--text-muted)]">{description}</p>
    {action ? <div className="mt-4">{action}</div> : null}
  </div>
);
