"use client";

import React from "react";
import { Check, Heart, Share2 } from "lucide-react";

interface CharacterSocialActionsProps {
  characterId: string;
  characterName: string;
  likes: number;
  shares: number;
  liked: boolean;
  copied?: boolean;
  onToggleLike: () => void;
  onShare: () => void;
  size?: "sm" | "md" | "lg";
  className?: string;
}

function formatCompact(n: number): string {
  const safe = Math.max(0, Math.floor(Number(n) || 0));
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (safe >= 1_000) {
    return `${(safe / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return String(safe);
}

/**
 * Barra vertical flotante estilo TikTok (solo Likes + Compartir)
 * pensada para superponerse en tarjetas de personajes y vista ampliada sin obstruir el retrato.
 */
export function CharacterSocialActions({
  characterName,
  likes,
  shares,
  liked,
  copied = false,
  onToggleLike,
  onShare,
  size = "sm",
  className = "",
}: CharacterSocialActionsProps) {
  const iconCls =
    size === "lg"
      ? "w-6 h-6"
      : size === "md"
        ? "w-5 h-5"
        : "w-4 h-4";
  const btnSizeCls =
    size === "lg"
      ? "w-11 h-11"
      : size === "md"
        ? "w-9 h-9"
        : "w-7 h-7";
  const textCls =
    size === "lg"
      ? "text-xs"
      : size === "md"
        ? "text-[11px]"
        : "text-[10px]";
  const gapCls = size === "lg" ? "gap-3" : size === "md" ? "gap-2.5" : "gap-1.5";

  return (
    <div
      className={`flex flex-col items-center ${gapCls} z-20 select-none ${className}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {/* Botón Like (Corazón) */}
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggleLike();
        }}
        aria-label={
          liked
            ? `Quitar me gusta a ${characterName}`
            : `Dar me gusta a ${characterName}`
        }
        aria-pressed={liked}
        title={liked ? "Te gusta este estilo" : "Dar me gusta"}
        className="group/like flex flex-col items-center gap-0.5 cursor-pointer focus:outline-none"
      >
        <span
          className={`${btnSizeCls} rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-xs border border-white/15 flex items-center justify-center shadow-md transition-transform duration-150 active:scale-125 group-hover/like:scale-110`}
        >
          <Heart
            className={`${iconCls} transition-all duration-200 ${
              liked
                ? "fill-rose-500 text-rose-500 scale-110 drop-shadow-[0_1px_6px_rgba(244,63,94,0.65)]"
                : "text-white fill-white/15 drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]"
            }`}
          />
        </span>
        <span
          className={`${textCls} font-bold text-white leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] tabular-nums`}
        >
          {formatCompact(likes)}
        </span>
      </button>

      {/* Botón Compartir */}
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onShare();
        }}
        aria-label={`Compartir estilo ${characterName}`}
        title={copied ? "Enlace copiado" : "Compartir estilo"}
        className="group/share relative flex flex-col items-center gap-0.5 cursor-pointer focus:outline-none"
      >
        <span
          className={`${btnSizeCls} rounded-full ${
            copied
              ? "bg-emerald-600/90 border-emerald-300/60"
              : "bg-black/45 hover:bg-black/65 border-white/15"
          } backdrop-blur-xs border flex items-center justify-center shadow-md transition-transform duration-150 active:scale-110 group-hover/share:scale-110`}
        >
          {copied ? (
            <Check className={`${iconCls} text-white stroke-[2.5]`} />
          ) : (
            <Share2
              className={`${iconCls} text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)]`}
            />
          )}
        </span>
        <span
          className={`${textCls} font-bold text-white leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] tabular-nums`}
        >
          {copied ? "Copiado" : formatCompact(shares)}
        </span>
      </button>
    </div>
  );
}
