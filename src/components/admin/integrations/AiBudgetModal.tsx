"use client";

import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  PlusCircle,
  SlidersHorizontal,
  Wallet,
  X,
} from "lucide-react";
import {
  FormCheckbox,
  FormInput,
  FormSelect,
} from "@/components/ui/FormFields";
import {
  computeBudgetSnapshot,
  formatBudgetMoney,
  type AiBudgetCurrency,
  type AiProviderBudgetSnapshot,
} from "@/lib/ai-balance-shared";
import type { SafeApiIntegrationDto } from "@/lib/integrations-service";

const budgetFormSchema = z.object({
  enabled: z.boolean(),
  currency: z.enum(["USD", "PEN"]),
  amount: z
    .string()
    .trim()
    .min(1, "Ingresa un monto válido.")
    .refine(
      (v) => !Number.isNaN(Number(v)) && Number(v) >= 0,
      "Debe ser un número mayor o igual a 0.",
    ),
  lowBalanceThreshold: z
    .string()
    .trim()
    .min(1, "Ingresa el mínimo de alerta.")
    .refine(
      (v) => !Number.isNaN(Number(v)) && Number(v) >= 0,
      "Debe ser un número mayor o igual a 0.",
    ),
  costPerImage: z
    .string()
    .trim()
    .min(1, "Ingresa el costo estimado por imagen.")
    .refine(
      (v) => !Number.isNaN(Number(v)) && Number(v) > 0,
      "El costo por imagen debe ser mayor a 0.",
    ),
});

type BudgetFormValues = z.infer<typeof budgetFormSchema>;

interface AiBudgetModalProps {
  integration: SafeApiIntegrationDto | null;
  initialMode?: "sync_exact" | "recharge_add";
  onClose: () => void;
  onSaved: (snapshot: AiProviderBudgetSnapshot) => void;
  showToast: (type: "success" | "error", text: string) => void;
}

