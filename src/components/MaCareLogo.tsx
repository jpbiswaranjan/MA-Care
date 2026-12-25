import React from 'react';

interface MaCareLogoProps {
  size?: number;
  className?: string;
}

/**
 * Renders the exact official Ma Care clinic logo provided by the owner,
 * preserving its original colours, proportions, and lettering.
 */
export const MaCareLogo: React.FC<MaCareLogoProps> = ({
  size = 40,
  className = '',
}) => (
  <span
    style={{ width: size, height: size }}
    className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-black/5 ${className}`}
  >
    <img
      src="/assets/aistudio/image_8b44d224.png"
      alt="Ma Care official logo"
      width={size}
      height={size}
      className="h-full w-full scale-[1.03] object-cover"
      decoding="async"
    />
  </span>
);
