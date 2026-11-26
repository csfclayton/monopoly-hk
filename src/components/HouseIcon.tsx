"use client";

import React from "react";

interface HouseIconProps {
  variant?: "house" | "hotel";
  size?: number;
  className?: string;
  title?: string;
}

/** 2D 小屋圖案：房屋＝綠色小屋，酒店＝紅色大屋（帶窗與門） */
export function HouseIcon({ variant = "house", size = 12, className = "", title }: HouseIconProps) {
  const isHotel = variant === "hotel";
  const roof = isHotel ? "#9f1239" : "#065f46";
  const wallTop = isHotel ? "#fb7185" : "#4ade80";
  const wallBottom = isHotel ? "#e11d48" : "#16a34a";
  const gid = `hg-${variant}`;

  return (
    <svg
      width={isHotel ? size * 1.35 : size}
      height={isHotel ? size * 1.2 : size}
      viewBox="0 0 24 22"
      className={`shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.55)] ${className}`}
      aria-label={title || (isHotel ? "酒店" : "房屋")}
      role="img"
    >
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={wallTop} />
          <stop offset="100%" stopColor={wallBottom} />
        </linearGradient>
      </defs>
      {/* 屋頂 */}
      <path d="M12 1.2 L23 10 L20.5 10 L12 3.6 L3.5 10 L1 10 Z" fill={roof} />
      {/* 牆身 */}
      <path d="M4 9.2 L12 3.4 L20 9.2 L20 21 L4 21 Z" fill={`url(#${gid})`} stroke={roof} strokeWidth="1.1" />
      {isHotel ? (
        <>
          <rect x="6.5" y="11" width="3" height="3" rx="0.5" fill="#fff7ed" />
          <rect x="14.5" y="11" width="3" height="3" rx="0.5" fill="#fff7ed" />
          <rect x="10.2" y="15" width="3.6" height="6" rx="0.6" fill="#fde68a" />
          <text x="12" y="10.3" textAnchor="middle" fontSize="4.2" fontWeight="900" fill="#fff">H</text>
        </>
      ) : (
        <>
          <rect x="6.6" y="12" width="3" height="3" rx="0.5" fill="#ecfdf5" />
          <rect x="13" y="14" width="3.6" height="7" rx="0.6" fill="#14532d" />
        </>
      )}
    </svg>
  );
}
