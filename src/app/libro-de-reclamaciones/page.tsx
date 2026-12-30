"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import {
  FormCheckbox,
  FormInput,
  FormSelect,
  FormTextarea,
} from "@/components/ui/FormFields";
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Printer,
  Info,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";

const claimFormSchema = z
  .object({
    consumer_name: z
      .string()
      .trim()
      .min(3, "Ingresa tu nombre completo (nombres y apellidos)."),
    document_type: z.enum(["DNI", "CE", "RUC", "Pasaporte"]),
    document_number: z
      .string()
      .trim()
      .min(6, "Ingresa un número de documento válido."),
    email: z
      .string()
      .trim()
      .min(1, "Ingresa tu correo electrónico.")
      .email("Ingresa un correo electrónico válido."),
    phone: z
      .string()
      .trim()
      .refine(
        (val) => val.replace(/\D/g, "").length >= 7,
        "Ingresa un teléfono o WhatsApp válido.",
      ),
    address: z
      .string()
      .trim()
      .min(5, "Ingresa tu domicilio completo."),
    department: z.string().trim().min(2, "Ingresa tu departamento."),
    province: z.string().trim().optional(),
    district: z.string().trim().min(2, "Ingresa tu distrito."),
    is_minor: z.boolean(),
    parent_name: z.string().trim().optional(),
    contracted_type: z.enum(["producto", "servicio"]),
    claim_amount: z.string().trim().optional(),
    order_code: z.string().trim().optional(),
    claim_type: z.enum(["reclamo", "queja"]),
    description: z
      .string()
      .trim()
      .min(15, "Describe con mayor detalle los hechos (mínimo 15 caracteres)."),
    consumer_request: z
      .string()
      .trim()
      .min(10, "Indica el pedido concreto que solicitas (mínimo 10 caracteres)."),
  })
  .superRefine((data, ctx) => {
    const cleanDoc = data.document_number.replace(/\s+/g, "");
    if (data.document_type === "DNI" && !/^\d{8}$/.test(cleanDoc)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["document_number"],
        message: "El DNI debe tener exactamente 8 dígitos.",
      });
    } else if (data.document_type === "RUC" && !/^\d{11}$/.test(cleanDoc)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["document_number"],
        message: "El RUC debe tener exactamente 11 dígitos.",
      });
    }
    if (
      data.is_minor &&
      (!data.parent_name || data.parent_name.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["parent_name"],
        message: "Ingresa el nombre completo del padre, madre o apoderado.",
      });
    }
  });

type ClaimFormValues = z.infer<typeof claimFormSchema>;