export function AiBudgetModal({
  integration,
  initialMode = "sync_exact",
  onClose,
  onSaved,
  showToast,
}: AiBudgetModalProps) {
  const [mode, setMode] = useState<"sync_exact" | "recharge_add">(initialMode);

  const snapshot = integration
    ? computeBudgetSnapshot({
        slug: integration.slug,
        name: integration.name,
        billingUrl: integration.billingUrl,
        rawConfig: integration.config,
      })
    : null;

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<BudgetFormValues>({
    resolver: zodResolver(budgetFormSchema),
    defaultValues: {
      enabled: true,
      currency: "USD",
      amount: "15",
      lowBalanceThreshold: "5",
      costPerImage: "0.08",
    },
  });

  useEffect(() => {
    if (!integration || !snapshot) return;
    setMode(initialMode);
    const isNeverConfigured =
      !snapshot.budget.rechargedAt && snapshot.budget.rechargedBalance <= 0;
    reset({
      enabled: isNeverConfigured ? true : snapshot.budget.enabled,
      currency: snapshot.budget.currency,
      amount:
        initialMode === "recharge_add"
          ? ""
          : snapshot.remainingBalance > 0
            ? String(snapshot.remainingBalance)
            : snapshot.budget.currency === "PEN"
              ? "50"
              : "15",
      lowBalanceThreshold: String(snapshot.budget.lowBalanceThreshold),
      costPerImage: String(snapshot.budget.costPerImage),
    });
  }, [integration, initialMode, reset]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!integration || !snapshot) return null;

  const watchedCurrency = watch("currency") as AiBudgetCurrency;
  const watchedAmount = Number(watch("amount") || 0);
  const watchedThreshold = Number(watch("lowBalanceThreshold") || 0);
  const watchedCost = Number(watch("costPerImage") || 0);

  const projectedBalance =
    mode === "recharge_add"
      ? Math.max(0, snapshot.remainingBalance + Math.max(0, watchedAmount))
      : Math.max(0, watchedAmount);
  const projectedImages =
    watchedCost > 0 ? Math.floor(projectedBalance / watchedCost) : 0;
  const thresholdImages =
    watchedCost > 0 ? Math.floor(Math.max(0, watchedThreshold) / watchedCost) : 0;

  const onSubmit = async (values: BudgetFormValues) => {
    const parsedAmount = Number(values.amount);
    if (mode === "recharge_add" && parsedAmount <= 0) {
      setError("amount", {
        type: "manual",
        message: "Ingresa un monto de recarga mayor a 0.",
      });
      return;
    }

    try {
      const res = await fetch("/api/admin/integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_budget",
          slug: integration.slug,
          budget: {
            mode,
            enabled: values.enabled,
            currency: values.currency,
            amount: parsedAmount,
            lowBalanceThreshold: Number(values.lowBalanceThreshold),
            costPerImage: Number(values.costPerImage),
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.budgetSnapshot) {
        showToast(
          "error",
          data.error || "No se pudo guardar el control de saldo.",
        );
        return;
      }
      showToast(
        "success",
        mode === "recharge_add"
          ? `Recarga registrada en ${integration.name}. Saldo actualizado a ${formatBudgetMoney(data.budgetSnapshot.remainingBalance, data.budgetSnapshot.budget.currency)}.`
          : `Alerta de saldo guardada para ${integration.name}.`,
      );
      onSaved(data.budgetSnapshot);
      onClose();
    } catch {
      showToast("error", "Error de red al guardar el presupuesto.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => !isSubmitting && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={`Control de saldo de ${integration.name}`}
    >
      <div
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-cream-200 overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#174B3D] text-white flex items-center justify-between shrink-0">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-widest text-[#c6a26c] font-bold">
              Alerta Preventiva de Saldo
            </p>
            <h3 className="font-serif text-lg font-bold truncate">
              {integration.name}
            </h3>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Cerrar"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          noValidate
          onSubmit={handleSubmit(onSubmit)}
          className="p-6 space-y-4 text-xs overflow-y-auto"
        >
          {/* Selector rápido: Fijar saldo exacto vs Sumar recarga */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-cream-100 border border-cream-200">
            <button
              type="button"
              onClick={() => {
                setMode("sync_exact");
                setValue(
                  "amount",
                  snapshot.remainingBalance > 0
                    ? String(snapshot.remainingBalance)
                    : watchedCurrency === "PEN"
                      ? "50"
                      : "15",
                  { shouldValidate: true },
                );
              }}
              className={`py-2 px-3 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === "sync_exact"
                  ? "bg-[#174B3D] text-white shadow-xs"
                  : "text-stone-700 hover:bg-white/60"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Fijar saldo actual</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("recharge_add");
                setValue("amount", "", { shouldValidate: false });
              }}
              className={`py-2 px-3 rounded-xl font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === "recharge_add"
                  ? "bg-[#174B3D] text-white shadow-xs"
                  : "text-stone-700 hover:bg-white/60"
              }`}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Sumar recarga (+)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormSelect
              label="Moneda"
              error={errors.currency?.message}
              {...register("currency")}
            >
              <option value="USD">Dólares (USD $)</option>
              <option value="PEN">Soles (PEN S/)</option>
            </FormSelect>

            <FormInput
              label={
                mode === "recharge_add"
                  ? `Monto recargado (${watchedCurrency === "PEN" ? "S/" : "$"})`
                  : `Saldo actual real (${watchedCurrency === "PEN" ? "S/" : "$"})`
              }
              required
              type="number"
              step="0.01"
              placeholder={watchedCurrency === "PEN" ? "Ej. 50.00" : "Ej. 14.75"}
              className="font-mono"
              error={errors.amount?.message}
              {...register("amount")}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormInput
              label={`Alertar al bajar de (${watchedCurrency === "PEN" ? "S/" : "$"})`}
              required
              type="number"
              step="0.5"
              placeholder={watchedCurrency === "PEN" ? "Ej. 10" : "Ej. 5"}
              className="font-mono"
              error={errors.lowBalanceThreshold?.message}
              {...register("lowBalanceThreshold")}
            />

            <FormInput
              label={`Costo por imagen (${watchedCurrency === "PEN" ? "S/" : "$"})`}
              required
              type="number"
              step="0.01"
              placeholder={watchedCurrency === "PEN" ? "Ej. 0.15" : "Ej. 0.08"}
              className="font-mono"
              error={errors.costPerImage?.message}
              {...register("costPerImage")}
            />
          </div>

          {/* Vista previa en vivo del cálculo */}
          <div className="p-3.5 rounded-2xl bg-[#FFFBF2] border border-[#E8DEC8] space-y-1 text-[11px] text-stone-700">
            <p className="font-bold text-[#174B3D] flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-[#94713F]" />
              <span>Proyección estimada</span>
            </p>
            <p>
              Saldo resultante:{" "}
              <strong className="font-mono text-stone-900">
                {formatBudgetMoney(projectedBalance, watchedCurrency)}
              </strong>{" "}
              (aprox. <strong>{projectedImages} imágenes</strong>).
            </p>
            <p>
              Se enviará alerta por correo y banner al bajar de{" "}
              <strong className="font-mono text-stone-900">
                {formatBudgetMoney(watchedThreshold, watchedCurrency)}
              </strong>{" "}
              (cuando queden aprox. <strong>{thresholdImages} imágenes</strong>).
            </p>
          </div>

          <FormCheckbox
            label="Activar monitoreo y alerta automática por correo"
            {...register("enabled")}
          />

          <div className="pt-2 border-t border-cream-200 flex items-center justify-between gap-2 flex-wrap">
            {integration.billingUrl ? (
              <a
                href={integration.billingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#174B3D] hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Ver saldo en {integration.name}</span>
              </a>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="px-4 py-2 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 rounded-full bg-[#174B3D] hover:bg-[#123d31] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>
                  {mode === "recharge_add" ? "Registrar recarga" : "Guardar alerta"}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
