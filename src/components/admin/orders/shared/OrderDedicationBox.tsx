"use client";

import React from "react";
import { Gift, Check, Copy } from "lucide-react";

interface OrderDedicationBoxProps {
  orderId: string;
  dedicationNote?: string | null;
  tallerNotes?: string | null;
  copiedDedicationId: string | null;
  onCopyDedication: (
    text: string,
    key: string,
    e?: React.MouseEvent,
  ) => void;
}

export function OrderDedicationBox({
  orderId,
  dedicationNote,
  tallerNotes,
  copiedDedicationId,
  onCopyDedication,
}: OrderDedicationBoxProps) {
  if (!dedicationNote && !tallerNotes) return null;

  return (
    <div className="space-y-1.5 text-stone-700">
      {dedicationNote && (
        <div className="bg-[#FFFBF2] p-3.5 rounded-2xl border border-[#E8DEC8] mt-2 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#174B3D]">
              <Gift className="w-4 h-4 text-[#c6a26c] shrink-0" />
              <span>Dedicatoria para Regalo (Tarjeta Taller):</span>
            </div>
            <button
              type="button"
              onClick={(e) =>
                onCopyDedication(dedicationNote, `modal-${orderId}`, e)
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-stone-50 border border-stone-200 text-[11px] font-semibold text-stone-700 shadow-2xs transition-all active:scale-95 cursor-pointer"
              title="Copiar dedicatoria al portapapeles"
            >
              {copiedDedicationId === `modal-${orderId}` ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700 font-bold">Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-stone-500" />
                  <span>Copiar</span>
                </>
              )}
            </button>
          </div>
          <p className="text-xs italic text-stone-700 font-serif bg-white/80 p-3 rounded-xl border border-[#E8DEC8]/80 whitespace-pre-wrap leading-relaxed">
            &ldquo;{dedicationNote}&rdquo;
          </p>
        </div>
      )}

      {tallerNotes && (
        <p className="text-stone-600 bg-white p-2 rounded-xl border border-cream-200 mt-1">
          <strong>Nota taller:</strong> {tallerNotes}
        </p>
      )}
    </div>
  );
}
