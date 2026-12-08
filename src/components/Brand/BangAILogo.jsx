import React from 'react';

/**
 * Official Bang AI Brand Mark (#ff4f00 rounded/circular badge with crisp white lightning bolt).
 * Replaces generic AI sparkles / robot icons across Chat, Dashboard, Sidebar, Navbar & Canvas.
 */
export function BangAILogo({
  size = 28,
  rounded,
  circle = false,
  gradient = false,
  shadow = true,
  title = 'Bang AI',
  style = {}
}) {
  const radius = circle ? '50%' : (rounded !== undefined ? rounded : Math.max(6, Math.round(size * 0.28)));
  const iconSize = Math.max(11, Math.round(size * 0.56));

  return (
    <span
      title={title}
      aria-label={title}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: typeof radius === 'number' ? `${radius}px` : radius,
        background: gradient
          ? 'linear-gradient(135deg, #ff5a1f 0%, #e04500 100%)'
          : '#ff4f00',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        boxShadow: shadow ? '0 3px 10px rgba(255, 79, 0, 0.34)' : 'none',
        ...style
      }}
    >
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 24 24"
        fill="#fffefb"
        stroke="#fffefb"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
      </svg>
    </span>
  );
}

/**
 * Bare monochrome/colored lightning SVG icon for inline buttons & tabs where no badge box is desired.
 */
export function BangAIBoltIcon({ size = 14, color = 'currentColor', filled = true, style = {} }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? color : 'none'}
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0, ...style }}
    >
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

export default BangAILogo;
