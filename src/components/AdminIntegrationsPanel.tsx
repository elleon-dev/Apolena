"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Plug,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import {
  IntegrationBrandLogo,
  INTEGRATION_MARKETPLACE_TEMPLATES,
  type IntegrationCatalogTemplate,
} from "@/components/admin/integrations/integrationBrandCatalog";
import { AiBudgetModal } from "@/components/admin/integrations/AiBudgetModal";
import {
  computeBudgetSnapshot,
  formatBudgetMoney,
} from "@/lib/ai-balance-shared";
import {
  FormCheckbox,
  FormInput,
  FormSelect,
  FormTextarea,
} from "@/components/ui/FormFields";
import { ConfirmModal } from "@/components/ConfirmModal";
import type {
  IntegrationCategory,
  SafeApiIntegrationDto,
} from "@/lib/integrations-service";

interface DiscoveredModelItem {
  id: string;
  displayName?: string;
  shutdownDate?: string | null;
}

interface AiModelsMap {
  openai: {
    activeModel: string | null;
    orderedModels: string[];
    discovered: DiscoveredModelItem[];
  };
  gemini: {
    activeModel: string | null;
    orderedModels: string[];
    discovered: DiscoveredModelItem[];
  };
}

export interface AdminIntegrationsPanelProps {
  providerStats?: Record<
    string,
    { total: number; thisMonth: number; lastUsedAt: string | null }
  >;
  qualityAnalytics?: {
    winRate: {
      openai: {
        selectedCount: number;
        purchasedCount: number;
        avgQualityScore: number | null;
        evaluatedCount: number;
        autoRetriedCount: number;
      };
      gemini: {
        selectedCount: number;
        purchasedCount: number;
        avgQualityScore: number | null;
        evaluatedCount: number;
        autoRetriedCount: number;
      };
    };
    feedbackSummary: Record<string, number>;
    topCharacters: Array<{
      templateId: string;
      totalJobs: number;
      openaiWins: number;
      geminiWins: number;
      avgScore: number | null;
      feedbackCount: number;
    }>;
  };
  onRefreshHealth?: () => void | Promise<void>;
  showToast: (type: "success" | "error", text: string) => void;
}

const CATEGORY_OPTIONS: Array<{
  value: IntegrationCategory;
  label: string;
}> = [
  { value: "ai_image", label: "Motores IA (Imágenes)" },
  { value: "email", label: "Correo Transaccional" },
  { value: "marketing", label: "Marketing y Tracking" },
  { value: "auth", label: "Autenticación (OAuth)" },
  { value: "payments", label: "Pasarelas de Pago" },
  { value: "logistics", label: "Logística y Couriers" },
  { value: "messaging", label: "Mensajería y WhatsApp" },
  { value: "other", label: "Otras Herramientas" },
];

const CATEGORY_LABELS: Record<IntegrationCategory, string> = {
  ai_image: "Motores IA",
  email: "Correo",
  marketing: "Marketing",
  auth: "Autenticación",
  payments: "Pagos",
  logistics: "Logística",
  messaging: "Mensajería",
  other: "Otros",
};

const integrationFormSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2, "Ingresa un identificador de al menos 2 caracteres.")
    .max(48, "Máximo 48 caracteres.")
    .regex(
      /^[a-zA-Z0-9_-]+$/,
      "Usa solo letras, números, guion o guion bajo (sin espacios).",
    ),
  name: z
    .string()
    .trim()
    .min(2, "Ingresa el nombre de la integración.")
    .max(80, "Máximo 80 caracteres."),
  category: z.enum([
    "ai_image",
    "email",
    "marketing",
    "auth",
    "payments",
    "logistics",
    "messaging",
    "other",
  ]),
  description: z.string().trim().max(260, "Máximo 260 caracteres.").optional(),
  apiKey: z.string().trim().max(500, "Clave demasiado extensa.").optional(),
  clearDatabaseKey: z.boolean().optional(),
  envVarName: z
    .string()
    .trim()
    .max(80, "Máximo 80 caracteres.")
    .regex(
      /^[A-Z0-9_]*$/,
      "Usa mayúsculas y guion bajo (ej. OPENAI_API_KEY).",
    )
    .optional(),
  billingUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => !v || v.startsWith("https://") || v.startsWith("http://"),
      "Ingresa una URL válida (https://...).",
    )
    .optional(),
  healthCheckUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => !v || v.startsWith("https://"),
      "La URL de prueba debe empezar con https://",
    )
    .optional(),
  fromEmail: z.string().trim().max(160).optional(),
  pixelId: z
    .string()
    .trim()
    .max(32)
    .refine(
      (v) => !v || /^\d{8,20}$/.test(v),
      "El Meta Pixel ID debe ser numérico (8 a 20 dígitos).",
    )
    .optional(),
  testEventCode: z.string().trim().max(64).optional(),
  gtmId: z
    .string()
    .trim()
    .max(32)
    .refine(
      (v) => !v || /^GTM-[A-Z0-9]+$/i.test(v),
      "Usa formato GTM-XXXXXXX.",
    )
    .optional(),
  gaMeasurementId: z
    .string()
    .trim()
    .max(32)
    .refine(
      (v) => !v || /^G-[A-Z0-9]+$/i.test(v),
      "Usa formato G-XXXXXXXXXX.",
    )
    .optional(),
  clientId: z.string().trim().max(220).optional(),
  publicKey: z
    .string()
    .trim()
    .max(180)
    .refine(
      (v) => !v || /^(pk_test_|pk_live_)[A-Za-z0-9_-]+$/.test(v),
      "La llave pública de Culqi debe empezar con pk_test_ o pk_live_.",
    )
    .optional(),
  webhookSecret: z.string().trim().max(200).optional(),
  culqiEnableCard: z.boolean().optional(),
  culqiEnableYape: z.boolean().optional(),
  culqiEnableInstallments: z.boolean().optional(),
  isEnabled: z.boolean(),
});

type IntegrationFormValues = z.infer<typeof integrationFormSchema>;

// Caché en memoria en cliente para que reabrir la pestaña Integraciones & APIs sea instantáneo (0 ms)
let cachedIntegrationsSnapshot: {
  integrations: SafeApiIntegrationDto[];
  aiModels: AiModelsMap | null;
  aiModelsLive: boolean;
} | null = null;

