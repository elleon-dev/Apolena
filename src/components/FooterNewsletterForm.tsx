"use client";

import React, { useState } from "react";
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
      <div className="flex items-center gap-2 p-3 rounded-2xl bg-[#11382D] border border-[#c6a26c]/40 text-xs">
        <CheckCircle2 className="w-4 h-4 text-[#c6a26c] shrink-0" />
        <span className="font-medium text-white/95">
          {responseMsg || "¡Gracias! Te avisaremos de promociones exclusivas."}
        </span>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-1.5"
      noValidate
    >
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="email"
          autoComplete="email"
          disabled={isLoading}
          placeholder="tu@correo.com"
          aria-invalid={Boolean(errors.email)}
          className="w-full px-3.5 py-2.5 rounded-full bg-[#11382D] border border-[#c6a26c]/40 text-xs text-white placeholder-white/50 focus:outline-none focus:border-[#c6a26c] disabled:opacity-60"
          {...register("email")}
        />
        <button
          type="submit"
          disabled={isLoading}
          className="px-4 py-2.5 rounded-full bg-[#c6a26c] hover:bg-[#b58f56] text-[#174B3D] text-xs font-extrabold uppercase tracking-wider shadow-sm transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5 min-w-[78px]"
        >
          {isLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            "Enviar"
          )}
        </button>
      </div>
      {errors.email?.message ? (
        <div className="[&_p]:text-amber-300 [&_svg]:text-amber-300">
          <FormFieldError message={errors.email.message} />
        </div>
      ) : serverError ? (
        <p className="text-[11px] text-amber-300 font-medium pl-1">
          {serverError}
        </p>
      ) : null}
    </form>
  );
}