export default function LibroReclamacionesPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [claimSuccessData, setClaimSuccessData] = useState<{
    claim_code: string;
    message: string;
    submittedValues: ClaimFormValues;
    createdAt: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ClaimFormValues>({
    resolver: zodResolver(claimFormSchema),
    mode: "onTouched",
    defaultValues: {
      consumer_name: "",
      document_type: "DNI",
      document_number: "",
      email: "",
      phone: "",
      address: "",
      department: "Lima",
      province: "Lima",
      district: "",
      is_minor: false,
      parent_name: "",
      contracted_type: "producto",
      claim_amount: "",
      order_code: "",
      claim_type: "reclamo",
      description: "",
      consumer_request: "",
    },
  });

  const isMinor = watch("is_minor");
  const claimType = watch("claim_type");
  const contractedType = watch("contracted_type");
  const docType = watch("document_type");

  const inputSurfaceClass =
    "!bg-white !border-[#E6ECE9] focus:!border-primary !py-2.5";

  const onSubmit = async (values: ClaimFormValues) => {
    setServerError(null);
    try {
      const res = await fetch("/api/claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          parent_name: values.is_minor ? values.parent_name || null : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setServerError(
          data.error || "No se pudo registrar la hoja de reclamación.",
        );
        return;
      }

      setClaimSuccessData({
        claim_code: data.claim_code,
        message:
          data.message ||
          "Tu hoja de reclamación fue registrada correctamente.",
        submittedValues: values,
        createdAt: new Date().toLocaleString("es-PE", {
          dateStyle: "long",
          timeStyle: "short",
        }),
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setServerError(
        "Error de conexión al registrar la hoja de reclamación. Intenta nuevamente.",
      );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <Header />

      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 w-full space-y-6">
        {/* Banner Institucional INDECOPI */}
        <header className="bg-white border border-[#E6ECE9] rounded-3xl p-5 sm:p-8 shadow-xs flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <div className="rounded-2xl bg-white border border-[#E6ECE9] px-3 py-2 shrink-0">
            <Image
              src="/images/libro-reclamaciones.webp"
              alt="Libro de Reclamaciones"
              width={118}
              height={68}
              className="h-12 w-auto object-contain"
              priority
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              Conforme a la Ley N.° 29571 y D.S. N.° 011-2011-PCM
            </p>
            <h1 className="font-serif italic text-2xl sm:text-3xl font-bold text-[#111816] leading-tight">
              Libro de Reclamaciones Virtual
            </h1>
            <p className="text-xs text-[#52605B] leading-relaxed">
              <strong className="text-[#111816]">Titular / Proveedor:</strong>{" "}
              Aldo Ticlla Valiente (Nombre comercial:{" "}
              <strong className="text-[#111816]">Apolena</strong>) ·{" "}
              <strong className="text-[#111816]">RUC:</strong> 10487276958 ·{" "}
              <strong className="text-[#111816]">Domicilio:</strong> Jirón Vigil
              265, Barranco, Lima, Perú ·{" "}
              <strong className="text-[#111816]">Correo:</strong>{" "}
              apolenaperu@gmail.com
            </p>
          </div>
        </header>

        {claimSuccessData ? (
          <div className="bg-white border border-[#E6ECE9] rounded-3xl p-6 sm:p-10 shadow-xs space-y-6">
            <div className="text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-[#EBF2EE] border border-primary/20 text-primary flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="font-serif italic text-2xl sm:text-3xl font-bold text-[#111816]">
                Hoja de Reclamación Registrada
              </h2>
              <p className="text-xs sm:text-sm text-[#52605B] max-w-lg mx-auto">
                {claimSuccessData.message}
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E6ECE9]">
                <span className="font-semibold text-[#52605B] uppercase tracking-wider text-[11px]">
                  Código de Hoja de Reclamación
                </span>
                <span className="font-mono text-base font-bold text-primary">
                  {claimSuccessData.claim_code}
                </span>
              </div>
              <p className="text-[#394540]">
                <strong className="text-[#111816]">Fecha y hora:</strong>{" "}
                {claimSuccessData.createdAt}
              </p>
              <p className="text-[#394540]">
                <strong className="text-[#111816]">Consumidor:</strong>{" "}
                {claimSuccessData.submittedValues.consumer_name} (
                {claimSuccessData.submittedValues.document_type}{" "}
                {claimSuccessData.submittedValues.document_number})
              </p>
              <p className="text-[#394540]">
                <strong className="text-[#111816]">Tipo:</strong>{" "}
                {claimSuccessData.submittedValues.claim_type === "queja"
                  ? "Queja"
                  : "Reclamo"}{" "}
                ·{" "}
                <strong className="text-[#111816]">
                  Plazo máximo de respuesta:
                </strong>{" "}
                15 días hábiles.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="w-full sm:w-auto px-6 py-3 rounded-full bg-primary hover:bg-primary-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir o guardar constancia</span>
              </button>
              <Link
                href="/"
                className="w-full sm:w-auto px-6 py-3 rounded-full bg-white hover:bg-[#F6F8F7] border border-[#E6ECE9] text-[#111816] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Volver a la tienda</span>
              </Link>
            </div>
          </div>
        ) : (
          <form
            noValidate
            onSubmit={handleSubmit(onSubmit)}
            className="bg-white border border-[#E6ECE9] rounded-3xl p-5 sm:p-8 shadow-xs space-y-7"
          >
            {serverError && (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{serverError}</span>
              </div>
            )}

            {/* 1. Identificación del Consumidor */}
            <section className="space-y-4">
              <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816] pb-2.5 border-b border-[#E6ECE9]">
                1. Identificación del Consumidor Reclamante
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <FormInput
                  label="Nombre completo"
                  required
                  type="text"
                  placeholder="Nombres y apellidos"
                  className={inputSurfaceClass}
                  error={errors.consumer_name?.message}
                  {...register("consumer_name")}
                />

                <div className="grid grid-cols-3 gap-2 items-start">
                  <FormSelect
                    label="Tipo Doc."
                    className={inputSurfaceClass}
                    error={errors.document_type?.message}
                    {...register("document_type")}
                  >
                    <option value="DNI">DNI</option>
                    <option value="CE">CE</option>
                    <option value="RUC">RUC</option>
                    <option value="Pasaporte">Pasaporte</option>
                  </FormSelect>
                  <FormInput
                    label="N.° Documento"
                    required
                    type="text"
                    inputMode={
                      docType === "DNI" || docType === "RUC"
                        ? "numeric"
                        : "text"
                    }
                    placeholder={docType === "RUC" ? "20601234567" : "72849102"}
                    containerClassName="col-span-2"
                    className={inputSurfaceClass}
                    error={errors.document_number?.message}
                    {...register("document_number")}
                  />
                </div>

                <FormInput
                  label="Correo electrónico"
                  required
                  type="email"
                  placeholder="tu@correo.com"
                  className={inputSurfaceClass}
                  error={errors.email?.message}
                  {...register("email")}
                />

                <FormInput
                  label="Teléfono / WhatsApp"
                  required
                  type="tel"
                  placeholder="999 888 777"
                  className={inputSurfaceClass}
                  error={errors.phone?.message}
                  {...register("phone")}
                />

                <FormInput
                  label="Domicilio"
                  required
                  type="text"
                  placeholder="Av. / Calle, número, interior"
                  containerClassName="sm:col-span-2"
                  className={inputSurfaceClass}
                  error={errors.address?.message}
                  {...register("address")}
                />

                <FormInput
                  label="Departamento"
                  required
                  type="text"
                  placeholder="Lima"
                  className={inputSurfaceClass}
                  error={errors.department?.message}
                  {...register("department")}
                />

                <FormInput
                  label="Distrito"
                  required
                  type="text"
                  placeholder="Ej. Barranco, Miraflores"
                  className={inputSurfaceClass}
                  error={errors.district?.message}
                  {...register("district")}
                />
              </div>

              <FormCheckbox
                label="Soy menor de edad (requiere datos del padre, madre o apoderado)"
                error={errors.is_minor?.message}
                {...register("is_minor")}
              />

              {isMinor && (
                <FormInput
                  label="Nombre completo del padre, madre o apoderado"
                  required
                  type="text"
                  placeholder="Nombres y apellidos del apoderado"
                  className={inputSurfaceClass}
                  error={errors.parent_name?.message}
                  {...register("parent_name")}
                />
              )}
            </section>

            {/* 2. Identificación del Bien Contratado */}
            <section className="space-y-4">
              <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816] pb-2.5 border-b border-[#E6ECE9]">
                2. Identificación del Bien Contratado
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {(["producto", "servicio"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setValue("contracted_type", opt)}
                    className={`p-3.5 rounded-2xl border text-left font-semibold transition-colors cursor-pointer ${
                      contractedType === opt
                        ? "border-primary bg-[#EBF2EE]/70 text-primary"
                        : "border-[#E6ECE9] bg-white text-[#52605B] hover:bg-[#F6F8F7]"
                    }`}
                  >
                    {opt === "producto"
                      ? "Producto (Cuadro / Fotolienzo)"
                      : "Servicio"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <FormInput
                  label="Monto reclamado en Soles (Opcional)"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Ej. 192.00"
                  className={inputSurfaceClass}
                  error={errors.claim_amount?.message}
                  {...register("claim_amount")}
                />

                <FormInput
                  label="Código de Orden / Order ID (Opcional)"
                  type="text"
                  placeholder="Ej. ORD-2026-0001"
                  className={inputSurfaceClass}
                  error={errors.order_code?.message}
                  {...register("order_code")}
                />
              </div>
            </section>

            {/* 3. Detalle de la Reclamación y Pedido del Consumidor */}
            <section className="space-y-4">
              <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816] pb-2.5 border-b border-[#E6ECE9]">
                3. Detalle de la Reclamación y Pedido del Consumidor
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setValue("claim_type", "reclamo")}
                  className={`p-4 rounded-2xl border text-left space-y-1 transition-colors cursor-pointer ${
                    claimType === "reclamo"
                      ? "border-primary bg-[#EBF2EE]/70 text-primary"
                      : "border-[#E6ECE9] bg-white text-[#52605B] hover:bg-[#F6F8F7]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-[#111816]">
                      Reclamo
                    </span>
                    {claimType === "reclamo" && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary text-white">
                        Seleccionado
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#52605B] leading-normal">
                    Disconformidad relacionada a los productos o servicios
                    adquiridos.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setValue("claim_type", "queja")}
                  className={`p-4 rounded-2xl border text-left space-y-1 transition-colors cursor-pointer ${
                    claimType === "queja"
                      ? "border-primary bg-[#EBF2EE]/70 text-primary"
                      : "border-[#E6ECE9] bg-white text-[#52605B] hover:bg-[#F6F8F7]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-[#111816]">
                      Queja
                    </span>
                    {claimType === "queja" && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary text-white">
                        Seleccionado
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#52605B] leading-normal">
                    Malestar o descontento respecto a la atención al público.
                  </p>
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <FormTextarea
                  label="Detalle de los hechos"
                  required
                  rows={4}
                  placeholder="Describe de forma clara y cronológica lo sucedido..."
                  className={inputSurfaceClass}
                  error={errors.description?.message}
                  {...register("description")}
                />

                <FormTextarea
                  label="Pedido concreto del consumidor"
                  required
                  rows={3}
                  placeholder="Indica qué solución o acción concreta solicitas..."
                  className={inputSurfaceClass}
                  error={errors.consumer_request?.message}
                  {...register("consumer_request")}
                />
              </div>
            </section>

            {/* Aviso Legal INDECOPI */}
            <div className="p-4 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] text-[#52605B] text-xs flex items-start gap-3">
              <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong className="text-[#111816]">
                  Constancia Legal (Art. 24 de la Ley N.° 29571):
                </strong>{" "}
                La formulación del reclamo no impide acudir a otras vías de
                solución de controversias ni es requisito previo para interponer
                una denuncia ante INDECOPI. Daremos respuesta a tu reclamo en un
                plazo máximo de{" "}
                <strong className="text-[#111816]">
                  quince (15) días hábiles
                </strong>
                .
              </p>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3.5 px-6 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Registrando Hoja de Reclamación...</span>
                </>
              ) : (
                <>
                  <span>Enviar Hoja de Reclamación</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}
      </main>

      <Footer />
    </div>
  );
}
