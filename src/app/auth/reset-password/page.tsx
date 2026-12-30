"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Header } from "@/components/Header";
import { FormInput } from "@/components/ui/FormFields";
import {
  Lock,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";

const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(6, "La contraseña debe tener al menos 6 caracteres."),
    confirmPassword: z
      .string()
      .min(1, "Confirma tu nueva contraseña."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Las contraseñas no coinciden.",
  });

type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    mode: "onTouched",
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = async (values: ResetPasswordFormData) => {
    setError(null);
    if (!token) {
      setError("El enlace no contiene un token válido de recuperación.");
      return;
    }

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password: values.password }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "No se pudo restablecer la contraseña.");
      }

      setIsSuccess(true);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Ocurrió un error al restablecer la contraseña.",
      );
    }
  };

  if (!token) {
    return (
      <div className="w-full max-w-[420px] mx-auto bg-white border border-[#E6ECE9] rounded-3xl p-6 sm:p-8 shadow-xs space-y-5 text-center">
        <div className="w-11 h-11 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] text-primary flex items-center justify-center mx-auto">
          <AlertCircle className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-serif italic text-2xl sm:text-3xl font-bold text-[#111816]">
            Enlace no válido
          </h1>
          <p className="text-xs sm:text-sm text-[#52605B] leading-relaxed">
            No encontramos un token de recuperación válido. Solicita uno nuevo
            para continuar.
          </p>
        </div>
        <Link
          href="/auth/forgot-password"
          className="w-full py-3.5 px-6 rounded-full bg-primary hover:bg-primary-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <span>Solicitar nuevo enlace</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  const inputSurfaceClass =
    "!bg-white !border-[#E6ECE9] focus:!border-primary !py-2.5";

  return (
    <div className="w-full max-w-[420px] mx-auto bg-white border border-[#E6ECE9] rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
      <div className="text-center space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
          Seguridad
        </p>
        <h1 className="font-serif italic text-3xl font-bold text-[#111816] leading-tight">
          Nueva contraseña
        </h1>
        <p className="text-xs sm:text-sm text-[#52605B] leading-relaxed">
          Define y confirma tu nueva contraseña para acceder a Apolena.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {isSuccess ? (
        <div className="space-y-5">
          <div className="p-4 rounded-2xl bg-[#EBF2EE] border border-primary/20 text-primary text-xs space-y-1.5">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Contraseña actualizada</span>
            </div>
            <p className="text-[#111816]/80 leading-relaxed">
              Ya puedes iniciar sesión con tu nueva contraseña.
            </p>
          </div>

          <Link
            href="/auth/login"
            className="w-full py-3.5 px-6 rounded-full bg-primary hover:bg-primary-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>Iniciar sesión</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormInput
            label="Nueva contraseña"
            required
            type="password"
            autoComplete="new-password"
            placeholder="Mínimo 6 caracteres"
            icon={<Lock className="w-3.5 h-3.5 text-[#52605B]" />}
            className={inputSurfaceClass}
            error={errors.password?.message}
            {...register("password")}
          />

          <FormInput
            label="Confirmar nueva contraseña"
            required
            type="password"
            autoComplete="new-password"
            placeholder="Repite tu contraseña"
            icon={<Lock className="w-3.5 h-3.5 text-[#52605B]" />}
            className={inputSurfaceClass}
            error={errors.confirmPassword?.message}
            {...register("confirmPassword")}
          />

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 px-6 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Actualizando...</span>
              </>
            ) : (
              <>
                <span>Guardar contraseña</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <Header />
      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-14">
        <Suspense
          fallback={
            <div className="flex items-center gap-2 text-xs text-[#52605B]">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              <span>Cargando...</span>
            </div>
          }
        >
          <ResetPasswordForm />
        </Suspense>
      </main>
    </div>
  );
}
