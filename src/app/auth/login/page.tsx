"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Header } from "@/components/Header";
import { FormInput } from "@/components/ui/FormFields";
import { InAppBrowserAuthNotice } from "@/components/InAppBrowserAuthNotice";
import {
  detectInAppBrowser,
  type InAppBrowserInfo,
} from "@/lib/in-app-browser";
import { setCachedSessionUser } from "@/lib/client-session";
import {
  AlertCircle,
  ArrowRight,
  Loader2,
  Lock,
  Mail,
  PackageCheck,
} from "lucide-react";

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "El correo electrónico es obligatorio.")
    .email("Ingresa un correo electrónico válido."),
  password: z
    .string()
    .min(1, "La contraseña es obligatoria.")
    .min(6, "La contraseña debe tener al menos 6 caracteres."),
});

type LoginFormData = z.infer<typeof loginSchema>;

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl =
    searchParams.get("callbackUrl") || searchParams.get("next");

  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [inAppBrowser, setInAppBrowser] = useState<InAppBrowserInfo>({
    isInApp: false,
    appName: null,
  });

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    mode: "onTouched",
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const currentEmail = watch("email");

  useEffect(() => {
    if (typeof window === "undefined") return;
    setInAppBrowser(detectInAppBrowser());

    const qEmail = searchParams.get("email");
    if (qEmail) {
      setValue("email", qEmail, { shouldDirty: false });
    }

    const urlError = searchParams.get("error");
    if (urlError) {
      setError(urlError);
    }

    const hasHashToken = window.location.hash.includes("access_token=");
    const hasCode = searchParams.get("code");
    if (hasHashToken || hasCode) {
      const targetCallback = `/auth/callback${window.location.search}${window.location.hash}`;
      router.replace(targetCallback);
    }
  }, [router, searchParams, setValue]);

  const handleGoogleLogin = () => {
    setError(null);
    setIsGoogleLoading(true);
    const targetUrl = new URL("/api/auth/google", window.location.origin);
    if (callbackUrl) {
      targetUrl.searchParams.set("callbackUrl", callbackUrl);
    }
    window.location.href = targetUrl.toString();
  };

  const onSubmit = async (data: LoginFormData) => {
    setError(null);
    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: data.email, password: data.password }),
      });
      const resData = await res.json();
      if (!res.ok) {
        setError(resData.error || "Error al iniciar sesión.");
        return;
      }
      if (resData.user) {
        setCachedSessionUser(resData.user);
      }
      const isAdmin =
        resData.user?.role === "admin" || resData.user?.role === "super_admin";
      const safeCallbackUrl =
        callbackUrl &&
        !isAdmin &&
        (callbackUrl.startsWith("/dashboard") ||
          callbackUrl.startsWith("/admin"))
          ? "/orders"
          : callbackUrl;
      const target =
        safeCallbackUrl ||
        resData.redirectTo ||
        (isAdmin ? "/dashboard" : "/orders");
      router.push(target);
      router.refresh();
    } catch {
      setError("Error de conexión con el servidor.");
    } finally {
      setIsLoading(false);
    }
  };

  const isCheckoutFlow = callbackUrl?.includes("checkout");
  const trimmedEmail = currentEmail?.trim() || "";
  const registerLinkHref = callbackUrl
    ? `/auth/register?callbackUrl=${encodeURIComponent(callbackUrl)}${trimmedEmail ? `&email=${encodeURIComponent(trimmedEmail)}` : ""}`
    : "/auth/register";
  const inputSurfaceClass =
    "!bg-white !border-[#E6ECE9] focus:!border-primary !py-2.5";

  return (
    <div className="w-full max-w-[420px] mx-auto bg-white border border-[#E6ECE9] rounded-3xl p-6 sm:p-8 shadow-xs space-y-5">
      <div className="text-center space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
          Cuenta Apolena
        </p>
        <h1 className="font-serif italic text-3xl font-bold text-[#111816] leading-tight">
          Iniciar sesión
        </h1>
        <p className="text-xs sm:text-sm text-[#52605B]">
          Accede para ver tus pedidos y seguimiento en tiempo real.
        </p>
      </div>

      {isCheckoutFlow && (
        <div className="p-3.5 rounded-2xl bg-[#EBF2EE] border border-primary/20 text-primary text-xs flex items-start gap-2.5">
          <PackageCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong>Tus datos de envío están guardados.</strong> Inicia sesión o
            crea tu cuenta para continuar.
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {inAppBrowser.isInApp ? (
        <InAppBrowserAuthNotice appName={inAppBrowser.appName} mode="login" />
      ) : (
        <>
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={isGoogleLoading || isLoading}
            className="w-full py-3 px-5 rounded-full bg-white hover:bg-[#F6F8F7] border border-[#E6ECE9] disabled:opacity-60 text-[#111816] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
          >
            {isGoogleLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                <span>Redirigiendo a Google...</span>
              </>
            ) : (
              <>
                <GoogleIcon />
                <span>Continuar con Google</span>
              </>
            )}
          </button>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-[#E6ECE9] w-full" />
            <span className="bg-white px-3 text-[11px] font-medium text-[#7E8B86] uppercase tracking-wider shrink-0">
              o con tu correo
            </span>
            <div className="border-t border-[#E6ECE9] w-full" />
          </div>
        </>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormInput
          label="Correo electrónico"
          required
          type="email"
          autoComplete="email"
          placeholder="tu@correo.com"
          icon={<Mail className="w-3.5 h-3.5 text-[#52605B]" />}
          className={inputSurfaceClass}
          error={errors.email?.message}
          {...register("email")}
        />

        <div className="space-y-1.5">
          <FormInput
            label="Contraseña"
            required
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            icon={<Lock className="w-3.5 h-3.5 text-[#52605B]" />}
            className={inputSurfaceClass}
            error={errors.password?.message}
            {...register("password")}
          />
          <div className="flex justify-end">
            <Link
              href="/auth/forgot-password"
              className="text-xs font-semibold text-primary hover:underline"
            >
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full py-3.5 px-6 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Verificando acceso...</span>
            </>
          ) : (
            <>
              <span>Iniciar sesión</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </form>

      <p className="text-center text-xs text-[#52605B] pt-1">
        ¿Aún no tienes cuenta?{" "}
        <Link
          href={registerLinkHref}
          className="text-primary font-semibold hover:underline"
        >
          Crear cuenta
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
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
          <LoginForm />
        </Suspense>
      </main>
    </div>
  );
}
