"use client";

import React from "react";
import {
  CreditCard,
  Mail,
  Megaphone,
  MessageCircle,
  Plug,
  ShieldCheck,
  Sparkles,
  Truck,
} from "lucide-react";
import type { IntegrationCategory } from "@/lib/integrations-service";

export interface IntegrationCatalogTemplate {
  slug: string;
  name: string;
  category: IntegrationCategory;
  description: string;
  envVarName: string;
  billingUrl: string;
  docsUrl?: string;
}

/**
 * Directorio extensible estilo CRM de servicios listos para conectar en Apolena.
 * Al pulsar "Conectar", pre-llena el modal con slug, categoría, descripción y enlaces oficiales.
 */
export const INTEGRATION_MARKETPLACE_TEMPLATES: IntegrationCatalogTemplate[] = [
  {
    slug: "whatsapp_cloud",
    name: "WhatsApp Cloud API",
    category: "messaging",
    description:
      "Notificaciones automáticas de órdenes, pagos verificados y tracking directo por WhatsApp.",
    envVarName: "WHATSAPP_CLOUD_ACCESS_TOKEN",
    billingUrl: "https://business.facebook.com/wa/manage/home/",
    docsUrl: "https://developers.facebook.com/docs/whatsapp/cloud-api",
  },
  {
    slug: "culqi",
    name: "Culqi Pagos",
    category: "payments",
    description:
      "Cobros con tarjetas de crédito/débito (Visa, Mastercard, Amex, Diners) y Yape automático en soles o dólares.",
    envVarName: "CULQI_SECRET_KEY",
    billingUrl: "https://panel.culqi.com/",
    docsUrl: "https://docs.culqi.com/",
  },
  {
    slug: "paypal",
    name: "PayPal Checkout",
    category: "payments",
    description:
      "Pagos internacionales en USD con tarjeta o saldo PayPal para expansión fuera de Perú.",
    envVarName: "PAYPAL_CLIENT_SECRET",
    billingUrl: "https://developer.paypal.com/dashboard/",
    docsUrl: "https://developer.paypal.com/docs/checkout/",
  },
  {
    slug: "pagoefectivo",
    name: "PagoEfectivo (CIP)",
    category: "payments",
    description:
      "Generación de código CIP para pagos en agentes, bodegas y banca por internet en Perú.",
    envVarName: "PAGOEFECTIVO_SECRET_KEY",
    billingUrl: "https://www.pagoefectivo.pe/",
    docsUrl: "https://docs.pagoefectivo.pe/",
  },
  {
    slug: "mercadopago",
    name: "Mercado Pago",
    category: "payments",
    description:
      "Pasarela regional para pagos con tarjeta, cuotas y expansión LATAM.",
    envVarName: "MERCADOPAGO_ACCESS_TOKEN",
    billingUrl: "https://www.mercadopago.com.pe/developers/panel",
    docsUrl: "https://www.mercadopago.com.pe/developers/es/docs",
  },
  {
    slug: "tiktok_events",
    name: "TikTok Events API",
    category: "marketing",
    description:
      "Tracking server-side de conversiones Purchase y ViewContent para TikTok Ads.",
    envVarName: "TIKTOK_EVENTS_ACCESS_TOKEN",
    billingUrl: "https://ads.tiktok.com/i18n/events_manager",
    docsUrl: "https://business-api.tiktok.com/portal/docs",
  },
  {
    slug: "stripe",
    name: "Stripe Payments",
    category: "payments",
    description:
      "Pagos internacionales con tarjeta, Apple Pay y Google Pay para expansión global.",
    envVarName: "STRIPE_SECRET_KEY",
    billingUrl: "https://dashboard.stripe.com/",
    docsUrl: "https://docs.stripe.com/",
  },
  {
    slug: "olva_courier",
    name: "Olva / Shalom API",
    category: "logistics",
    description:
      "Cotización automática de envíos a provincias y generación de guías de despacho.",
    envVarName: "COURIER_API_KEY",
    billingUrl: "https://www.olvacourier.com/",
  },
  {
    slug: "fal",
    name: "Fal.ai Studio",
    category: "ai_image",
    description:
      "Motor IA alternativo de respaldo para modelos Flux y generación artística rápida.",
    envVarName: "FAL_KEY",
    billingUrl: "https://fal.ai/dashboard/billing",
    docsUrl: "https://fal.ai/docs",
  },
];

interface IntegrationLogoProps {
  slug: string;
  category: IntegrationCategory;
  muted?: boolean;
  size?: "sm" | "md";
}

