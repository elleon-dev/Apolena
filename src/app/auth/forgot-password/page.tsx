"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Header } from "@/components/Header";
import { FormInput } from "@/components/ui/FormFields";
import {
  Mail,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "El correo electrónico es obligatorio.")
    .email("Ingresa un correo electrónico válido."),
});

type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;

export default function ForgotPasswordPage() {
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: "onTouched",
    defaultValues: { email: "" },
  });

  const onSubmit = async (values: ForgotPasswordFormData) => {
    setError(null);
    setErrorCode(null);
    setSuccessMessage(null);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: values.email.trim().toLowerCase() }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (typeof data.code === "string") {
          setErrorCode(data.code);
        }
        throw new Error(data.error || "No se pudo procesar la solicitud.");
      }

      setSuccessMessage(
        data.message ||
          "Te enviamos un enlace seguro a tu correo para restablecer tu contraseña.",
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Ocurrió un error de conexión.",
      );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <Header />

      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-[420px] mx-auto bg-white border border-[#E6ECE9] rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="text-center space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              Recuperar acceso
            </p>
            <h1 className="font-serif italic text-3xl font-bold text-[#111816] leading-tight">
              Recuperar contraseña
            </h1>
            <p className="text-xs sm:text-sm text-[#52605B] leading-relaxed">
              Ingresa tu correo y te enviaremos un enlace para crear una nueva
              contraseña.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p className="leading-relaxed">{error}</p>
                {errorCode === "USER_NOT_FOUND" && (
                  <Link
                    href="/auth/register"
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    <span>Crear una cuenta gratis</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                )}
              </div>
            </div>
          )}

          {successMessage ? (
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-[#EBF2EE] border border-primary/20 text-primary text-xs space-y-1.5">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Enlace enviado</span>
                </div>
                <p className="text-[#111816]/80 leading-relaxed">
                  {successMessage}
                </p>
              </div>

              <Link
                href="/auth/login"
                className="w-full py-3.5 px-6 rounded-full bg-primary hover:bg-primary-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Volver a iniciar sesión</span>
              </Link>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit(onSubmit)}
              className="space-y-4"
              noValidate
            >
              <FormInput
                label="Correo electrónico"
                required
                type="email"
                autoComplete="email"
                placeholder="tu@correo.com"
                icon={<Mail className="w-3.5 h-3.5 text-[#52605B]" />}
                className="!bg-white !border-[#E6ECE9] focus:!border-primary !py-2.5"
                error={errors.email?.message}
                {...register("email")}
              />

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 px-6 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Enviando enlace...</span>
                  </>
                ) : (
                  <>
                    <span>Enviar enlace</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="text-center pt-3 border-t border-[#E6ECE9]">
                <Link
                  href="/auth/login"
                  className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Volver a iniciar sesión</span>
                </Link>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
