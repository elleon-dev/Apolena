"use client";

import React from "react";
import { RefreshCw } from "lucide-react";

type StudioActionVariant = "outline" | "soft" | "primary";
type StudioActionSize = "sm" | "md";

interface StudioActionButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: React.ReactNode;
  label: string;
  variant?: StudioActionVariant;
  size?: StudioActionSize;
}

const VARIANT_STYLES: Record<StudioActionVariant, string> = {
  outline:
    "bg-white hover:bg-[#FAF0E4] border border-[#D9C7AE] text-[#174B3D]",
  soft: "bg-cream-50 hover:bg-cream-100 border border-cream-200 text-stone-700",
  primary:
    "bg-[#174B3D] hover:bg-[#11392E] border border-[#174B3D] text-white shadow-xs",
};

const SIZE_STYLES: Record<StudioActionSize, string> = {
  sm: "px-3 py-1.5 text-[11px]",
  md: "px-3.5 py-1.5 text-xs",
};

export function StudioActionButton({
  icon,
  label,
  variant = "outline",
  size = "md",
  className = "",
  type = "button",
  ...rest
}: StudioActionButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${VARIANT_STYLES[variant]} ${SIZE_STYLES[size]} ${className}`}
      {...rest}
    >
      {icon && <span className="shrink-0 flex items-center">{icon}</span>}
      <span>{label}</span>
    </button>
  );
}

interface ChangePhotoButtonProps
  extends Omit<StudioActionButtonProps, "icon" | "label"> {
  label?: string;
}

export function ChangePhotoButton({
  label = "Cambiar foto",
  ...rest
}: ChangePhotoButtonProps) {
  return (
    <StudioActionButton
      icon={<RefreshCw className="w-3.5 h-3.5 text-[#94713F]" />}
      label={label}
      variant="outline"
      {...rest}
    />
  );
}
