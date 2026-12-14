import React from 'react';

type BadgeVariant = 'success' | 'warning' | 'error' | 'secondary';

interface BadgeProps {
  variant: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  success: 'bg-success-container text-on-success-container',
  warning: 'bg-warning-container text-on-warning-container',
  error: 'bg-light-error-container text-light-on-error-container',
  secondary: 'bg-light-secondary-container text-light-on-secondary-container',
};

export function Badge({ variant, children, className = '' }: BadgeProps) {
  return (
    <span
      role="status"
      className={`inline-flex items-center px-gutter-sm py-gutter-xs rounded-full whitespace-nowrap shrink-0 ${VARIANT_CLASSES[variant]} ${className}`}
    >
      <span className="font-label text-label-md">{children}</span>
    </span>
  );
}
