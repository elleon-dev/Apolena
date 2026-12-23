"use client";

import React from "react";

const SNOWFLAKES = [
  { left: "8%", size: 5, delay: "0s", duration: "12s", gold: false },
  { left: "19%", size: 4, delay: "2.5s", duration: "14s", gold: true },
  { left: "32%", size: 5, delay: "1s", duration: "13s", gold: false },
  { left: "48%", size: 4, delay: "3.5s", duration: "15s", gold: true },
  { left: "66%", size: 5, delay: "1.8s", duration: "13.5s", gold: false },
  { left: "82%", size: 4, delay: "4.2s", duration: "12.5s", gold: true },
  { left: "93%", size: 5, delay: "2s", duration: "14.5s", gold: false },
];

/**
 * Decoración navideña de estilo galería boutique (SVG fino + CSS GPU-only).
 * Solo visible en desktop (hidden lg:block) para mantener el viewport móvil
 * 100% despejado y cero impacto en LCP / GPU en celulares.
 */
export function HeroHolidayDecor() {
  return (
    <div
      aria-hidden="true"
      className="hidden lg:block pointer-events-none absolute inset-0 z-[5] overflow-hidden select-none"
    >
      {/* Adornos colgantes minimalistas dorados y borgoña en esquina superior izquierda */}
      <svg
        viewBox="0 0 260 150"
        fill="none"
        className="absolute top-0 left-6 w-56 h-auto opacity-80"
      >
        <g className="ap-ornament-sway" style={{ transformOrigin: "36px 0px" }}>
          <line
            x1="36"
            y1="0"
            x2="36"
            y2="54"
            stroke="#c6a26c"
            strokeWidth="1"
            strokeOpacity="0.8"
          />
          <path
            d="M36 52 L39.2 60.8 L48 64 L39.2 67.2 L36 76 L32.8 67.2 L24 64 L32.8 60.8 Z"
            fill="#d9b574"
            stroke="#94713F"
            strokeWidth="0.7"
          />
        </g>

        <g
          className="ap-ornament-sway"
          style={{ transformOrigin: "88px 0px", animationDelay: "1.1s" }}
        >
          <line
            x1="88"
            y1="0"
            x2="88"
            y2="76"
            stroke="#c6a26c"
            strokeWidth="1"
            strokeOpacity="0.75"
          />
          <rect x="84.5" y="75" width="7" height="4" rx="1" fill="#c6a26c" />
          <circle
            cx="88"
            cy="91"
            r="13"
            fill="#9B1C24"
            stroke="#d9b574"
            strokeWidth="1.2"
          />
          <circle cx="83.5" cy="86.5" r="3" fill="#ffffff" fillOpacity="0.28" />
        </g>

        <g
          className="ap-ornament-sway"
          style={{ transformOrigin: "138px 0px", animationDelay: "0.5s" }}
        >
          <line
            x1="138"
            y1="0"
            x2="138"
            y2="40"
            stroke="#c6a26c"
            strokeWidth="0.9"
            strokeOpacity="0.65"
          />
          <circle
            cx="138"
            cy="48"
            r="7.5"
            fill="#174B3D"
            stroke="#d9b574"
            strokeWidth="1.1"
          />
          <path
            d="M138 43.5 L139.3 46.7 L142.5 48 L139.3 49.3 L138 52.5 L136.7 49.3 L133.5 48 L136.7 46.7 Z"
            fill="#e6c88e"
          />
        </g>
      </svg>

      {/* Adornos colgantes en esquina superior derecha */}
      <svg
        viewBox="0 0 220 140"
        fill="none"
        className="absolute top-0 right-4 w-52 h-auto opacity-80"
      >
        <g
          className="ap-ornament-sway"
          style={{ transformOrigin: "92px 0px", animationDelay: "0.7s" }}
        >
          <line
            x1="92"
            y1="0"
            x2="92"
            y2="48"
            stroke="#e2c287"
            strokeWidth="1"
            strokeOpacity="0.85"
          />
          <path
            d="M92 46 L94.8 53.2 L102 56 L94.8 58.8 L92 66 L89.2 58.8 L82 56 L89.2 53.2 Z"
            fill="#f0d59c"
            stroke="#94713F"
            strokeWidth="0.7"
          />
        </g>

        <g
          className="ap-ornament-sway"
          style={{ transformOrigin: "150px 0px", animationDelay: "1.6s" }}
        >
          <line
            x1="150"
            y1="0"
            x2="150"
            y2="70"
            stroke="#e2c287"
            strokeWidth="1"
            strokeOpacity="0.8"
          />
          <rect x="146.5" y="69" width="7" height="4" rx="1" fill="#e2c287" />
          <circle
            cx="150"
            cy="85"
            r="12"
            fill="#9B1C24"
            stroke="#f0d59c"
            strokeWidth="1.2"
          />
          <circle cx="146" cy="80.5" r="2.8" fill="#ffffff" fillOpacity="0.3" />
        </g>
      </svg>

      {/* Partículas suaves sin box-shadow (composited GPU transform + opacity únicamente) */}
      {SNOWFLAKES.map((flake, i) => (
        <span
          key={i}
          className="ap-snow-particle absolute -top-3 rounded-full will-change-transform"
          style={{
            left: flake.left,
            width: `${flake.size}px`,
            height: `${flake.size}px`,
            backgroundColor: flake.gold
              ? "rgba(217, 181, 116, 0.72)"
              : "rgba(255, 255, 255, 0.8)",
            animationDuration: flake.duration,
            animationDelay: flake.delay,
          }}
        />
      ))}
    </div>
  );
}
