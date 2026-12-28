interface ErrorBadgeProps {
  message?: string;
}

/** Small red marker shown on a node that has validation violations. */
export function ErrorBadge({ message }: ErrorBadgeProps) {
  if (!message) return null;

  return (
    <span
      title={message}
      className="absolute -top-1.5 -right-1.5 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--danger)] text-[10px] leading-none font-bold text-white shadow-sm"
    >
      !
    </span>
  );
}
