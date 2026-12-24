import React from "react";

export type PaymentBrandId =
  | "visa"
  | "mastercard"
  | "amex"
  | "diners"
  | "yape";

interface PaymentBrandBadgeProps {
  brand: PaymentBrandId;
  size?: "sm" | "md" | "lg";
}

const SIZE_CLASSES: Record<"sm" | "md" | "lg", string> = {
  sm: "h-7 px-2 rounded-md",
  md: "h-9 px-2.5 rounded-lg",
  lg: "h-12 sm:h-14 px-4 sm:px-5 rounded-xl",
};

const SVG_HEIGHT: Record<"sm" | "md" | "lg", string> = {
  sm: "h-3.5",
  md: "h-4",
  lg: "h-5 sm:h-6",
};

/**
 * Logotipos oficiales en formato vectorial / asset local optimizado
 * para los medios de pago activos en Culqi Checkout v4.
 */
export function PaymentBrandBadge({
  brand,
  size = "sm",
}: PaymentBrandBadgeProps) {
  const boxCls = SIZE_CLASSES[size];
  const hCls = SVG_HEIGHT[size];

  if (brand === "visa") {
    return (
      <span
        title="Visa"
        aria-label="Visa"
        className={`inline-flex items-center justify-center bg-white border border-stone-200/90 shadow-2xs shrink-0 ${boxCls}`}
      >
        <svg
          viewBox="0 0 24 24"
          className={`${hCls} w-auto`}
          fill="#1434CB"
          role="img"
          aria-hidden="true"
        >
          <path d="M9.112 8.262L5.97 15.758H3.92L2.374 9.775c-.094-.368-.175-.503-.461-.658C1.447 8.864.677 8.627 0 8.479l.046-.217h3.3a.904.904 0 01.894.764l.817 4.338 2.018-5.102zm8.033 5.049c.008-1.979-2.736-2.088-2.717-2.972.006-.269.262-.555.822-.628a3.66 3.66 0 011.913.336l.34-1.59a5.207 5.207 0 00-1.814-.333c-1.917 0-3.266 1.02-3.278 2.479-.012 1.079.963 1.68 1.698 2.04.756.367 1.01.603 1.006.931-.005.504-.602.725-1.16.734-.975.015-1.54-.263-1.992-.473l-.351 1.642c.453.208 1.289.39 2.156.398 2.037 0 3.37-1.006 3.377-2.564m5.061 2.447H24l-1.565-7.496h-1.656a.883.883 0 00-.826.55l-2.909 6.946h2.036l.405-1.12h2.488zm-2.163-2.656l1.02-2.815.588 2.815zm-8.16-4.84l-1.603 7.496H8.34l1.605-7.496z" />
        </svg>
      </span>
    );
  }

  if (brand === "mastercard") {
    return (
      <span
        title="Mastercard"
        aria-label="Mastercard"
        className={`inline-flex items-center justify-center bg-white border border-stone-200/90 shadow-2xs shrink-0 ${boxCls}`}
      >
        <svg
          viewBox="0 0 36 22"
          className={`${hCls} w-auto`}
          role="img"
          aria-hidden="true"
        >
          <circle cx="13" cy="11" r="9" fill="#EB001B" />
          <circle cx="23" cy="11" r="9" fill="#F79E1B" />
          <path
            fill="#FF5F00"
            d="M18 3.92a8.99 8.99 0 0 0 0 14.16 8.99 8.99 0 0 0 0-14.16Z"
          />
        </svg>
      </span>
    );
  }

  if (brand === "amex") {
    return (
      <span
        title="American Express"
        aria-label="American Express"
        className={`inline-flex items-center justify-center bg-[#016FD0] border border-[#015BB0] shadow-2xs shrink-0 ${boxCls}`}
      >
        <svg
          viewBox="0 0 56 20"
          className={`${size === "sm" ? "h-3" : size === "md" ? "h-3.5" : "h-4 sm:h-5"} w-auto`}
          role="img"
          aria-hidden="true"
        >
          <text
            x="28"
            y="14.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"
            fontWeight="900"
            fontSize="12.5"
            letterSpacing="0.8"
          >
            AMEX
          </text>
        </svg>
      </span>
    );
  }

  if (brand === "diners") {
    return (
      <span
        title="Diners Club"
        aria-label="Diners Club"
        className={`inline-flex items-center justify-center gap-1.5 bg-white border border-stone-200/90 shadow-2xs shrink-0 ${boxCls}`}
      >
        <svg
          viewBox="0 0 24 24"
          className={`${hCls} w-auto`}
          fill="#004C97"
          role="img"
          aria-hidden="true"
        >
          <path d="M16.506 11.982a6.026 6.026 0 0 0-3.866-5.618V17.6a6.025 6.025 0 0 0 3.866-5.618zM8.33 17.598V6.365a6.03 6.03 0 0 0-3.863 5.617 6.028 6.028 0 0 0 3.863 5.616zm2.156-15.113A9.497 9.497 0 0 0 .99 11.982a9.495 9.495 0 0 0 9.495 9.494c5.245 0 9.495-4.25 9.496-9.494a9.499 9.499 0 0 0-9.496-9.497Zm-.023 19.888C4.723 22.4 0 17.75 0 12.09 0 5.905 4.723 1.626 10.463 1.627h2.69C18.822 1.627 24 5.903 24 12.09c0 5.658-5.176 10.283-10.848 10.283" />
        </svg>
        {size === "lg" && (
          <span className="text-[11px] sm:text-xs font-bold tracking-tight text-[#004C97] leading-none">
            Diners Club
          </span>
        )}
      </span>
    );
  }

  return (
    <span
      title="Yape"
      aria-label="Yape"
      className={`inline-flex items-center justify-center bg-white border border-stone-200/90 shadow-2xs shrink-0 ${boxCls}`}
    >
      <img
        src="/images/payments/yape.png"
        alt="Yape"
        loading="lazy"
        className={`${size === "sm" ? "h-5" : size === "md" ? "h-6" : "h-8 sm:h-9"} w-auto object-contain`}
      />
    </span>
  );
}

export function CulqiWordmark({ className = "h-4 w-auto" }: { className?: string }) {
  return (
    <img
      src="/images/payments/culqi.svg"
      alt="Culqi"
      loading="lazy"
      className={className}
    />
  );
}

/**
 * Mapea los nombres de badges devueltos por el backend (ej. "Visa", "Yape automático")
 * hacia identificadores de logotipos visuales oficiales.
 */
export function resolvePaymentBrandFromBadge(badge: string): PaymentBrandId | null {
  const normalized = badge.trim().toLowerCase();
  if (normalized.includes("visa")) return "visa";
  if (normalized.includes("master")) return "mastercard";
  if (normalized.includes("amex") || normalized.includes("american")) return "amex";
  if (normalized.includes("diners")) return "diners";
  if (normalized.includes("yape")) return "yape";
  return null;
}
