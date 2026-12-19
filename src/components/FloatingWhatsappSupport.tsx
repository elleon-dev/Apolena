import React from "react";

interface FloatingWhatsappSupportProps {
  supportWhatsapp?: string | null;
}

function buildSupportWhatsappHref(phone?: string | null): string | null {
  const digits = (phone || "").replace(/\D/g, "");
  if (!digits) return null;
  const full = digits.length === 9 ? `51${digits}` : digits;
  const text = encodeURIComponent(
    "Hola Apolena, tengo una consulta sobre sus cuadros personalizados.",
  );
  return `https://wa.me/${full}?text=${text}`;
}

/**
 * Botón flotante ligero de soporte por WhatsApp en el Home (0 KB JS cliente).
 * Lee el número dinámicamente desde platform_settings sin hardcodearlo.
 */
export default function FloatingWhatsappSupport({
  supportWhatsapp = null,
}: FloatingWhatsappSupportProps) {
  const href = buildSupportWhatsappHref(supportWhatsapp);
  if (!href) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="¿Dudas? Escríbenos por WhatsApp"
      className="fixed bottom-20 right-4 lg:bottom-5 lg:right-5 z-40 group inline-flex items-center justify-center w-12 h-12 lg:w-14 lg:h-14 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] active:scale-95 text-white shadow-[0_8px_24px_rgba(37,211,102,0.38)] border border-white/25 transition-all"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none hidden lg:inline-flex items-center whitespace-nowrap absolute right-full mr-3 px-3 py-1.5 rounded-full bg-[#174B3D] text-[#FFFBF2] text-xs font-semibold shadow-md opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150"
      >
        ¿Dudas? Escríbenos
      </span>
      <svg
        viewBox="0 0 32 32"
        fill="currentColor"
        aria-hidden="true"
        className="w-6 h-6 lg:w-7 lg:h-7 shrink-0"
      >
        <path d="M16.002 3.2c-7.058 0-12.8 5.742-12.8 12.8 0 2.255.59 4.455 1.71 6.394L3.1 28.9l6.678-1.752a12.75 12.75 0 0 0 6.224 1.618h.005c7.057 0 12.798-5.742 12.798-12.8 0-3.42-1.332-6.635-3.751-9.054A12.72 12.72 0 0 0 16.002 3.2Zm0 23.404h-.004a10.6 10.6 0 0 1-5.404-1.48l-.388-.23-3.963 1.04 1.058-3.863-.253-.402a10.576 10.576 0 0 1-1.622-5.669c0-5.85 4.76-10.61 10.614-10.61 2.834 0 5.498 1.104 7.5 3.109a10.54 10.54 0 0 1 3.104 7.503c0 5.851-4.76 10.602-10.642 10.602Zm5.82-7.943c-.319-.16-1.886-.93-2.179-1.037-.292-.106-.505-.16-.718.16-.212.319-.824 1.037-1.01 1.25-.186.213-.372.24-.691.08-.319-.16-1.347-.497-2.565-1.583-.948-.846-1.588-1.89-1.774-2.209-.186-.319-.02-.491.14-.65.143-.143.319-.372.478-.558.16-.186.213-.319.319-.532.106-.213.053-.399-.027-.558-.08-.16-.718-1.729-.984-2.368-.259-.622-.522-.538-.718-.548-.186-.01-.399-.01-.611-.01-.213 0-.558.08-.851.399-.292.319-1.116 1.09-1.116 2.66 0 1.569 1.143 3.085 1.302 3.298.16.213 2.25 3.436 5.45 4.818.761.329 1.355.525 1.819.672.764.243 1.46.209 2.01.127.613-.092 1.886-.771 2.152-1.516.266-.745.266-1.383.186-1.516-.08-.133-.292-.213-.611-.372Z" />
      </svg>
    </a>
  );
}
