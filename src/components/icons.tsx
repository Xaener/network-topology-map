type P = { size?: number }

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
})

export const ServerIcon = ({ size = 16 }: P) => (
  <svg {...base(size)}>
    <rect x="4" y="3.5" width="16" height="7" rx="1.5" />
    <rect x="4" y="13.5" width="16" height="7" rx="1.5" />
    <path d="M7.5 7h.01M7.5 17h.01M11 7h5M11 17h5" />
  </svg>
)

export const SwitchIcon = ({ size = 16 }: P) => (
  <svg {...base(size)}>
    <rect x="2.5" y="8" width="19" height="8" rx="1.5" />
    <path d="M6 12h1M9 12h1M12 12h1M15 12h1M18 12h.01M7 8V5.5M17 8V5.5M12 16v2.5" />
  </svg>
)

export const HandsetIcon = ({ size = 16 }: P) => (
  <svg {...base(size)}>
    <path d="M5.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 7 7l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 3.5 5.5a2 2 0 0 1 2-2z" />
  </svg>
)

export const ShieldIcon = ({ size = 16 }: P) => (
  <svg {...base(size)}>
    <path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
)

/** A licence: a certificate with a seal. */
export const SunIcon = ({ size = 16 }: P) => (
  <svg {...base(size)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
)

export const MoonIcon = ({ size = 16 }: P) => (
  <svg {...base(size)}>
    <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
  </svg>
)

/** An access point's signal. */
