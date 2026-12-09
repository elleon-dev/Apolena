"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ExternalLink, MessageCircle } from "lucide-react";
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
}

export function WhatsappAssistButton({
  context,
  whatsappPhone,
  variant = "card",
  className = "",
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
        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-emerald-50/80 hover:bg-emerald-100/70 border border-emerald-200/80 text-[#174B3D] transition-colors ${className}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-full bg-[#174B3D] text-white flex items-center justify-center shrink-0">
            <MessageCircle className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold leading-tight truncate">
              {isCheckout
                ? "¿Dudas antes de pagar? Escríbenos"
                : "¿Dudas sobre medida o marco?"}
            </p>
            <p className="text-[10px] text-emerald-800/80 truncate">
              Consultar por WhatsApp con tu diseño cargado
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
      className={`group flex items-center justify-between gap-3 w-full px-4 py-3 rounded-2xl bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200/90 text-left transition-all ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-9 h-9 rounded-full bg-[#174B3D] group-hover:bg-[#123b30] text-white flex items-center justify-center shrink-0 shadow-xs transition-colors">
          <MessageCircle className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#174B3D] leading-snug">
            {isCheckout
              ? "¿Tienes dudas antes de pagar? Consultar por WhatsApp"
              : "¿Dudas sobre medida o marco? Consultar por WhatsApp"}
          </p>
          <p className="text-[11px] text-emerald-900/75 leading-snug mt-0.5">
            Enviamos tu configuración y precio automáticamente para ayudarte al
            instante.
          </p>
        </div>
      </div>
      <ExternalLink className="w-4 h-4 text-emerald-700 shrink-0 group-hover:translate-x-0.5 transition-transform" />
    </a>
  );
}
