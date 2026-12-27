"use client";

import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, Loader2, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { FormInput } from "@/components/ui/FormFields";
import { normalizeLeadPhone } from "@/lib/lead-capture";

const leadEmailSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Ingresa tu correo electrónico para ver tus propuestas.")
    .email("Ingresa un correo electrónico válido (ej. tu@correo.com)."),
  phone: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((val) => {
      if (!val) return true;
      return Boolean(normalizeLeadPhone(val));
    }, "Ingresa un celular WhatsApp válido de 9 dígitos (ej. 999 888 777) o déjalo vacío."),
});

type LeadEmailFormValues = z.infer<typeof leadEmailSchema>;

export interface LeadEmailGateModalProps {
  isOpen: boolean;
  previewImageUrl?: string | null;
  themeName?: string | null;
  variantCount?: number;
  badgeText?: string;
  headingText?: string;
  ctaLabel?: string;
  onSubmitEmail: (email: string, phone?: string | null) => Promise<void> | void;
}

/**
 * Pantalla de desbloqueo de primera vez (Opción A).
 * Se muestra únicamente cuando el visitante aún no tiene correo registrado
 * (ni sesión activa ni correo guardado en localStorage/checkout).
 */
export function LeadEmailGateModal({
  isOpen,
  previewImageUrl = null,
  themeName = null,
  variantCount = 2,
  badgeText,
  headingText,
  ctaLabel,
  onSubmitEmail,
}: LeadEmailGateModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LeadEmailFormValues>({
    resolver: zodResolver(leadEmailSchema) as any,
    mode: "onTouched",
    defaultValues: { email: "", phone: "" },
  });

  if (!isOpen) return null;

  const onValid = async (values: LeadEmailFormValues) => {
    setServerError(null);
    try {
      const cleanPhone = normalizeLeadPhone(values.phone);
      await onSubmitEmail(values.email.trim().toLowerCase(), cleanPhone);
    } catch (err: any) {
      setServerError(
        err?.message || "No pudimos guardar tu correo. Intenta nuevamente.",
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-email-gate-title"
      className="fixed inset-0 z-[90] bg-[#0e261f]/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#FFFBF2] border border-[#E8DEC8] shadow-[0_24px_70px_rgba(14,38,31,0.45)] overflow-hidden">
        {/* Teaser visual difuminado del retrato recién generado */}
        <div className="relative h-44 sm:h-48 w-full bg-[#174B3D] overflow-hidden flex items-center justify-center">
          {previewImageUrl ? (
            <img
              src={previewImageUrl}
              alt="Vista previa lista para desbloquear"
              className="w-full h-full object-cover object-center blur-md scale-110 opacity-85 select-none pointer-events-none"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#174B3D] via-[#123B30] to-[#0D2B23]" />
          )}

          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#FFFBF2] via-[#174B3D]/35 to-[#174B3D]/55"
          />

          <div className="relative z-10 flex flex-col items-center gap-2 text-center px-4">
            <span className="w-12 h-12 rounded-2xl bg-[#FFFBF2]/95 border border-[#c6a26c]/70 text-[#174B3D] flex items-center justify-center shadow-lg">
              <Lock className="w-5 h-5 text-[#94713F]" />
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#174B3D]/95 text-[#f4dcab] border border-[#e6c88e]/50 text-[11px] font-bold uppercase tracking-wider shadow-sm">
              <Sparkles className="w-3 h-3 text-[#f0d59c]" />
              <span>
                {badgeText ||
                  (variantCount > 1
                    ? `¡Tus ${variantCount} propuestas están listas!`
                    : "¡Tu retrato está listo!")}
              </span>
            </span>
          </div>
        </div>

        {/* Formulario de 1 solo campo (sin contraseña) */}
        <div className="px-6 pt-4 pb-6 sm:px-7 sm:pb-7 space-y-4">
          <div className="text-center space-y-1.5">
            <h2
              id="lead-email-gate-title"
              className="font-serif text-2xl font-bold text-[#174B3D] leading-tight"
            >
              {headingText ||
                `¿A qué correo guardamos ${
                  themeName ? `tu retrato ${themeName}` : "tus propuestas"
                }?`}
            </h2>
            <p className="text-xs sm:text-[13px] text-stone-600 leading-relaxed">
              Ingresa tu correo para desbloquear tu vista previa ahora y poder
              retomarla cuando quieras sin perder tu avance.
            </p>
          </div>

          <form onSubmit={handleSubmit(onValid)} noValidate className="space-y-3">
            <FormInput
              label="Tu correo electrónico"
              required
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="Ej. valeria@gmail.com"
              error={errors.email?.message || serverError || undefined}
              {...register("email")}
            />

            <FormInput
              label="WhatsApp (opcional)"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="Ej. 999 888 777"
              helperText="Opcional · Te enviamos tu enlace y ayuda rápida por Yape, Plin o tarjeta."
              error={errors.phone?.message}
              {...register("phone")}
            />

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 px-5 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] active:scale-[0.99] disabled:opacity-70 text-white text-sm font-bold shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Desbloqueando...</span>
                </>
              ) : (
                <>
                  <span>{ctaLabel || "Ver mis propuestas ahora"}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-stone-500 pt-0.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#174B3D] shrink-0" />
            <span>Solo esta vez · Sin contraseña · Sin spam</span>
          </div>
        </div>
      </div>
    </div>
  );
}
