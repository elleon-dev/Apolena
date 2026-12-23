"use client";

import React, { useState } from "react";
import { Check, Copy, ExternalLink, Info } from "lucide-react";

interface InAppBrowserAuthNoticeProps {
  appName: string | null;
  mode: "login" | "register";
}

export function InAppBrowserAuthNotice({
  appName,
  mode,
}: InAppBrowserAuthNoticeProps) {
  const [copied, setCopied] = useState(false);
  const label = appName || "esta aplicación";

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback silencioso si el WebView restringe el portapapeles
    }
  };

  return (
    <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 text-amber-950 text-xs space-y-2">
      <div className="flex items-start gap-2.5">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1 leading-relaxed">
          <p className="font-bold text-amber-950">
            Estás navegando desde {label}
          </p>
          <p className="text-[11px] text-amber-900">
            Google restringe el acceso rápido dentro del navegador interno de{" "}
            {label}.{" "}
            {mode === "register"
              ? "Crea tu cuenta con tu correo en 10 segundos aquí abajo,"
              : "Ingresa con tu correo y contraseña aquí abajo,"}{" "}
            o abre el enlace en Safari / Chrome si prefieres usar Google.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleCopyLink}
        className="w-full py-2 px-3 rounded-xl bg-white hover:bg-amber-100/60 border border-amber-300/80 text-amber-950 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-700" />
            <span>Enlace copiado · Pégalo en Safari o Chrome</span>
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5 text-amber-700" />
            <span>Copiar enlace para abrir en Safari / Chrome</span>
            <ExternalLink className="w-3 h-3 text-amber-600" />
          </>
        )}
      </button>
    </div>
  );
}
