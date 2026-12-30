"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { CheckCircle2, Loader2 } from "lucide-react";
import { FormFieldError } from "@/components/ui/FormFields";

const newsletterSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Ingresa tu correo electrónico.")
    .email("Ingresa un correo electrónico válido."),
});

type NewsletterFormData = z.infer<typeof newsletterSchema>;

export default function FooterNewsletterForm() {
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [responseMsg, setResponseMsg] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<NewsletterFormData>({
    resolver: zodResolver(newsletterSchema),
    mode: "onTouched",
  });

  const onSubmit = async (values: NewsletterFormData) => {
    setIsLoading(true);
    setServerError(null);

    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: values.email, source: "footer" }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "No se pudo registrar tu suscripción.");
      }

      setIsSubscribed(true);
      setResponseMsg(
        data.message || "¡Gracias! Te avisaremos de promociones exclusivas.",
      );
    } catch (err: unknown) {
      setServerError(
        err instanceof Error
          ? err.message
          : "Error al procesar tu solicitud.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (isSubscribed) {
    return (
      <div className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-white/[0.08] border border-white/15 text-xs">
        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        <span className="font-medium text-white/95">
          {responseMsg || "¡Gracias! Te avisaremos de promociones exclusivas."}
        </span>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-2.5"
      noValidate
    >
      <div className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="email"
          autoComplete="email"
          disabled={isLoading}
          placeholder="Introduce tu correo electrónico"
          aria-invalid={Boolean(errors.email)}
          className="w-full h-11 px-4 rounded-full bg-white/[0.06] border border-white/15 text-xs sm:text-sm text-white placeholder-white/45 focus:outline-none focus:border-white/50 disabled:opacity-60 transition-colors"
          {...register("email")}
        />
        <button
          type="submit"
          disabled={isLoading}
          className="h-11 px-6 rounded-full bg-white hover:bg-[#EBF2EE] text-[#111816] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5 shrink-0"
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            "Suscribirse"
          )}
        </button>
      </div>
      {errors.email?.message ? (
        <div className="[&_p]:text-rose-300 [&_svg]:text-rose-300">
          <FormFieldError message={errors.email.message} />
        </div>
      ) : serverError ? (
        <p className="text-[11px] text-rose-300 font-medium pl-1">
          {serverError}
        </p>
      ) : (
        <p className="text-[11px] text-white/50 leading-snug pl-1">
          Al suscribirte aceptas recibir novedades de Apolena. Puedes darte de
          baja cuando quieras.{" "}
          <Link
            href="/privacidad"
            className="underline underline-offset-2 text-white/70 hover:text-white transition-colors"
          >
            Política de privacidad
          </Link>
        </p>
      )}
    </form>
  );
}