export function IntegrationBrandLogo({
  slug,
  category,
  muted = false,
  size = "md",
}: IntegrationLogoProps) {
  const key = slug.toLowerCase();
  const boxCls =
    size === "sm"
      ? "w-9 h-9 rounded-xl"
      : "w-11 h-11 rounded-2xl";
  const iconSize = size === "sm" ? "w-5 h-5" : "w-6 h-6";
  const mutedFilter = muted ? "grayscale opacity-65" : "";

  if (key === "openai") {
    return (
      <div
        className={`${boxCls} bg-stone-900 text-white flex items-center justify-center shrink-0 border border-stone-800 shadow-xs ${mutedFilter}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className={iconSize} fill="currentColor">
          <path d="M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.07 6.07 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9 5.98 5.98 0 0 0 4.5 2.01 6.06 6.06 0 0 0 5.77-4.21 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.73-7.07ZM13.26 22.43a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.8.8 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.49 4.5ZM3.6 18.3a4.47 4.47 0 0 1-.54-3.01l.14.09 4.78 2.76a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06L9.74 19.95a4.5 4.5 0 0 1-6.14-1.65ZM2.34 7.9a4.49 4.49 0 0 1 2.37-1.97V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0l-4.83-2.79A4.5 4.5 0 0 1 2.34 7.9Zm16.6 3.86-5.84-3.37 2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.5 4.5 0 0 1-.68 8.1v-5.68a.79.79 0 0 0-.4-.68Zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.69ZM8.31 12.86l-2.02-1.16a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08L8.7 5.46a.8.8 0 0 0-.39.68v6.72Zm1.1-2.37 2.6-1.5 2.6 1.5v3l-2.6 1.5-2.6-1.5v-3Z" />
        </svg>
      </div>
    );
  }

  if (key === "gemini") {
    return (
      <div
        className={`${boxCls} bg-gradient-to-br from-[#EEF4FF] to-[#E5ECFF] border border-[#C9DAFF] flex items-center justify-center shrink-0 shadow-xs ${mutedFilter}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className={iconSize}>
          <defs>
            <linearGradient id="apolena-gemini-g" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1A73E8" />
              <stop offset="55%" stopColor="#6E56CF" />
              <stop offset="100%" stopColor="#D946EF" />
            </linearGradient>
          </defs>
          <path
            fill="url(#apolena-gemini-g)"
            d="M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10Z"
          />
        </svg>
      </div>
    );
  }

  if (key === "resend") {
    return (
      <div
        className={`${boxCls} bg-stone-950 text-white border border-stone-800 flex items-center justify-center shrink-0 shadow-xs ${mutedFilter}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className={iconSize} fill="none">
          <path
            d="M5 18.5V5.5h7.4c2.8 0 4.6 1.55 4.6 3.95 0 1.95-1.15 3.3-3.1 3.75l3.6 5.3h-3.15l-3.25-4.95H7.8v4.95H5Zm2.8-7.4h4.3c1.35 0 2.1-.62 2.1-1.68 0-1.08-.75-1.67-2.1-1.67H7.8v3.35Z"
            fill="currentColor"
          />
        </svg>
      </div>
    );
  }

  if (key === "meta_capi") {
    return (
      <div
        className={`${boxCls} bg-[#EFF6FF] text-[#0866FF] border border-[#BFDBFE] flex items-center justify-center shrink-0 shadow-xs ${mutedFilter}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className={iconSize} fill="none">
          <path
            d="M4.2 15.8c0-3.2 1.85-7.6 4.15-7.6 1.55 0 2.6 1.5 3.65 3.25 1.05-1.75 2.1-3.25 3.65-3.25 2.3 0 4.15 4.4 4.15 7.6 0 1.55-.85 2.4-2.05 2.4-1.35 0-2.25-1.1-3.55-3.3l-1.15-1.95-1.05 1.8-1.15 1.95c-1.3 2.2-2.2 3.3-3.55 3.3-1.2 0-2.05-.85-2.05-2.4Z"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }

  if (key === "google_analytics") {
    return (
      <div
        className={`${boxCls} bg-[#FFF7ED] border border-[#FED7AA] flex items-center justify-center shrink-0 shadow-xs ${mutedFilter}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className={iconSize} fill="none">
          <rect x="16" y="4" width="4" height="16" rx="2" fill="#F9AB00" />
          <rect x="10" y="10" width="4" height="10" rx="2" fill="#E37400" />
          <circle cx="6" cy="18" r="2.2" fill="#E37400" />
        </svg>
      </div>
    );
  }

  if (key === "google_oauth") {
    return (
      <div
        className={`${boxCls} bg-white border border-stone-200 flex items-center justify-center shrink-0 shadow-xs ${mutedFilter}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className={iconSize}>
          <path
            fill="#4285F4"
            d="M21.8 12.23c0-.72-.06-1.41-.19-2.07H12v3.92h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.49Z"
          />
          <path
            fill="#34A853"
            d="M12 22c2.75 0 5.06-.91 6.75-2.47l-3.3-2.56c-.91.61-2.08.97-3.45.97-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64A10 10 0 0 0 12 22Z"
          />
          <path
            fill="#FBBC05"
            d="M6.3 13.74A6.01 6.01 0 0 1 6 12c0-.61.11-1.2.3-1.74V7.62H2.89A10 10 0 0 0 2 12c0 1.61.39 3.14 1.08 4.49l3.22-2.75Z"
          />
          <path
            fill="#EA4335"
            d="M12 6.06c1.5 0 2.84.51 3.9 1.52l2.92-2.92C17.05 3.02 14.75 2 12 2A10 10 0 0 0 2.89 7.62l3.41 2.64c.8-2.41 3.05-4.2 5.7-4.2Z"
          />
        </svg>
      </div>
    );
  }

  if (key === "whatsapp_cloud") {
    return (
      <div
        className={`${boxCls} bg-[#ECFDF5] text-[#16A34A] border border-[#BBF7D0] flex items-center justify-center shrink-0 ${mutedFilter}`}
        aria-hidden="true"
      >
        <MessageCircle className={iconSize} />
      </div>
    );
  }

  if (key === "tiktok_events") {
    return (
      <div
        className={`${boxCls} bg-stone-900 text-white border border-stone-800 flex items-center justify-center shrink-0 ${mutedFilter}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className={iconSize} fill="currentColor">
          <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5 2.59 2.59 0 0 1-2.59-2.59 2.59 2.59 0 0 1 2.59-2.59c.27 0 .53.04.77.12V9.66a5.7 5.7 0 0 0-.77-.05 5.68 5.68 0 0 0-5.68 5.68A5.68 5.68 0 0 0 9.86 21a5.68 5.68 0 0 0 5.68-5.68V9.02a7.3 7.3 0 0 0 4.28 1.38V7.31a4.28 4.28 0 0 1-3.22-1.49Z" />
        </svg>
      </div>
    );
  }

  if (key === "stripe") {
    return (
      <div
        className={`${boxCls} bg-[#EEF2FF] text-[#635BFF] border border-[#C7D2FE] flex items-center justify-center shrink-0 ${mutedFilter}`}
        aria-hidden="true"
      >
        <span className="font-serif font-bold text-lg leading-none">S</span>
      </div>
    );
  }

  if (key === "culqi" || key === "mercadopago" || key === "paypal" || key === "pagoefectivo") {
    return (
      <div
        className={`${boxCls} ${
          key === "culqi"
            ? "bg-[#FDF2F8] text-[#BE185D] border border-[#FBCFE8]"
            : key === "paypal"
              ? "bg-[#EFF6FF] text-[#003087] border border-[#BFDBFE]"
              : key === "pagoefectivo"
                ? "bg-[#FEFCE8] text-[#A16207] border border-[#FDE047]"
                : "bg-[#EFF6FF] text-[#009EE3] border border-[#BAE6FD]"
        } flex items-center justify-center shrink-0 ${mutedFilter}`}
        aria-hidden="true"
      >
        <CreditCard className={iconSize} />
      </div>
    );
  }

  if (key === "fal") {
    return (
      <div
        className={`${boxCls} bg-[#F5F3FF] text-[#6D28D9] border border-[#DDD6FE] flex items-center justify-center shrink-0 ${mutedFilter}`}
        aria-hidden="true"
      >
        <Sparkles className={iconSize} />
      </div>
    );
  }

  // Fallback limpio por categoría para cualquier integración nueva personalizada
  const categoryIconMap: Record<
    IntegrationCategory,
    { bg: string; icon: React.ReactNode }
  > = {
    ai_image: {
      bg: "bg-amber-50 text-amber-700 border-amber-200",
      icon: <Sparkles className={iconSize} />,
    },
    email: {
      bg: "bg-sky-50 text-sky-700 border-sky-200",
      icon: <Mail className={iconSize} />,
    },
    marketing: {
      bg: "bg-indigo-50 text-indigo-700 border-indigo-200",
      icon: <Megaphone className={iconSize} />,
    },
    auth: {
      bg: "bg-emerald-50 text-emerald-700 border-emerald-200",
      icon: <ShieldCheck className={iconSize} />,
    },
    payments: {
      bg: "bg-teal-50 text-teal-700 border-teal-200",
      icon: <CreditCard className={iconSize} />,
    },
    logistics: {
      bg: "bg-orange-50 text-orange-700 border-orange-200",
      icon: <Truck className={iconSize} />,
    },
    messaging: {
      bg: "bg-green-50 text-green-700 border-green-200",
      icon: <MessageCircle className={iconSize} />,
    },
    other: {
      bg: "bg-cream-100 text-stone-700 border-cream-300",
      icon: <Plug className={iconSize} />,
    },
  };

  const fallback = categoryIconMap[category] || categoryIconMap.other;
  return (
    <div
      className={`${boxCls} ${fallback.bg} border flex items-center justify-center shrink-0 ${mutedFilter}`}
      aria-hidden="true"
    >
      {fallback.icon}
    </div>
  );
}
