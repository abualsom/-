export function BrandMark({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <img
      src="/app-icon.png"
      alt="شعار نتحدى بقرآننا"
      className={`${className} rounded-2xl object-cover shadow-xs ring-1 ring-[var(--border-subtle)]`}
    />
  );
}
