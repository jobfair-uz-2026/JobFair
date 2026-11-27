import type { ReactNode } from 'react';

export default function Field({
  label, error, required, hint, children, className = '',
}: {
  label: string; error?: string; required?: boolean; hint?: string;
  children: ReactNode; className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label">
        {label}
        {required && <span className="text-red-600"> *</span>}
      </span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}
