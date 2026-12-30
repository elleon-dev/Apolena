"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Header } from "@/components/Header";
import Footer from "@/components/Footer";
import { FormInput } from "@/components/ui/FormFields";
import { ArrowRight, PackageSearch, Search } from "lucide-react";

const trackLookupSchema = z.object({
  trackingId: z
    .string()
    .trim()
    .min(3, "Ingresa tu código de orden o Tracking ID (ej. ORD-2026-0004)."),
});

type TrackLookupFormValues = z.infer<typeof trackLookupSchema>;

export default function TrackLookupPage() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<TrackLookupFormValues>({
    resolver: zodResolver(trackLookupSchema),
    defaultValues: { trackingId: "" },
  });

  const onSubmit = (values: TrackLookupFormValues) => {
    const clean = values.trackingId.trim();
    if (!clean) return;
    router.push(`/track/${encodeURIComponent(clean)}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <Header />

      <main className="flex-1 flex items-center justify-center px-4 py-14 sm:py-20">
        <div className="max-w-lg w-full bg-white border border-[#E6ECE9] rounded-3xl p-7 sm:p-10 shadow-xs space-y-6">
          <div className="text-center space-y-2.5">
            <div className="w-12 h-12 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] text-primary flex items-center justify-center mx-auto">
              <PackageSearch className="w-6 h-6" />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              Seguimiento en tiempo real
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-[#111816]">
              Rastrea tu pedido
            </h1>
            <p className="text-xs sm:text-sm text-[#52605B] max-w-sm mx-auto leading-relaxed">
              Ingresa tu código de orden o Tracking ID para revisar el estado de
              fabricación y entrega.
            </p>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            noValidate
            className="space-y-4"
          >
            <FormInput
              label="Código de orden o Tracking ID"
              required
              icon={<Search className="w-3.5 h-3.5 text-[#52605B]" />}
              placeholder="Ej. ORD-2026-0004 o APO-2026-849201"
              autoComplete="off"
              className="!bg-white !border-[#E6ECE9] focus:!border-primary font-mono uppercase !py-3.5"
              error={errors.trackingId?.message}
              {...register("trackingId")}
            />

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 px-6 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Consultar estado</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-4 border-t border-[#E6ECE9] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#52605B]">
            <span>¿Tienes una cuenta en Apolena?</span>
            <Link
              href="/orders"
              className="font-semibold text-primary hover:underline"
            >
              Ver todos mis pedidos →
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
