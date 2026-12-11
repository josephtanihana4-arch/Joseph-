interface ProviderBadgeProps {
  shortCode: string;
  accentHex: string;
  size?: 'sm' | 'md';
}

export function ProviderBadge({ shortCode, accentHex, size = 'md' }: ProviderBadgeProps) {
  const dimensions = size === 'sm' ? 'w-7 h-7 text-[11px]' : 'w-9 h-9 text-xs';
  return (
    <span
      className={`${dimensions} inline-flex items-center justify-center rounded-lg font-mono font-semibold text-white shrink-0 select-none`}
      style={{ backgroundColor: accentHex }}
      aria-hidden="true"
    >
      {shortCode}
    </span>
  );
}