export function AdminIntegrationsPanel({
  providerStats,
  qualityAnalytics,
  onRefreshHealth,
  showToast,
}: AdminIntegrationsPanelProps) {
  const [integrations, setIntegrations] = useState<SafeApiIntegrationDto[]>(
    () => cachedIntegrationsSnapshot?.integrations || [],
  );
  const [aiModels, setAiModels] = useState<AiModelsMap | null>(
    () => cachedIntegrationsSnapshot?.aiModels || null,
  );
  const [isLoading, setIsLoading] = useState(
    () => !cachedIntegrationsSnapshot,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const modelsHydratingRef = useRef(false);
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | IntegrationCategory
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showCatalogSection, setShowCatalogSection] = useState(false);
  const [testingSlug, setTestingSlug] = useState<string | null>(null);
  const [togglingSlug, setTogglingSlug] = useState<string | null>(null);
  const [updatingModelSlug, setUpdatingModelSlug] = useState<string | null>(
    null,
  );
  const [showQualityAnalytics, setShowQualityAnalytics] = useState(false);

  // Modal Crear / Editar
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SafeApiIntegrationDto | null>(
    null,
  );
  const [showApiKeyInput, setShowApiKeyInput] = useState(false);

  // Modal Confirmar Eliminación
  const [deleteTarget, setDeleteTarget] =
    useState<SafeApiIntegrationDto | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Modal Control de Saldo Preventivo IA
  const [budgetModalState, setBudgetModalState] = useState<{
    integration: SafeApiIntegrationDto;
    mode: "sync_exact" | "recharge_add";
  } | null>(null);

  const hydrateLiveModelsInBackground = useCallback(async () => {
    if (modelsHydratingRef.current) return;
    modelsHydratingRef.current = true;
    try {
      const res = await fetch("/api/admin/integrations?modelsOnly=1", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      if (data?.aiModels) {
        setAiModels(data.aiModels);
        setIntegrations((prev) => {
          const next = prev.map((item) => {
            if (item.slug === "openai" && data.aiModels.openai?.activeModel) {
              return { ...item, activeModel: data.aiModels.openai.activeModel };
            }
            if (item.slug === "gemini" && data.aiModels.gemini?.activeModel) {
              return { ...item, activeModel: data.aiModels.gemini.activeModel };
            }
            return item;
          });
          cachedIntegrationsSnapshot = {
            integrations: next,
            aiModels: data.aiModels,
            aiModelsLive: true,
          };
          return next;
        });
      }
    } catch {
      // Silencioso: mantiene los modelos de respaldo/caché sin interrumpir la UI
    } finally {
      modelsHydratingRef.current = false;
    }
  }, []);

  const loadIntegrations = useCallback(
    async (forceRefreshModels = false, silent = false) => {
      if (forceRefreshModels) setIsRefreshing(true);
      else if (!silent && !cachedIntegrationsSnapshot) setIsLoading(true);
      setLoadError(null);
      try {
        const url = forceRefreshModels
          ? "/api/admin/integrations?refreshModels=1"
          : "/api/admin/integrations";
        const res = await fetch(url, { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            cachedIntegrationsSnapshot = null;
          }
          const msg = data.error || "No se pudieron cargar las integraciones.";
          if (!cachedIntegrationsSnapshot) {
            setLoadError(msg);
          }
          showToastRef.current("error", msg);
          return;
        }
        const nextIntegrations = Array.isArray(data.integrations)
          ? data.integrations
          : [];
        const incomingModels: AiModelsMap | null = data.aiModels || null;
        const isLive = Boolean(data.aiModelsLive);

        // Si ya teníamos modelos live en cliente y una instancia serverless fría devolvió fallbacks,
        // conservar los modelos live ya descubiertos mientras se rehidrata en segundo plano.
        const preserveExistingLiveModels =
          !forceRefreshModels &&
          !isLive &&
          Boolean(cachedIntegrationsSnapshot?.aiModelsLive) &&
          Boolean(cachedIntegrationsSnapshot?.aiModels);

        const effectiveModels = preserveExistingLiveModels
          ? cachedIntegrationsSnapshot!.aiModels
          : incomingModels;
        const effectiveLive = preserveExistingLiveModels ? true : isLive;

        setIntegrations(nextIntegrations);
        setAiModels(effectiveModels);
        cachedIntegrationsSnapshot = {
          integrations: nextIntegrations,
          aiModels: effectiveModels,
          aiModelsLive: effectiveLive,
        };

        // Si el servidor devolvió modelos de respaldo (caché frío), hidratarlos en segundo plano sin bloquear la vista
        if (!forceRefreshModels && !isLive) {
          void hydrateLiveModelsInBackground();
        }
      } catch {
        const msg = "Error de red al consultar integraciones.";
        if (!cachedIntegrationsSnapshot) {
          setLoadError(msg);
        }
        showToastRef.current("error", msg);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [hydrateLiveModelsInBackground],
  );

  useEffect(() => {
    void loadIntegrations(false, Boolean(cachedIntegrationsSnapshot));
  }, [loadIntegrations]);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<IntegrationFormValues>({
    resolver: zodResolver(integrationFormSchema),
    defaultValues: {
      slug: "",
      name: "",
      category: "other",
      description: "",
      apiKey: "",
      clearDatabaseKey: false,
      envVarName: "",
      billingUrl: "",
      healthCheckUrl: "",
      fromEmail: "",
      pixelId: "",
      testEventCode: "",
      gtmId: "",
      gaMeasurementId: "",
      clientId: "",
      publicKey: "",
      webhookSecret: "",
      culqiEnableCard: true,
      culqiEnableYape: true,
      culqiEnableInstallments: false,
      isEnabled: true,
    },
  });

  const clearDbKeyChecked = watch("clearDatabaseKey");
  const watchedSlug = (editingItem?.slug || watch("slug") || "").trim().toLowerCase();

  const openCreateModal = () => {
    setEditingItem(null);
    setShowApiKeyInput(false);
    reset({
      slug: "",
      name: "",
      category: "other",
      description: "",
      apiKey: "",
      clearDatabaseKey: false,
      envVarName: "",
      billingUrl: "",
      healthCheckUrl: "",
      fromEmail: "",
      pixelId: "",
      testEventCode: "",
      gtmId: "",
      gaMeasurementId: "",
      clientId: "",
      publicKey: "",
      webhookSecret: "",
      culqiEnableCard: true,
      culqiEnableYape: true,
      culqiEnableInstallments: false,
      isEnabled: true,
    });
    setModalOpen(true);
  };

  const openTemplateModal = (tpl: IntegrationCatalogTemplate) => {
    setEditingItem(null);
    setShowApiKeyInput(false);
    reset({
      slug: tpl.slug,
      name: tpl.name,
      category: tpl.category,
      description: tpl.description,
      apiKey: "",
      clearDatabaseKey: false,
      envVarName: tpl.envVarName,
      billingUrl: tpl.billingUrl,
      healthCheckUrl: "",
      fromEmail: "",
      pixelId: "",
      testEventCode: "",
      gtmId: "",
      gaMeasurementId: "",
      clientId: "",
      publicKey: "",
      webhookSecret: "",
      culqiEnableCard: true,
      culqiEnableYape: true,
      culqiEnableInstallments: false,
      isEnabled: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (item: SafeApiIntegrationDto) => {
    setEditingItem(item);
    setShowApiKeyInput(false);
    const cfg = item.config || {};
    reset({
      slug: item.slug,
      name: item.name,
      category: item.category,
      description: item.description || "",
      apiKey: "",
      clearDatabaseKey: false,
      envVarName: item.envVarName || "",
      billingUrl: item.billingUrl || "",
      healthCheckUrl:
        typeof cfg.healthCheckUrl === "string" ? cfg.healthCheckUrl : "",
      fromEmail: typeof cfg.fromEmail === "string" ? cfg.fromEmail : "",
      pixelId: typeof cfg.pixelId === "string" ? cfg.pixelId : "",
      testEventCode:
        typeof cfg.testEventCode === "string" ? cfg.testEventCode : "",
      gtmId: typeof cfg.gtmId === "string" ? cfg.gtmId : "",
      gaMeasurementId:
        typeof cfg.gaMeasurementId === "string" ? cfg.gaMeasurementId : "",
      clientId: typeof cfg.clientId === "string" ? cfg.clientId : "",
      publicKey: typeof cfg.publicKey === "string" ? cfg.publicKey : "",
      webhookSecret: "",
      culqiEnableCard: cfg.enableCard !== false,
      culqiEnableYape: cfg.enableYape !== false,
      culqiEnableInstallments: cfg.enableInstallments === true,
      isEnabled: item.isEnabled,
    });
    setModalOpen(true);
  };

  const onSubmitForm = async (values: IntegrationFormValues) => {
    try {
      const nextConfig: Record<string, unknown> = {
        ...(editingItem?.config || {}),
      };
      const setOrDeleteConfig = (key: string, val?: string) => {
        if (val?.trim()) nextConfig[key] = val.trim();
        else delete nextConfig[key];
      };
      setOrDeleteConfig("healthCheckUrl", values.healthCheckUrl);
      setOrDeleteConfig("fromEmail", values.fromEmail);
      setOrDeleteConfig("pixelId", values.pixelId);
      setOrDeleteConfig("testEventCode", values.testEventCode);
      setOrDeleteConfig("gtmId", values.gtmId);
      setOrDeleteConfig("gaMeasurementId", values.gaMeasurementId);
      setOrDeleteConfig("clientId", values.clientId);
      setOrDeleteConfig("publicKey", values.publicKey);
      delete nextConfig.hasWebhookSecret;
      delete nextConfig.webhookSecretHint;
      if (values.webhookSecret?.trim()) {
        nextConfig.webhookSecret = values.webhookSecret.trim();
      } else {
        delete nextConfig.webhookSecret;
      }
      if (values.slug.trim().toLowerCase() === "culqi") {
        nextConfig.enableCard = values.culqiEnableCard !== false;
        nextConfig.enableYape = values.culqiEnableYape !== false;
        nextConfig.enableInstallments = values.culqiEnableInstallments === true;
      }

      const res = await fetch("/api/admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingItem?.id,
          slug: values.slug,
          name: values.name,
          category: values.category,
          description: values.description || null,
          apiKey: values.clearDatabaseKey ? undefined : values.apiKey || undefined,
          clearDatabaseKey: Boolean(values.clearDatabaseKey),
          envVarName: values.envVarName || null,
          billingUrl: values.billingUrl || null,
          isEnabled: values.isEnabled,
          config: nextConfig,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "No se pudo guardar la integración.");
        return;
      }

      showToast(
        "success",
        editingItem
          ? `Integración "${values.name}" actualizada y cifrada correctamente.`
          : `Integración "${values.name}" registrada correctamente.`,
      );
      setModalOpen(false);
      const isAiSlug =
        values.slug.trim().toLowerCase() === "openai" ||
        values.slug.trim().toLowerCase() === "gemini";
      await loadIntegrations(isAiSlug);
      await onRefreshHealth?.();
    } catch {
      showToast("error", "Error de red al guardar la integración.");
    }
  };

  const handleTestConnection = async (item: SafeApiIntegrationDto) => {
    setTestingSlug(item.slug);
    try {
      const res = await fetch("/api/admin/integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test", slug: item.slug }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        showToast("success", data.message || "Conexión verificada.");
      } else {
        showToast(
          "error",
          data.message || data.error || "La prueba de conexión falló.",
        );
      }
      await loadIntegrations(false);
      await onRefreshHealth?.();
    } catch {
      showToast("error", "No se pudo completar la prueba de conexión.");
    } finally {
      setTestingSlug(null);
    }
  };

  const handleToggleEnabled = async (item: SafeApiIntegrationDto) => {
    setTogglingSlug(item.slug);
    try {
      const res = await fetch("/api/admin/integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle",
          slug: item.slug,
          isEnabled: !item.isEnabled,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast("error", data.error || "No se pudo cambiar el estado.");
        return;
      }
      showToast(
        "success",
        !item.isEnabled
          ? `${item.name} activada.`
          : `${item.name} pausada temporalmente.`,
      );
      await loadIntegrations(false);
    } catch {
      showToast("error", "Error al cambiar el estado de la integración.");
    } finally {
      setTogglingSlug(null);
    }
  };

  const handleModelChange = async (slug: string, model: string) => {
    setUpdatingModelSlug(slug);
    try {
      const res = await fetch("/api/admin/integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_model", slug, model }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "No se pudo actualizar el modelo.");
        return;
      }
      showToast(
        "success",
        model === "auto"
          ? "Modo automático activado (descubrimiento del último modelo vigente)."
          : `Modelo fijado en ${model} (con failover automático activo).`,
      );
      await loadIntegrations(false);
    } catch {
      showToast("error", "Error al guardar el modelo seleccionado.");
    } finally {
      setUpdatingModelSlug(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const res = await fetch(
        `/api/admin/integrations?id=${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "No se pudo eliminar la integración.");
        return;
      }
      showToast("success", `Integración "${deleteTarget.name}" eliminada.`);
      setDeleteTarget(null);
      await loadIntegrations(false);
    } catch {
      showToast("error", "Error al eliminar la integración.");
    } finally {
      setIsDeleting(false);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesSearchAndCategory = useCallback(
    (entry: {
      name: string;
      slug: string;
      category: IntegrationCategory;
      description?: string | null;
    }) => {
      if (categoryFilter !== "all" && entry.category !== categoryFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        entry.name.toLowerCase().includes(normalizedQuery) ||
        entry.slug.toLowerCase().includes(normalizedQuery) ||
        (entry.description || "").toLowerCase().includes(normalizedQuery) ||
        CATEGORY_LABELS[entry.category].toLowerCase().includes(normalizedQuery)
      );
    },
    [categoryFilter, normalizedQuery],
  );

  // Separación estilo CRM:
  // 1) Conectadas y activas (arriba, protagonismo completo)
  // 2) Pausadas / Sin configurar + Directorio de servicios disponibles (abajo, minimizado)
  const connectedIntegrations = useMemo(
    () =>
      integrations.filter(
        (item) =>
          item.isEnabled &&
          item.keySource !== "none" &&
          matchesSearchAndCategory(item),
      ),
    [integrations, matchesSearchAndCategory],
  );

  const inactiveDbIntegrations = useMemo(
    () =>
      integrations.filter(
        (item) =>
          (!item.isEnabled || item.keySource === "none") &&
          matchesSearchAndCategory(item),
      ),
    [integrations, matchesSearchAndCategory],
  );

  const existingSlugs = useMemo(
    () => new Set(integrations.map((i) => i.slug.toLowerCase())),
    [integrations],
  );

  const availableTemplates = useMemo(
    () =>
      INTEGRATION_MARKETPLACE_TEMPLATES.filter(
        (tpl) =>
          !existingSlugs.has(tpl.slug.toLowerCase()) &&
          matchesSearchAndCategory(tpl),
      ),
    [existingSlugs, matchesSearchAndCategory],
  );

  const totalPendingOrCatalog =
    inactiveDbIntegrations.length + availableTemplates.length;

  const isCatalogExpanded =
    showCatalogSection ||
    Boolean(normalizedQuery) ||
    (categoryFilter !== "all" && connectedIntegrations.length === 0);

  const activeCount = useMemo(
    () =>
      integrations.filter((i) => i.isEnabled && i.keySource !== "none").length,
    [integrations],
  );
  const degradedCount = useMemo(
    () =>
      integrations.filter(
        (i) =>
          i.isEnabled &&
          (i.healthStatus === "degraded" || i.healthStatus === "error"),
      ).length,
    [integrations],
  );

  const availableCategories = useMemo(() => {
    const present = new Set<IntegrationCategory>([
      ...integrations.map((i) => i.category),
      ...INTEGRATION_MARKETPLACE_TEMPLATES.map((t) => t.category),
    ]);
    return CATEGORY_OPTIONS.filter((opt) => present.has(opt.value));
  }, [integrations]);

  return (
    <div className="space-y-5">
      {/* Cabecera compacta + acciones */}
      <div className="bg-white border border-cream-200 rounded-3xl p-5 sm:p-6 shadow-soft space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#174B3D] text-[11px] font-bold uppercase tracking-wider">
              <Plug className="w-3.5 h-3.5" />
              <span>Bóveda cifrada AES-256-GCM · Exclusivo Super Admin</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-[#174B3D] border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>{activeCount} activas</span>
              </span>
              {totalPendingOrCatalog > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-600 border border-stone-200">
                  <span className="w-2 h-2 rounded-full bg-stone-400" />
                  <span>{totalPendingOrCatalog} por integrar / deshabilitadas</span>
                </span>
              )}
              {degradedCount > 0 && (
                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
                  {degradedCount} con alertas
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500">
              Administra claves de OpenAI, Gemini, Resend, Meta CAPI y futuras
              APIs sin redesplegar. Si una clave no está cargada en base de
              datos, se usa automáticamente la variable <code>.env</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isRefreshing}
              onClick={() => void loadIntegrations(true)}
              className="px-3.5 py-2 rounded-full bg-cream-100 hover:bg-cream-200 border border-cream-300 text-stone-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
              <span>
                {isRefreshing ? "Sincronizando..." : "Refrescar modelos"}
              </span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 rounded-full bg-[#174B3D] hover:bg-[#123d31] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva integración</span>
            </button>
          </div>
        </div>

        {/* Buscador CRM + Filtros por categoría */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-cream-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                categoryFilter === "all"
                  ? "bg-[#174B3D] text-white"
                  : "bg-cream-50 text-stone-600 hover:bg-cream-100 border border-cream-200"
              }`}
            >
              Todas ({integrations.length + availableTemplates.length})
            </button>
            {availableCategories.map((cat) => {
              const count =
                integrations.filter((i) => i.category === cat.value).length +
                INTEGRATION_MARKETPLACE_TEMPLATES.filter(
                  (t) =>
                    !existingSlugs.has(t.slug.toLowerCase()) &&
                    t.category === cat.value,
                ).length;
              const active = categoryFilter === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setCategoryFilter(cat.value)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-[#174B3D] text-white"
                      : "bg-cream-50 text-stone-600 hover:bg-cream-100 border border-cream-200"
                  }`}
                >
                  {CATEGORY_LABELS[cat.value]} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-60 shrink-0">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar servicio o API..."
              className="w-full pl-8 pr-3 py-1.5 rounded-full bg-cream-50 border border-cream-200 text-xs text-stone-800 focus:bg-white focus:outline-none focus:border-[#174B3D]"
            />
          </div>
        </div>
      </div>

      {/* Grid de integraciones */}
      {isLoading ? (
        <div className="bg-white border border-cream-200 rounded-3xl p-10 flex items-center justify-center gap-2 text-sm text-stone-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#174B3D]" />
          <span>Cargando conexiones y modelos vigentes...</span>
        </div>
      ) : loadError && integrations.length === 0 ? (
        <div className="bg-white border border-red-200 rounded-3xl p-8 text-center space-y-3">
          <AlertTriangle className="w-7 h-7 text-red-500 mx-auto" />
          <p className="text-sm font-semibold text-stone-900">{loadError}</p>
          <p className="text-xs text-stone-500">
            Si acabas de actualizar el esquema de Prisma en desarrollo, reinicia el servidor <code>npm run dev</code> y pulsa Reintentar.
          </p>
          <button
            type="button"
            onClick={() => void loadIntegrations(false)}
            className="px-4 py-2 rounded-full bg-[#174B3D] hover:bg-[#123d31] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reintentar</span>
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* SECCIÓN 1: INTEGRACIONES CONECTADAS Y ACTIVAS */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                  Servicios conectados y activos ({connectedIntegrations.length})
                </h3>
              </div>
            </div>

            {connectedIntegrations.length === 0 ? (
              <div className="bg-white border border-cream-200 rounded-3xl p-6 text-center text-xs text-stone-500">
                No hay integraciones activas que coincidan con este filtro.
                Revisa los servicios disponibles abajo para conectar uno nuevo.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {connectedIntegrations.map((item) => {
                  const isAiProvider =
                    item.slug === "openai" || item.slug === "gemini";
                  const aiMeta = isAiProvider
                    ? aiModels?.[item.slug as "openai" | "gemini"]
                    : null;
                  const stats = providerStats?.[item.slug];
                  const currentModelSelectValue =
                    item.modelMode === "pinned" && item.pinnedModel
                      ? item.pinnedModel
                      : "auto";
                  const activeModelInfo = aiMeta?.discovered?.find(
                    (m) => m.id === (item.activeModel || aiMeta.activeModel),
                  );

                  const statusBadge =
                    item.healthStatus === "error"
                      ? {
                          label: "Error",
                          dot: "bg-white",
                          cls: "bg-red-600 text-white",
                        }
                      : item.healthStatus === "degraded"
                        ? {
                            label: "Degradada",
                            dot: "bg-amber-500",
                            cls: "bg-amber-100 text-amber-900 border border-amber-300",
                          }
                        : {
                            label: "Activa",
                            dot: "bg-emerald-500",
                            cls: "bg-emerald-50 text-emerald-800 border border-emerald-200",
                          };

                  return (
                    <div
                      key={item.id}
                      className={`bg-white border rounded-3xl p-5 shadow-soft flex flex-col justify-between gap-4 transition-colors ${
                        item.healthStatus === "error"
                          ? "border-red-300"
                          : item.healthStatus === "degraded"
                            ? "border-amber-300"
                            : "border-cream-200 hover:border-cream-300"
                      }`}
                    >
                      <div className="space-y-3">
                        {/* Cabecera CRM con Logotipo + Estado */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <IntegrationBrandLogo
                              slug={item.slug}
                              category={item.category}
                              size="md"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="font-serif text-lg font-semibold text-stone-900 leading-tight">
                                  {item.name}
                                </h3>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cream-100 text-stone-600 border border-cream-200">
                                  {CATEGORY_LABELS[item.category]}
                                </span>
                              </div>
                              <p className="text-[11px] font-mono text-stone-400 mt-0.5 truncate">
                                {item.slug}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${statusBadge.cls}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`}
                            />
                            <span>{statusBadge.label}</span>
                          </span>
                        </div>

                  {item.description && (
                    <p className="text-xs text-stone-600 leading-relaxed">
                      {item.description}
                    </p>
                  )}

                  {/* Credencial en uso */}
                  <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-cream-200 flex items-center justify-between gap-3 flex-wrap text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <KeyRound className="w-4 h-4 text-[#174B3D] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-800">
                          {item.slug === "google_analytics"
                            ? item.keySource === "database"
                              ? "IDs configurados en BD (GTM / GA4)"
                              : item.keySource === "env"
                                ? "Variables de entorno (GTM / GA4)"
                                : "Sin IDs configurados"
                            : item.keySource === "database"
                              ? "API Key cifrada en BD"
                              : item.keySource === "env"
                                ? `Variable de entorno (${item.envVarName})`
                                : "Sin API Key configurada"}
                        </p>
                        {item.maskedKey && (
                          <p className="font-mono text-[11px] text-stone-500 truncate">
                            {item.maskedKey}
                          </p>
                        )}
                      </div>
                    </div>
                    {item.keySource === "database" &&
                      item.slug !== "google_analytics" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-[#174B3D] border border-emerald-200">
                          <ShieldCheck className="w-3 h-3" />
                          <span>AES-256</span>
                        </span>
                      )}
                  </div>

                  {item.slug === "culqi" && (
                    <div className="p-3 rounded-2xl bg-cream-50/70 border border-cream-200 flex items-center justify-between gap-2 flex-wrap text-xs">
                      <span className="text-stone-700 font-semibold">
                        Ambiente Culqi:
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          String(item.config?.publicKey || "").startsWith("pk_live_")
                            ? "bg-emerald-100 text-emerald-800"
                            : String(item.config?.publicKey || "").startsWith("pk_test_")
                              ? "bg-amber-100 text-amber-800"
                              : "bg-stone-100 text-stone-600"
                        }`}
                      >
                        {String(item.config?.publicKey || "").startsWith("pk_live_")
                          ? "Producción (Live)"
                          : String(item.config?.publicKey || "").startsWith("pk_test_")
                            ? "Sandbox (Pruebas)"
                            : "Falta Llave Pública"}
                      </span>
                    </div>
                  )}

                  {/* Selector de modelo dinámico + métricas + control de saldo (motores IA) */}
                  {(isAiProvider || item.category === "ai_image") && (() => {
                    const budgetSnap = computeBudgetSnapshot({
                      slug: item.slug,
                      name: item.name,
                      billingUrl: item.billingUrl,
                      rawConfig: item.config,
                    });
                    const isLowOrCritical =
                      budgetSnap.status === "low" ||
                      budgetSnap.status === "critical";

                    return (
                    <>
                    {isAiProvider && (
                    <div className="p-3 rounded-2xl bg-cream-50/70 border border-cream-200 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-600">
                          <Cpu className="w-3.5 h-3.5 text-[#174B3D]" />
                          <span>
                            Modelo activo:{" "}
                            <strong className="font-mono text-stone-900 normal-case">
                              {item.activeModel ||
                                aiMeta?.activeModel ||
                                "Auto"}
                            </strong>
                          </span>
                        </span>
                        {stats && (
                          <span className="text-[11px] text-stone-500 font-mono">
                            Mes: <strong>{stats.thisMonth}</strong> · Total:{" "}
                            <strong>{stats.total}</strong>
                          </span>
                        )}
                      </div>

                      {aiMeta && (
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Modelo para ${item.name}`}
                            value={currentModelSelectValue}
                            disabled={updatingModelSlug === item.slug}
                            onChange={(e) =>
                              void handleModelChange(item.slug, e.target.value)
                            }
                            className="flex-1 px-2.5 py-1.5 rounded-xl bg-white border border-cream-300 text-xs font-mono text-stone-800 focus:outline-none focus:border-[#174B3D] disabled:opacity-60"
                          >
                            <option value="auto">
                              Automático (último vigente:{" "}
                              {aiMeta.discovered[0]?.id || "auto"})
                            </option>
                            {aiMeta.discovered.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.id}
                                {m.shutdownDate
                                  ? ` (retiro: ${m.shutdownDate})`
                                  : ""}
                              </option>
                            ))}
                          </select>
                          {updatingModelSlug === item.slug && (
                            <Loader2 className="w-4 h-4 animate-spin text-[#174B3D] shrink-0" />
                          )}
                        </div>
                      )}

                      {activeModelInfo?.shutdownDate && (
                        <p className="text-[11px] text-amber-800">
                          Retiro programado por proveedor:{" "}
                          {activeModelInfo.shutdownDate} (failover automático
                          listo).
                        </p>
                      )}
                    </div>
                    )}

                    {/* Control Preventivo de Saldo y Alertas */}
                    <div
                      className={`p-3 rounded-2xl border space-y-2 text-xs ${
                        budgetSnap.status === "critical"
                          ? "bg-red-50/80 border-red-300"
                          : budgetSnap.status === "low"
                            ? "bg-amber-50/80 border-amber-300"
                            : "bg-[#FFFBF2] border-[#E8DEC8]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-700">
                          <Wallet className="w-3.5 h-3.5 text-[#94713F]" />
                          <span>Control de saldo</span>
                        </span>
                        {budgetSnap.status === "disabled" ||
                        budgetSnap.status === "unconfigured" ? (
                          <button
                            type="button"
                            onClick={() =>
                              setBudgetModalState({
                                integration: item,
                                mode: "sync_exact",
                              })
                            }
                            className="px-2.5 py-1 rounded-full bg-white hover:bg-cream-100 border border-[#D9C7AE] text-[#174B3D] text-[11px] font-bold cursor-pointer"
                          >
                            Configurar alerta
                          </button>
                        ) : (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              budgetSnap.status === "critical"
                                ? "bg-red-600 text-white"
                                : budgetSnap.status === "low"
                                  ? "bg-amber-200 text-amber-950"
                                  : "bg-emerald-100 text-emerald-900"
                            }`}
                          >
                            {budgetSnap.status === "critical"
                              ? "Saldo crítico"
                              : budgetSnap.status === "low"
                                ? "Saldo bajo"
                                : "Saldo saludable"}
                          </span>
                        )}
                      </div>

                      {budgetSnap.status !== "disabled" &&
                        budgetSnap.status !== "unconfigured" && (
                          <>
                            <div className="flex items-baseline justify-between gap-2">
                              <div>
                                <span
                                  className={`font-mono text-base font-extrabold ${
                                    budgetSnap.status === "critical"
                                      ? "text-red-700"
                                      : budgetSnap.status === "low"
                                        ? "text-amber-900"
                                        : "text-[#174B3D]"
                                  }`}
                                >
                                  {formatBudgetMoney(
                                    budgetSnap.remainingBalance,
                                    budgetSnap.budget.currency,
                                  )}
                                </span>
                                <span className="text-[11px] text-stone-500 ml-1.5">
                                  (~{budgetSnap.remainingImagesEstimate} img.)
                                </span>
                              </div>
                              <span className="text-[11px] text-stone-500 font-mono">
                                Mín:{" "}
                                {formatBudgetMoney(
                                  budgetSnap.budget.lowBalanceThreshold,
                                  budgetSnap.budget.currency,
                                )}
                              </span>
                            </div>

                            <div className="w-full h-1.5 rounded-full bg-stone-200/80 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  budgetSnap.status === "critical"
                                    ? "bg-red-600"
                                    : budgetSnap.status === "low"
                                      ? "bg-amber-500"
                                      : "bg-[#174B3D]"
                                }`}
                                style={{
                                  width: `${Math.max(4, budgetSnap.percentRemaining)}%`,
                                }}
                              />
                            </div>

                            <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                              <span className="text-[10px] text-stone-500">
                                {budgetSnap.budget.imagesSinceRecharge} img.
                                generadas ·{" "}
                                {formatBudgetMoney(
                                  budgetSnap.budget.costPerImage,
                                  budgetSnap.budget.currency,
                                )}
                                /img
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setBudgetModalState({
                                      integration: item,
                                      mode: "recharge_add",
                                    })
                                  }
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                                    isLowOrCritical
                                      ? "bg-[#174B3D] hover:bg-[#123d31] text-white"
                                      : "bg-white hover:bg-cream-100 border border-[#D9C7AE] text-[#174B3D]"
                                  }`}
                                >
                                  + Recargar
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setBudgetModalState({
                                      integration: item,
                                      mode: "sync_exact",
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-full bg-white hover:bg-cream-100 border border-cream-300 text-stone-700 text-[11px] font-semibold cursor-pointer"
                                >
                                  Ajustar
                                </button>
                              </div>
                            </div>
                          </>
                        )}
                    </div>
                    </>
                    );
                  })()}

                  {/* Alerta de error si aplica */}
                  {item.lastError &&
                    (item.healthStatus === "degraded" ||
                      item.healthStatus === "error") && (
                      <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-800 flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="font-semibold break-words">
                            {item.lastError}
                          </p>
                          {item.lastErrorAt && (
                            <p className="text-[10px] text-red-600 mt-0.5">
                              {new Date(item.lastErrorAt).toLocaleString(
                                "es-PE",
                              )}{" "}
                              · Se auto-resuelve al volver a responder bien.
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                  {/* Metadatos de última verificación y último uso */}
                  {(item.lastCheckedAt || item.lastUsedAt || stats?.lastUsedAt) && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-stone-400">
                      {item.lastCheckedAt && (
                        <span>
                          Última prueba:{" "}
                          {new Date(item.lastCheckedAt).toLocaleString("es-PE")}
                        </span>
                      )}
                      {(item.lastUsedAt || stats?.lastUsedAt) && (
                        <span>
                          Último uso:{" "}
                          {new Date(
                            item.lastUsedAt || stats!.lastUsedAt!,
                          ).toLocaleString("es-PE")}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Pie de tarjeta con acciones */}
                <div className="pt-3 border-t border-cream-100 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      disabled={testingSlug === item.slug}
                      onClick={() => void handleTestConnection(item)}
                      className="px-3 py-1.5 rounded-full bg-cream-100 hover:bg-cream-200 border border-cream-300 text-stone-800 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {testingSlug === item.slug ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Activity className="w-3 h-3 text-[#174B3D]" />
                      )}
                      <span>Probar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="px-3 py-1.5 rounded-full bg-white hover:bg-cream-50 border border-cream-300 text-stone-800 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>Configurar</span>
                    </button>

                    <button
                      type="button"
                      disabled={togglingSlug === item.slug}
                      onClick={() => void handleToggleEnabled(item)}
                      className={`px-3 py-1.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                        item.isEnabled
                          ? "bg-white hover:bg-amber-50 border-cream-300 text-stone-700"
                          : "bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-[#174B3D]"
                      }`}
                    >
                      <Power className="w-3 h-3" />
                      <span>{item.isEnabled ? "Pausar" : "Activar"}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {item.billingUrl && (
                      <a
                        href={item.billingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-bold text-[#174B3D] hover:underline inline-flex items-center gap-1"
                      >
                        <span>Ver saldo</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {!item.isSystem && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="p-1.5 rounded-full text-stone-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                        title="Eliminar integración personalizada"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* SECCIÓN 2: SERVICIOS PENDIENTES / DESHABILITADOS Y DIRECTORIO CRM (MINIMIZADO) */}
          {totalPendingOrCatalog > 0 && (
            <div className="bg-white border border-cream-200 rounded-3xl shadow-soft overflow-hidden">
              <button
                type="button"
                onClick={() => setShowCatalogSection((prev) => !prev)}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-cream-50/70 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-wrap">
                  <div className="flex items-center -space-x-2 shrink-0">
                    {[
                      ...inactiveDbIntegrations.map((i) => ({
                        slug: i.slug,
                        category: i.category,
                      })),
                      ...availableTemplates.map((t) => ({
                        slug: t.slug,
                        category: t.category,
                      })),
                    ]
                      .slice(0, 5)
                      .map((entry) => (
                        <div
                          key={entry.slug}
                          className="ring-2 ring-white rounded-xl"
                        >
                          <IntegrationBrandLogo
                            slug={entry.slug}
                            category={entry.category}
                            muted
                            size="sm"
                          />
                        </div>
                      ))}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-bold uppercase tracking-wider text-stone-700">
                        Pendientes y directorio de servicios ({totalPendingOrCatalog})
                      </p>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-100 text-stone-600 border border-stone-200">
                        Deshabilitadas / Sin conectar
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      {isCatalogExpanded
                        ? "Selecciona cualquier servicio para configurarlo y activarlo al instante."
                        : "Haz clic para expandir WhatsApp Cloud, Culqi, Mercado Pago, TikTok Ads, Stripe y más."}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#174B3D] shrink-0">
                  <span className="hidden sm:inline">
                    {isCatalogExpanded ? "Minimizar" : "Ver servicios"}
                  </span>
                  {isCatalogExpanded ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </span>
              </button>

              {isCatalogExpanded && (
                <div className="px-5 pb-5 pt-3 border-t border-cream-100 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {/* Integraciones registradas en BD pero pausadas o sin clave */}
                  {inactiveDbIntegrations.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-2xl bg-stone-50/80 border border-stone-200/90 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <IntegrationBrandLogo
                            slug={item.slug}
                            category={item.category}
                            muted
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-stone-800 truncate">
                              {item.name}
                            </p>
                            <span className="text-[10px] uppercase tracking-wider font-semibold text-stone-400">
                              {CATEGORY_LABELS[item.category]}
                            </span>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-200 text-stone-600 shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
                          <span>
                            {!item.isEnabled ? "Deshabilitada" : "Sin clave"}
                          </span>
                        </span>
                      </div>

                      {item.description && (
                        <p className="text-[11px] text-stone-500 line-clamp-2">
                          {item.description}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-200/70">
                        <div className="flex items-center gap-1.5">
                          {!item.isEnabled && item.keySource !== "none" ? (
                            <button
                              type="button"
                              disabled={togglingSlug === item.slug}
                              onClick={() => void handleToggleEnabled(item)}
                              className="px-3 py-1 rounded-full bg-[#174B3D] hover:bg-[#123d31] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                            >
                              <Power className="w-3 h-3" />
                              <span>Activar</span>
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="px-3 py-1 rounded-full bg-white hover:bg-cream-50 border border-stone-300 text-stone-700 text-[11px] font-semibold cursor-pointer"
                          >
                            Configurar
                          </button>
                        </div>
                        {!item.isSystem && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="p-1 rounded-full text-stone-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Eliminar integración"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Directorio CRM de servicios disponibles (aún no integrados) */}
                  {availableTemplates.map((tpl) => (
                    <div
                      key={tpl.slug}
                      className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-dashed border-cream-300 hover:border-[#174B3D]/50 transition-colors flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <IntegrationBrandLogo
                            slug={tpl.slug}
                            category={tpl.category}
                            muted
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-stone-800 truncate">
                              {tpl.name}
                            </p>
                            <span className="text-[10px] uppercase tracking-wider font-semibold text-stone-400">
                              {CATEGORY_LABELS[tpl.category]}
                            </span>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-100 text-stone-500 border border-stone-200 shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-stone-300" />
                          <span>No integrada</span>
                        </span>
                      </div>

                      <p className="text-[11px] text-stone-500 line-clamp-2">
                        {tpl.description}
                      </p>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-cream-200">
                        <button
                          type="button"
                          onClick={() => openTemplateModal(tpl)}
                          className="px-3 py-1 rounded-full bg-white hover:bg-[#174B3D] hover:text-white border border-cream-300 text-stone-800 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Conectar</span>
                        </button>
                        <a
                          href={tpl.billingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-semibold text-stone-500 hover:text-[#174B3D] inline-flex items-center gap-1"
                        >
                          <span>Panel</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Bloque colapsable opcional de Analítica de Calidad IA (oculto por defecto) */}
      {qualityAnalytics && (
        <div className="bg-white border border-cream-200 rounded-3xl shadow-soft overflow-hidden">
          <button
            type="button"
            onClick={() => setShowQualityAnalytics((prev) => !prev)}
            className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-cream-50/70 transition-colors cursor-pointer"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#174B3D]">
                Analítica de Calidad IA y Win-Rate de Clientes
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Comparativa histórica del Juez Automático y preferencia entre
                Propuesta 1 (OpenAI) y Propuesta 2 (Gemini).
              </p>
            </div>
            {showQualityAnalytics ? (
              <ChevronUp className="w-4 h-4 text-stone-500 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
            )}
          </button>

          {showQualityAnalytics && (() => {
            const totalSelected =
              qualityAnalytics.winRate.openai.selectedCount +
              qualityAnalytics.winRate.gemini.selectedCount;
            const openaiPct =
              totalSelected > 0
                ? Math.round(
                    (qualityAnalytics.winRate.openai.selectedCount /
                      totalSelected) *
                      100,
                  )
                : 0;
            const geminiPct = totalSelected > 0 ? 100 - openaiPct : 0;

            return (
              <div className="px-5 pb-5 pt-2 border-t border-cream-100 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {[
                  {
                    key: "openai",
                    title: "Propuesta 1 · OpenAI",
                    pct: openaiPct,
                    data: qualityAnalytics.winRate.openai,
                  },
                  {
                    key: "gemini",
                    title: "Propuesta 2 · Google Gemini",
                    pct: geminiPct,
                    data: qualityAnalytics.winRate.gemini,
                  },
                ].map((row) => (
                  <div
                    key={row.key}
                    className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-cream-200 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-stone-900">{row.title}</strong>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        Win-Rate: {row.pct}%
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2 rounded-xl bg-white border border-cream-200">
                        <span className="text-[10px] text-stone-500 block">
                          Elegida / Comprada
                        </span>
                        <span className="font-mono font-bold text-stone-900">
                          {row.data.selectedCount} / {row.data.purchasedCount}
                        </span>
                      </div>
                      <div className="p-2 rounded-xl bg-white border border-cream-200">
                        <span className="text-[10px] text-stone-500 block">
                          Nota Juez IA
                        </span>
                        <span className="font-mono font-bold text-[#174B3D]">
                          {row.data.avgQualityScore !== null
                            ? `${row.data.avgQualityScore}/10`
                            : "—"}
                        </span>
                      </div>
                      <div className="p-2 rounded-xl bg-white border border-cream-200">
                        <span className="text-[10px] text-stone-500 block">
                          Autocorregidas
                        </span>
                        <span className="font-mono font-bold text-amber-700">
                          {row.data.autoRetriedCount}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}

      {/* Modal Crear / Configurar Integración (react-hook-form + zod) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-cream-200 rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-cream-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-xl font-semibold text-stone-900">
                  {editingItem
                    ? `Configurar ${editingItem.name}`
                    : "Nueva integración externa"}
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Las API Keys se cifran con AES-256-GCM antes de guardarse en
                  PostgreSQL.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-full text-stone-400 hover:text-stone-700 hover:bg-cream-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              noValidate
              onSubmit={handleSubmit(onSubmitForm)}
              className="p-6 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormInput
                  label="Nombre visible"
                  required
                  placeholder="Ej. Culqi Pagos"
                  error={errors.name?.message}
                  {...register("name")}
                />
                <FormInput
                  label="Identificador (slug)"
                  required
                  placeholder="Ej. culqi"
                  readOnly={Boolean(editingItem)}
                  className={
                    editingItem
                      ? "bg-stone-100 text-stone-500 font-mono cursor-not-allowed"
                      : "font-mono"
                  }
                  error={errors.slug?.message}
                  {...register("slug")}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormSelect
                  label="Categoría"
                  required
                  error={errors.category?.message}
                  {...register("category")}
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </FormSelect>
                <FormInput
                  label="Variable .env de respaldo"
                  placeholder="Ej. CULQI_SECRET_KEY"
                  className="font-mono"
                  helperText="Opcional si cargas la clave directa abajo."
                  error={errors.envVarName?.message}
                  {...register("envVarName")}
                />
              </div>

              <FormTextarea
                label="Descripción de uso"
                rows={2}
                placeholder="Para qué utiliza Apolena esta conexión..."
                error={errors.description?.message}
                {...register("description")}
              />

              {/* Parámetros específicos por proveedor (opcional, fallback automático a .env) */}
              {watchedSlug === "resend" && (
                <div className="p-3.5 rounded-2xl bg-cream-50 border border-cream-200 space-y-2">
                  <FormInput
                    label="Correo remitente (RESEND_FROM_EMAIL)"
                    placeholder="Apolena <notificaciones@apolena.shop>"
                    helperText="Dejar vacío para usar RESEND_FROM_EMAIL del entorno."
                    error={errors.fromEmail?.message}
                    {...register("fromEmail")}
                  />
                </div>
              )}

              {watchedSlug === "meta_capi" && (
                <div className="p-3.5 rounded-2xl bg-cream-50 border border-cream-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormInput
                    label="Meta Pixel ID"
                    placeholder="Ej. 1169618132092635"
                    className="font-mono"
                    helperText="Si está vacío, usa NEXT_PUBLIC_FACEBOOK_PIXEL_ID."
                    error={errors.pixelId?.message}
                    {...register("pixelId")}
                  />
                  <FormInput
                    label="Test Event Code (opcional)"
                    placeholder="Ej. TEST12345"
                    className="font-mono"
                    helperText="Solo para pruebas en Meta Events Manager."
                    error={errors.testEventCode?.message}
                    {...register("testEventCode")}
                  />
                </div>
              )}

              {watchedSlug === "google_analytics" && (
                <div className="p-3.5 rounded-2xl bg-cream-50 border border-cream-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormInput
                    label="GTM Container ID"
                    placeholder="Ej. GTM-MBQVN3Q6"
                    className="font-mono"
                    helperText="Si está vacío, usa NEXT_PUBLIC_GTM_ID."
                    error={errors.gtmId?.message}
                    {...register("gtmId")}
                  />
                  <FormInput
                    label="GA4 Measurement ID"
                    placeholder="Ej. G-9X9Y5M9H9D"
                    className="font-mono"
                    helperText="Si está vacío, usa NEXT_PUBLIC_GA_MEASUREMENT_ID."
                    error={errors.gaMeasurementId?.message}
                    {...register("gaMeasurementId")}
                  />
                </div>
              )}

              {watchedSlug === "google_oauth" && (
                <div className="p-3.5 rounded-2xl bg-cream-50 border border-cream-200 space-y-2">
                  <FormInput
                    label="Google Client ID (GOOGLE_CLIENT_ID)"
                    placeholder="xxxx.apps.googleusercontent.com"
                    className="font-mono"
                    helperText="Si está vacío, usa GOOGLE_CLIENT_ID del entorno."
                    error={errors.clientId?.message}
                    {...register("clientId")}
                  />
                </div>
              )}

              {watchedSlug === "culqi" && (
                <div className="p-3.5 rounded-2xl bg-cream-50 border border-cream-200 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormInput
                      label="Llave Pública Culqi (pk_test_... o pk_live_...)"
                      placeholder="pk_test_xxxxxxxxxxxx"
                      className="font-mono"
                      helperText="Si está vacío, usa NEXT_PUBLIC_CULQI_PUBLIC_KEY."
                      error={errors.publicKey?.message}
                      {...register("publicKey")}
                    />
                    <FormInput
                      label={
                        editingItem?.config?.hasWebhookSecret
                          ? "Rotar Webhook Secret (dejar vacío para mantener el actual)"
                          : "Webhook Secret (obligatorio para webhooks)"
                      }
                      type="password"
                      autoComplete="new-password"
                      placeholder={
                        typeof editingItem?.config?.webhookSecretHint === "string"
                          ? `Actual: ${editingItem.config.webhookSecretHint}`
                          : "Token secreto seguro (32+ caracteres)"
                      }
                      className="font-mono"
                      helperText="URL para CulqiPanel: /api/payments/webhooks/culqi?secret=TU_SECRETO (acepta también Basic Auth o Bearer)."
                      error={errors.webhookSecret?.message}
                      {...register("webhookSecret")}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <FormCheckbox
                      label="Tarjetas (Visa, Mastercard, Amex, Diners)"
                      {...register("culqiEnableCard")}
                    />
                    <FormCheckbox
                      label="Yape automático"
                      {...register("culqiEnableYape")}
                    />
                    <FormCheckbox
                      label="Cuotas sin/con intereses"
                      {...register("culqiEnableInstallments")}
                    />
                  </div>
                </div>
              )}

              {/* Campo seguro de API Key (oculto para integraciones solo de IDs públicos como GA/GTM) */}
              {watchedSlug !== "google_analytics" && (
                <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-cream-200 space-y-2.5">
                  <div className="relative">
                    <FormInput
                      label={
                        watchedSlug === "google_oauth"
                          ? editingItem?.hasDatabaseKey
                            ? "Rotar Google Client Secret (dejar vacío para mantener el actual)"
                            : "Google Client Secret"
                          : editingItem?.hasDatabaseKey
                            ? "Rotar / reemplazar API Key (dejar vacío para mantener la actual)"
                            : "API Key o Token secreto"
                      }
                      type={showApiKeyInput ? "text" : "password"}
                      autoComplete="new-password"
                      disabled={Boolean(clearDbKeyChecked)}
                      placeholder={
                        editingItem?.maskedKey
                          ? `Actual: ${editingItem.maskedKey}`
                          : "Pega aquí tu API Key secreta..."
                      }
                      className="pr-10 font-mono"
                      error={errors.apiKey?.message}
                      {...register("apiKey")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKeyInput((prev) => !prev)}
                      className="absolute right-3 top-7 text-stone-400 hover:text-stone-700 cursor-pointer"
                      aria-label="Mostrar u ocultar clave"
                    >
                      {showApiKeyInput ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {editingItem?.hasDatabaseKey && (
                    <FormCheckbox
                      label="Eliminar clave guardada en BD y volver a usar la variable .env"
                      {...register("clearDatabaseKey")}
                    />
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FormInput
                  label="URL de facturación / saldo"
                  type="url"
                  placeholder="https://..."
                  error={errors.billingUrl?.message}
                  {...register("billingUrl")}
                />
                <FormInput
                  label="Endpoint de healthcheck (opcional)"
                  type="url"
                  placeholder="https://api.ejemplo.com/v1/me"
                  helperText="Usado al pulsar Probar en integraciones propias."
                  error={errors.healthCheckUrl?.message}
                  {...register("healthCheckUrl")}
                />
              </div>

              <FormCheckbox
                label="Integración habilitada en producción"
                {...register("isEnabled")}
              />

              <div className="pt-3 border-t border-cream-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-full bg-[#174B3D] hover:bg-[#123d31] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isSubmitting ? "Guardando..." : "Guardar integración"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Control Preventivo de Saldo IA */}
      <AiBudgetModal
        integration={budgetModalState?.integration || null}
        initialMode={budgetModalState?.mode || "sync_exact"}
        onClose={() => setBudgetModalState(null)}
        onSaved={() => {
          void loadIntegrations(false);
          onRefreshHealth?.();
        }}
        showToast={showToast}
      />

      {/* Modal confirmar eliminación (solo integraciones personalizadas) */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Eliminar integración"
        description={
          <span>
            Se eliminará <strong>{deleteTarget?.name}</strong> (
            <code>{deleteTarget?.slug}</code>) y su clave cifrada en base de
            datos. Esta acción no se puede deshacer.
          </span>
        }
        confirmLabel="Sí, eliminar"
        variant="destructive"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
