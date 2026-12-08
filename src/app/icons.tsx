/**
 * The site's few drawn icons: one 16-unit grid, square caps, coloured by currentColor.
 * The stroke is scaled against the size so every icon draws a 2px line, at 12px or 19px alike.
 * Decorative by default: the control or text beside them carries the name.
 */
type IconProps = { className?: string; size?: number };

function Icon({ className = '', size = 16, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={32 / size}
      strokeLinecap="square"
      strokeLinejoin="miter"
      className={`inline-block shrink-0 ${className}`}
    >
      {children}
    </svg>
  );
}

export const CheckIcon = (props: IconProps) => <Icon {...props}><path d="M3 8.5 6.5 12 13 4.5" /></Icon>;
export const CrossIcon = (props: IconProps) => <Icon {...props}><path d="M4 4l8 8M12 4l-8 8" /></Icon>;
/** Bunked: a ring, half filled (attended some periods of the day, not all). */
export const HalfIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="8" cy="8" r="5" />
    <path d="M8 3a5 5 0 0 0 0 10z" fill="currentColor" stroke="none" />
  </Icon>
);
/** Light and dark, for the header's switch: a sun with eight short rays, and a crescent. */
export const SunIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="8" cy="8" r="2.75" />
    <path d="M8 1.5v1M8 13.5v1M1.5 8h1M13.5 8h1M3.4 3.4l.7.7M11.9 11.9l.7.7M3.4 12.6l.7-.7M11.9 4.1l.7-.7" />
  </Icon>
);
export const MoonIcon = (props: IconProps) => <Icon {...props}><path d="M13.5 9.6A5.75 5.75 0 1 1 6.4 2.5a4.6 4.6 0 0 0 7.1 7.1z" strokeLinejoin="round" /></Icon>;
export const ChevronLeftIcon = (props: IconProps) => <Icon {...props}><path d="M10 3 5 8l5 5" /></Icon>;
export const ChevronRightIcon = (props: IconProps) => <Icon {...props}><path d="M6 3l5 5-5 5" /></Icon>;
export const ChevronDownIcon = (props: IconProps) => <Icon {...props}><path d="M3 6l5 5 5-5" /></Icon>;
/** The planner: a calendar page with its two rings. */
export const CalendarIcon = (props: IconProps) => <Icon {...props}><path d="M2.5 3.5h11v10h-11zM2.5 7h11M5.5 1.5v3M10.5 1.5v3" /></Icon>;
export const HelpIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="8" cy="8" r="6.75" />
    <path d="M5.9 6.2c0-1.2.9-2 2.1-2s2.1.8 2.1 1.95c0 1.7-2.1 1.6-2.1 3.15" />
    <path d="M8 11.9v.01" />
  </Icon>
);
export const InfoIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="8" cy="8" r="6.75" />
    <path d="M8 7.4v3.9" />
    <path d="M8 4.75v.01" />
  </Icon>
);
