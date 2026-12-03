"use client";

import React from "react";

const SNOWFLAKES = [
  { left: "6%", size: 5, delay: "0s", duration: "11s", gold: false },
  { left: "14%", size: 4, delay: "2.5s", duration: "14s", gold: true },
  { left: "23%", size: 6, delay: "1s", duration: "12s", gold: false },
  { left: "34%", size: 4, delay: "4s", duration: "13s", gold: true },
  { left: "46%", size: 5, delay: "0.8s", duration: "15s", gold: false },
  { left: "58%", size: 4, delay: "3.2s", duration: "11.5s", gold: true },
  { left: "69%", size: 6, delay: "1.8s", duration: "13.5s", gold: false },
  { left: "79%", size: 4, delay: "5s", duration: "12.5s", gold: true },
  { left: "88%", size: 5, delay: "2s", duration: "14.5s", gold: false },
  { left: "94%", size: 4, delay: "3.7s", duration: "10.5s", gold: true },
];

/**
 * Decoración navideña y de Año Nuevo de estilo galería boutique (SVG fino + CSS puro).
 * 100% pointer-events-none, cero impacto en LCP y respeta prefers-reduced-motion.
 */
export function HeroHolidayDecor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[5] overflow-hidden select-none"
    >
      {/* Adornos colgantes minimalistas dorados y borgoña en esquina superior izquierda */}
      <svg
        viewBox="0 0 260 150"
        fill="none"
        className="hidden sm:block absolute top-0 left-2 lg:left-6 w-48 lg:w-60 h-auto opacity-85"
      >
        {/* Hilo 1 + Estrella dorada */}
        <g className="ap-ornament-sway" style={{ transformOrigin: "36px 0px" }}>
          <line x1="36" y1="0" x2="36" y2="54" stroke="#c6a26c" strokeWidth="1" strokeOpacity="0.8" />
          <path
            d="M36 52 L39.2 60.8 L48 64 L39.2 67.2 L36 76 L32.8 67.2 L24 64 L32.8 60.8 Z"
            fill="#d9b574"
            stroke="#94713F"
            strokeWidth="0.7"
          />
        </g>

        {/* Hilo 2 + Esfera borgoña/dorada */}
        <g
          className="ap-ornament-sway"
          style={{ transformOrigin: "88px 0px", animationDelay: "1.1s" }}
        >
          <line x1="88" y1="0" x2="88" y2="76" stroke="#c6a26c" strokeWidth="1" strokeOpacity="0.75" />
          <rect x="84.5" y="75" width="7" height="4" rx="1" fill="#c6a26c" />
          <circle cx="88" cy="91" r="13" fill="#9B1C24" stroke="#d9b574" strokeWidth="1.2" />
          <circle cx="83.5" cy="86.5" r="3" fill="#ffffff" fillOpacity="0.28" />
        </g>

        {/* Hilo 3 + Destello pequeño dorado */}
        <g
          className="ap-ornament-sway"
          style={{ transformOrigin: "138px 0px", animationDelay: "0.5s" }}
        >
          <line x1="138" y1="0" x2="138" y2="40" stroke="#c6a26c" strokeWidth="0.9" strokeOpacity="0.65" />
          <circle cx="138" cy="48" r="7.5" fill="#174B3D" stroke="#d9b574" strokeWidth="1.1" />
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
        className="hidden lg:block absolute top-0 right-4 w-52 h-auto opacity-85"
      >
        <g
          className="ap-ornament-sway"
          style={{ transformOrigin: "92px 0px", animationDelay: "0.7s" }}
        >
          <line x1="92" y1="0" x2="92" y2="48" stroke="#e2c287" strokeWidth="1" strokeOpacity="0.85" />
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
          <line x1="150" y1="0" x2="150" y2="70" stroke="#e2c287" strokeWidth="1" strokeOpacity="0.8" />
          <rect x="146.5" y="69" width="7" height="4" rx="1" fill="#e2c287" />
          <circle cx="150" cy="85" r="12" fill="#9B1C24" stroke="#f0d59c" strokeWidth="1.2" />
          <circle cx="146" cy="80.5" r="2.8" fill="#ffffff" fillOpacity="0.3" />
        </g>
      </svg>

      {/* Partículas suaves de nieve y destellos dorados (CSS puro) */}
      {SNOWFLAKES.map((flake, i) => (
        <span
          key={i}
          className="ap-snow-particle absolute -top-3 rounded-full"
          style={{
            left: flake.left,
            width: `${flake.size}px`,
            height: `${flake.size}px`,
            backgroundColor: flake.gold
              ? "rgba(217, 181, 116, 0.75)"
              : "rgba(255, 255, 255, 0.85)",
            boxShadow: flake.gold
              ? "0 0 6px rgba(217, 181, 116, 0.6)"
              : "0 0 6px rgba(255, 255, 255, 0.7)",
            animationDuration: flake.duration,
            animationDelay: flake.delay,
          }}
        />
      ))}
    </div>
  );
}
