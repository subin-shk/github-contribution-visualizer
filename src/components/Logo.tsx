/** Mark: a peak and a tower sharing one baseline, the two worlds the app draws. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#0f1a35" />
      <path d="M3 25 L11 11 L15.5 18 L18 14 L23 25 Z" fill="#2dd4bf" />
      <path d="M11 11 L13.2 14.8 L11.8 14.2 L10.6 15.4 L9.4 14.2 Z" fill="#e6fffb" />
      <rect x="21" y="9" width="6" height="16" rx="1" fill="#a78bfa" />
      <rect x="22.5" y="11.5" width="1.2" height="1.6" fill="#fde68a" />
      <rect x="24.6" y="14.5" width="1.2" height="1.6" fill="#fde68a" />
      <rect x="22.5" y="18" width="1.2" height="1.6" fill="#fde68a" />
      <path d="M3 25 H29" stroke="#60a5fa" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
