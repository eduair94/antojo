import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 20, ...rest }: IconProps): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    focusable: false,
    ...rest,
  };
}

export function SearchIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 5 5" />
    </svg>
  );
}

export function PinIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.4" />
    </svg>
  );
}

export function ChevronIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function ArrowIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export function ExternalIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M14 5h5v5M19 5l-8 8M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4" />
    </svg>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  );
}

export function StarIcon(props: IconProps) {
  return (
    <svg {...base({ ...props, fill: 'currentColor', strokeWidth: 1 })}>
      <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z" />
    </svg>
  );
}

export function LocateIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      <circle cx="12" cy="12" r="7" />
    </svg>
  );
}

/** The red laurel medal that marks the best rung of a ladder. */
export function Medal({ rank }: { rank: number }) {
  return (
    <svg className="medal" viewBox="0 0 64 64" width="52" height="52" aria-hidden="true" focusable="false">
      <circle cx="32" cy="32" r="22" fill="var(--ember)" stroke="var(--gilt-light)" strokeWidth="2.5" />
      <g fill="none" stroke="var(--gilt-light)" strokeWidth="2" strokeLinecap="round">
        <path d="M14 44c-6-8-6-18 0-26" />
        <path d="M50 44c6-8 6-18 0-26" />
        <path d="M11 37l5 1M10 30l5 2M12 23l4 3M53 37l-5 1M54 30l-5 2M52 23l-4 3" />
      </g>
      <text x="32" y="39" textAnchor="middle" fontSize="19" fontStyle="italic" fontWeight="800" fill="var(--enamel-light)" fontFamily="var(--font-serif), serif">
        {rank}º
      </text>
    </svg>
  );
}

/** Painted swash under the wordmark. */
export function Swash(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 200 18" preserveAspectRatio="none" aria-hidden="true" focusable="false" {...props}>
      <path d="M4 12C40 4 90 2 196 6c-60 2-120 5-170 11" fill="var(--ember)" />
    </svg>
  );
}
