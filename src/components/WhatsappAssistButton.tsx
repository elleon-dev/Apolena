"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";

function WhatsappIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M16.002 3.2c-7.058 0-12.8 5.742-12.8 12.8 0 2.255.59 4.455 1.71 6.394L3.1 28.9l6.678-1.752a12.75 12.75 0 0 0 6.224 1.618h.005c7.057 0 12.798-5.742 12.798-12.8 0-3.42-1.332-6.635-3.751-9.054A12.72 12.72 0 0 0 16.002 3.2Zm0 23.404h-.004a10.6 10.6 0 0 1-5.404-1.48l-.388-.23-3.963 1.04 1.058-3.863-.253-.402a10.576 10.576 0 0 1-1.622-5.669c0-5.85 4.76-10.61 10.614-10.61 2.834 0 5.498 1.104 7.5 3.109a10.54 10.54 0 0 1 3.104 7.503c0 5.851-4.76 10.602-10.642 10.602Zm5.82-7.943c-.319-.16-1.886-.93-2.179-1.037-.292-.106-.505-.16-.718.16-.212.319-.824 1.037-1.01 1.25-.186.213-.372.24-.691.08-.319-.16-1.347-.497-2.565-1.583-.948-.846-1.588-1.89-1.774-2.209-.186-.319-.02-.491.14-.65.143-.143.319-.372.478-.558.16-.186.213-.319.319-.532.106-.213.053-.399-.027-.558-.08-.16-.718-1.729-.984-2.368-.259-.622-.522-.538-.718-.548-.186-.01-.399-.01-.611-.01-.213 0-.558.08-.851.399-.292.319-1.116 1.09-1.116 2.66 0 1.569 1.143 3.085 1.302 3.298.16.213 2.25 3.436 5.45 4.818.761.329 1.355.525 1.819.672.764.243 1.46.209 2.01.127.613-.092 1.886-.771 2.152-1.516.266-.745.266-1.383.186-1.516-.08-.133-.292-.213-.611-.372Z" />
    </svg>
  );
}
import {
  buildWhatsappAssistUrl,
  DEFAULT_SUPPORT_WHATSAPP,
  type WhatsappAssistContext,
} from "@/lib/whatsapp-assist";

let cachedWhatsappPhone: string | null = null;
let inflightPhonePromise: Promise<string> | null = null;

function fetchSupportWhatsappOnce(): Promise<string> {
  if (cachedWhatsappPhone) return Promise.resolve(cachedWhatsappPhone);
  if (inflightPhonePromise) return inflightPhonePromise;

  inflightPhonePromise = fetch("/api/settings")
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const phone =
        typeof data?.supportWhatsapp === "string" &&
        data.supportWhatsapp.trim().length > 0
          ? data.supportWhatsapp.trim()
          : DEFAULT_SUPPORT_WHATSAPP;
      cachedWhatsappPhone = phone;
      return phone;
    })
    .catch(() => DEFAULT_SUPPORT_WHATSAPP)
    .finally(() => {
      inflightPhonePromise = null;
    });

  return inflightPhonePromise;
}

export interface WhatsappAssistButtonProps {
  context: WhatsappAssistContext;
  whatsappPhone?: string | null;
  variant?: "card" | "compact";
  className?: string;
  onAssistClick?: () => void;
}

export function WhatsappAssistButton({
  context,
  whatsappPhone,
  variant = "card",
  className = "",
  onAssistClick,
}: WhatsappAssistButtonProps) {
  const [resolvedPhone, setResolvedPhone] = useState<string>(
    whatsappPhone?.trim() || cachedWhatsappPhone || DEFAULT_SUPPORT_WHATSAPP,
  );

  useEffect(() => {
    if (whatsappPhone?.trim()) {
      setResolvedPhone(whatsappPhone.trim());
      cachedWhatsappPhone = whatsappPhone.trim();
      return;
    }
    let active = true;
    fetchSupportWhatsappOnce().then((phone) => {
      if (active) setResolvedPhone(phone);
    });
    return () => {
      active = false;
    };
  }, [whatsappPhone]);

  const href = useMemo(
    () => buildWhatsappAssistUrl(context, resolvedPhone),
    [context, resolvedPhone],
  );

  const isCheckout = context.stage === "checkout";

  if (variant === "compact") {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onAssistClick}
        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-emerald-50/80 hover:bg-emerald-100/70 border border-emerald-200/80 text-[#174B3D] transition-colors ${className}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-full bg-[#25D366] text-white flex items-center justify-center shrink-0 shadow-2xs">
            <WhatsappIcon className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold leading-tight truncate">
              {isCheckout
                ? "¿Prefieres pedirlo por WhatsApp?"
                : "¿Dudas sobre medida, marco o pago?"}
            </p>
            <p className="text-[10px] text-emerald-800/85 truncate">
              {isCheckout
                ? "Coordinamos por Yape, Plin o BCP con tu diseño listo"
                : "Consultar por WhatsApp con tu diseño cargado"}
            </p>
          </div>
        </div>
        <ExternalLink className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
      </a>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onAssistClick}
      className={`group flex items-center justify-between gap-3 w-full px-4 py-3 rounded-2xl bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200/90 text-left transition-all ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-9 h-9 rounded-full bg-[#25D366] group-hover:bg-[#1EBE5D] text-white flex items-center justify-center shrink-0 shadow-xs transition-colors">
          <WhatsappIcon className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#174B3D] leading-snug">
            {isCheckout
              ? "¿Prefieres pedirlo por WhatsApp? Te atendemos al instante"
              : "¿Dudas sobre medida o marco? Consultar por WhatsApp"}
          </p>
          <p className="text-[11px] text-emerald-900/75 leading-snug mt-0.5">
            {isCheckout
              ? "Enviamos tu diseño y total automáticamente para coordinar por Yape, Plin o transferencia."
              : "Enviamos tu configuración y precio automáticamente para ayudarte al instante."}
          </p>
        </div>
      </div>
      <ExternalLink className="w-4 h-4 text-emerald-700 shrink-0 group-hover:translate-x-0.5 transition-transform" />
    </a>
  );
}
