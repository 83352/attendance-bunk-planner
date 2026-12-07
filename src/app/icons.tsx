/**
 * The site's few drawn icons: one 16-unit grid, square caps, the same stroke everywhere,
 * coloured by currentColor. Decorative by default (the control or text beside them carries the name).
 */
type IconProps = { className?: string; size?: number };

function Icon({ className = '', size = 14, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="square" strokeLinejoin="miter" className={`inline-block shrink-0 ${className}`}>
      {children}
    </svg>
  );
}

export const CheckIcon = (props: IconProps) => <Icon {...props}><path d="M2.5 8.5 6.5 12.5 13.5 3.5" /></Icon>;
export const CrossIcon = (props: IconProps) => <Icon {...props}><path d="M3.5 3.5 12.5 12.5M12.5 3.5 3.5 12.5" /></Icon>;
export const ChevronLeftIcon = (props: IconProps) => <Icon {...props}><path d="M10 2.5 4.5 8 10 13.5" /></Icon>;
export const ChevronRightIcon = (props: IconProps) => <Icon {...props}><path d="M6 2.5 11.5 8 6 13.5" /></Icon>;
export const ChevronDownIcon = (props: IconProps) => <Icon {...props}><path d="M2.5 6 8 11.5 13.5 6" /></Icon>;
