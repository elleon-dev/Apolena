"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Header } from "@/components/Header";
import { EditOrderModal } from "@/components/EditOrderModal";
import { EditTrackingModal } from "@/components/EditTrackingModal";
import { SendToSupplierModal } from "@/components/SendToSupplierModal";
import { AdminCouponsTab } from "@/components/AdminCouponsTab";
import { AdminSubscribersTab } from "@/components/AdminSubscribersTab";
import { AdminPromotionalDiscountsPanel } from "@/components/admin/AdminPromotionalDiscountsPanel";
import { AdminAbandonedCartsPanel } from "@/components/admin/AdminAbandonedCartsPanel";
import { AdminIntegrationsPanel } from "@/components/AdminIntegrationsPanel";
import { AdminCatalogInsightsModal } from "@/components/AdminCatalogInsightsModal";
import { AdminDesignMetaFields } from "@/components/admin/AdminDesignMetaFields";
import { AdminDesignTestModal } from "@/components/admin/AdminDesignTestModal";
import { AdminRegenerateDesignImageModal } from "@/components/AdminRegenerateDesignImageModal";
import { AdminOptionGroupsPanel } from "@/components/admin/catalog/AdminOptionGroupsPanel";
import {
  AdminPortraitCategoriesSection,
  type PortraitCategoryItem,
} from "@/components/AdminPortraitCategoriesSection";
import {
  getArtTechniqueOption,
  getSubjectModeOption,
  resolveTemplateMeta,
} from "@/lib/studio-templates";
import { isDuoCharacterId } from "@/lib/duo-wall-art";
import {
  formatBudgetMoney,
  type AiProviderBudgetSnapshot,
} from "@/lib/ai-balance-shared";
import { WorldCountryMultiSelect } from "@/components/ui/WorldCountryMultiSelect";
import { PaginationBar } from "@/components/ui/PaginationBar";
import {
  isPricingDiscountActive,
  resolveSizePricing,
} from "@/lib/pricing-discounts";
import {
  getPetInscriptionCssStyle,
  type PetInscriptionColorId,
} from "@/lib/pet-inscription";
import {
  MAX_CHARACTER_VARIANTS,
  appendVariantImageToEnd,
  ensureAtLeastOneVariant,
  parseCharacterVariantUrls,
  promoteVariantToPrimary,
  reorderCharacterVariants,
  syncDefaultCharacterImageIntoVariants,
} from "@/lib/character-variants";
import {
  AdminDashboardSidebar,
  getAdminTabMeta,
  type AdminDashboardTab,
  type SidebarCatalogFamilyItem,
} from "@/components/AdminDashboardSidebar";
import {
  getProductFamilyMeta,
  isWallArtCanvasProduct,
} from "@/lib/product-registry";
import { resolveOrderProductEntry } from "@/components/admin/orders/orderProductRegistry";
import {
  getAllOrderItems,
  getOrderConsolidationProgress,
  getOrderProductGroupKeys,
  getOrderProductGroupLabel,
  getOrderProductMeta,
  getOrderProductType,
  resolveOrderFulfillmentMode,
  type OrderPackageItem,
} from "@/components/admin/orders/types";
import { OrderProductBadge } from "@/components/admin/orders/shared/OrderProductBadge";
import { OrderCustomerShippingCard } from "@/components/admin/orders/shared/OrderCustomerShippingCard";
import { OrderFinanceBillingCard } from "@/components/admin/orders/shared/OrderFinanceBillingCard";
import { OrderCourierCard } from "@/components/admin/orders/shared/OrderCourierCard";
import { OrderMultiItemPanel } from "@/components/admin/orders/shared/OrderMultiItemPanel";
import type { DiscountCoupon } from "@/lib/coupons";
import { ConfirmModal } from "@/components/ConfirmModal";
import { OrderTrackingStepper } from "@/components/OrderTrackingStepper";
import { PetPhotoCropModal } from "@/components/canvas/PetPhotoCropModal";
import { parseDeliveryPinFromOrder } from "@/lib/delivery-location";
import { useCharacterEngagement } from "@/hooks/useCharacterEngagement";
import { useRealtimeAdminOrders } from "@/hooks/useRealtimeAdminOrders";
import { formatMoney } from "@/lib/payments/currencies";
import {
  computeOrderDashboardMetrics,
  isOrderCancelledOrRefunded,
  matchesOrderStatusFilter,
  type OrderDashboardStatusFilter,
} from "@/lib/orders-metrics";
import {
  Shield,
  ShieldCheck,
  Crown,
  Hammer,
  Truck,
  PackageCheck,
  CheckCircle2,
  Mail,
  UserPlus,
  Search,
  X,
  Loader2,
  MapPin,
  Frame,
  ExternalLink,
  Lock,
  Sparkles,
  Check,
  AlertCircle,
  Eye,
  Clock,
  BellRing,
  Copy,
  Plus,
  Pencil,
  Trash2,
  Image as ImageIcon,
  Palette,
  Ruler,
  ImagePlus,
  Layers,
  Save,
  BarChart3,
  Upload,
  RefreshCw,
  Gift,
  Maximize2,
  GripVertical,
  Heart,
  Pin,
  LayoutGrid,
  List,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Crop,
  Tag,
  XCircle,
  FlaskConical,
} from "lucide-react";
import type {
  OrderRecord,
  ProductType,
  EmailQueueRecord,
  ProductRecord,
  ProductCustomizationConfig,
  ProductFinishOption,
  PlatformSettingsMap,
  ProfileRecord,
  NewsletterSubscriberRecord,
} from "@/lib/db-service";
import type { FamousCharacter } from "@/data/characters";
import {
  inferCharacterCategory,
  resolveCatalogCategories,
} from "@/lib/character-categories";
import { AdminCategoriesSection } from "@/components/AdminCategoriesSection";
import {
  exportPrintReadyImage,
  resolvePrintBleedSpec,
  CANVAS_WRAP_BLEED_CM,
  type PrintPreset,
  type FrameOption,
} from "@/lib/print-export";
import type { UserRole } from "@/lib/auth";
import { setCachedSessionUser } from "@/lib/client-session";

const SUPER_ADMIN_EMAIL = "nmoriano26@gmail.com";

function isAdminRole(role?: string | null): boolean {
  return role === "admin" || role === "super_admin";
}

type SanitizedUser = Omit<ProfileRecord, "password_hash">;

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  phone?: string;
  avatar_url?: string | null;
}

/**
 * Prioridad operativa para que el administrador vea siempre primero
 * las órdenes recientes/pendientes que requieren atención inmediata.
 */
function getOrderOperationalPriority(order: OrderRecord): number {
  if (isOrderCancelledOrRefunded(order)) return 99;
  if (order.status === "delivered" || order.status === "completed") return 50;
  // Si aún falta verificar el pago, máxima alerta (Prioridad 1)
  if (order.payment_status === "partial_pending") return 1;
  // Estado inicial: Pendiente de envío al proveedor
  if (order.status === "pending") return 2;
  // En Fabricación
  if (order.status === "manufacturing") return 3;
  // En Camino
  if (order.status === "in_transit") return 4;
  return 10;
}

function formatRelativeTime(isoDate: string): string {
  const created = new Date(isoDate).getTime();
  if (Number.isNaN(created)) return "";
  const diffMinutes = Math.max(0, Math.floor((Date.now() - created) / 60000));
  if (diffMinutes < 1) return "Hace instantes";
  if (diffMinutes < 60) return `Hace ${diffMinutes} min`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Ayer";
  if (diffDays < 7) return `Hace ${diffDays} días`;
  return new Date(isoDate).toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "short",
  });
}

export default function AdminDashboardPage() {

  const [confirmModalData, setConfirmModalData] = useState<{
    open: boolean;
    title: string;
    description: string;
    variant: "default" | "destructive" | "success";
    action: () => Promise<void>;
  }>({
    open: false,
    title: "",
    description: "",
    variant: "default",
    action: async () => {},
  });


  const [activeTab, setActiveTab] = useState<AdminDashboardTab>("orders");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [coupons, setCoupons] = useState<DiscountCoupon[]>([]);
  const [subscribers, setSubscribers] = useState<NewsletterSubscriberRecord[]>([]);

  const [currentUser, setCurrentUser] = useState<SessionUser | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [users, setUsers] = useState<SanitizedUser[]>([]);
  const [emailQueue, setEmailQueue] = useState<EmailQueueRecord[]>([]);
  const [emailCounts, setEmailCounts] = useState<{
    total: number;
    pending: number;
    sent: number;
    failed: number;
  }>({ total: 0, pending: 0, sent: 0, failed: 0 });
  const [emailTemplates, setEmailTemplates] = useState<string[]>([]);
  const [emailSearch, setEmailSearch] = useState("");
  const [emailStatusFilter, setEmailStatusFilter] = useState<
    "all" | "sent" | "pending" | "failed"
  >("all");
  const [emailTemplateFilter, setEmailTemplateFilter] = useState("all");
  const [emailPage, setEmailPage] = useState(1);
  const [emailPagination, setEmailPagination] = useState({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  });
  const [isLoadingEmails, setIsLoadingEmails] = useState(false);
  const emailAbortRef = useRef<AbortController | null>(null);
  const emailReqSeqRef = useRef(0);

  // Paginación ligera de Órdenes, Usuarios y Personajes IA
  const [ordersPage, setOrdersPage] = useState(1);
  const [usersPage, setUsersPage] = useState(1);
  const [charsPage, setCharsPage] = useState(1);
  const ORDERS_PAGE_SIZE = 12;
  const USERS_PAGE_SIZE = 12;
  const CHARS_GRID_PAGE_SIZE = 12;

  const [abandonedCartsCount, setAbandonedCartsCount] = useState<number>(0);

  // Contadores rápidos de sidebar y estado de carga lazy por módulo
  const [sidebarCounts, setSidebarCounts] = useState<{
    emails: number;
    users: number;
    subscribers: number;
    coupons: number;
    cuadros: number;
    fotolienzo: number;
    extraFamilies?: Array<{ category: string; count: number }>;
  }>({
    emails: 0,
    users: 0,
    subscribers: 0,
    coupons: 0,
    cuadros: 0,
    fotolienzo: 0,
    extraFamilies: [],
  });
  const [loadedModules, setLoadedModules] = useState<{
    emails: boolean;
    users: boolean;
    products: boolean;
    coupons: boolean;
    subscribers: boolean;
    aiHealthFull: boolean;
  }>({
    emails: false,
    users: false,
    products: false,
    coupons: false,
    subscribers: false,
    aiHealthFull: false,
  });
  const [loadingModule, setLoadingModule] = useState<string | null>(null);
  const [isResendConfigured, setIsResendConfigured] = useState<boolean>(false);
  const [isRetryingEmails, setIsRetryingEmails] = useState(false);
  const [retryingEmailId, setRetryingEmailId] = useState<string | null>(null);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [portraitCategories, setPortraitCategories] = useState<
    PortraitCategoryItem[]
  >([]);
  const [settings, setSettings] = useState<PlatformSettingsMap | null>(null);

  // Dynamic Cuadros Personalizados Configurator State
  const [cuadrosSection, setCuadrosSection] = useState<
    | "characters"
    | "portrait_categories"
    | "categories"
    | "frames"
    | "sizes"
    | "finishes"
  >("characters");
  const [couponsSubTab, setCouponsSubTab] = useState<"coupons" | "discounts">(
    "coupons",
  );
  const [adminCharCategoryFilter, setAdminCharCategoryFilter] =
    useState<string>("Todos");
  const [adminCharSubjectFilter, setAdminCharSubjectFilter] =
    useState<string>("all");
  const [adminCharSubcategoryFilter, setAdminCharSubcategoryFilter] =
    useState<string>("all");
  const [adminCharStatusFilter, setAdminCharStatusFilter] = useState<
    "all" | "active" | "hidden"
  >("all");
  const [adminCharSearch, setAdminCharSearch] = useState<string>("");
  const [adminCharViewMode, setAdminCharViewMode] = useState<"grid" | "list">(
    "grid",
  );
  const [isSavingCuadros, setIsSavingCuadros] = useState(false);
  const [adminEmailsInput, setAdminEmailsInput] = useState<string>(
    "apolenaperu@gmail.com",
  );
  const [supplierEmailInput, setSupplierEmailInput] = useState<string>(
    "mariano260996@gmail.com",
  );
  const [deletingOrder, setDeletingOrder] = useState<OrderRecord | null>(null);
  const [isDeletingOrder, setIsDeletingOrder] = useState(false);

  // Character Modal State
  const [showCharacterModal, setShowCharacterModal] = useState(false);
  const [showCatalogInsightsModal, setShowCatalogInsightsModal] =
    useState(false);
  const [previewCharacterImage, setPreviewCharacterImage] = useState<{
    url: string;
    title: string;
    subtitle?: string;
    gallery?: Array<{ url: string; label?: string }>;
    activeIndex?: number;
  } | null>(null);
  const [editingCharacterId, setEditingCharacterId] = useState<string | null>(
    null,
  );
  const [isAnalyzingCharacter, setIsAnalyzingCharacter] = useState(false);
  const [analysisSuccessMsg, setAnalysisSuccessMsg] = useState<string | null>(
    null,
  );
  const [analysisErrorMsg, setAnalysisErrorMsg] = useState<string | null>(null);
  const [showAdvancedSample, setShowAdvancedSample] = useState(false);
  const [testingCharacter, setTestingCharacter] =
    useState<FamousCharacter | null>(null);
  const [regeneratingCharacter, setRegeneratingCharacter] =
    useState<FamousCharacter | null>(null);
  const [draggedVariantIdx, setDraggedVariantIdx] = useState<number | null>(
    null,
  );
  const [dragOverVariantIdx, setDragOverVariantIdx] = useState<number | null>(
    null,
  );
  const [variantCropSession, setVariantCropSession] = useState<{
    mode: "append" | "replace";
    targetIndex?: number;
    queue: string[];
    currentIndex: number;
  } | null>(null);
  const [charForm, setCharForm] = useState<FamousCharacter>({
    id: "",
    name: "",
    characterTitle: "",
    universe: "",
    description: "",
    accentColor: "bg-terracotta-500",
    tagColor: "bg-white/90 text-stone-800 border-stone-200/80",
    maskUrl: "/masks/default-mask.png",
    characterImageUrl: "",
    fusionSampleUrl: "",
    lifestylePreviewUrl: "",
    variantPreviewUrls: [],
    prompt: "",
    negativePrompt:
      "human face, human hands, cartoon, illustration, low quality, blurry, deformed eyes",
    isAvailable: true,
  });

  // Frame Modal State
  const [showFrameModal, setShowFrameModal] = useState(false);
  const [editingFrameId, setEditingFrameId] = useState<string | null>(null);
  const [frameForm, setFrameForm] = useState<FrameOption>({
    id: "",
    name: "",
    description: "",
    priceModifierPen: 0,
    colorHex: "#1C1917",
    imageUrl: null,
    images: [],
    isAvailable: true,
  });

  // Print Size Modal State
  const [showSizeModal, setShowSizeModal] = useState(false);
  const [editingSizeId, setEditingSizeId] = useState<string | null>(null);
  const [sizeForm, setSizeForm] = useState<PrintPreset>({
    id: "",
    tier: "",
    label: "",
    cmDimensions: "",
    inchDimensions: "",
    dpi: 300,
    baseWidthPx: 4724,
    baseHeightPx: 5906,
    recommendedUse: "",
    pricePen: 230,
    isAvailable: true,
  });

  const [isLoading, setIsLoading] = useState(true);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  // Filters & Modal for Orders
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] =
    useState<OrderDashboardStatusFilter>("priority_all");
  const [orderProductTypeFilter, setOrderProductTypeFilter] =
    useState<string>("all");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [supplierModalOrder, setSupplierModalOrder] =
    useState<OrderRecord | null>(null);
  const [supplierModalItem, setSupplierModalItem] =
    useState<OrderPackageItem | null>(null);
  const [updatingItemId, setUpdatingItemId] = useState<string | null>(null);
  const [aiHealthData, setAiHealthData] = useState<{
    health: {
      activeAlert: boolean;
      alertCount: number;
      lastAlertAt: string | null;
      lastProvider: string;
      lastReason: string;
      lastReporterEmail: string | null;
      resolvedAt: string | null;
    };
    envStatus: { openai: boolean; gemini: boolean; fal: boolean };
    providerStats: Record<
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
    budgetSnapshots?: AiProviderBudgetSnapshot[];
    lowBalanceAlerts?: AiProviderBudgetSnapshot[];
    modelRegistry?: {
      config: {
        openaiImageModel: string;
        geminiImageModel: string;
        updatedAt?: string;
        updatedBy?: string;
      };
      openai: {
        activeModel: string;
        orderedModels: string[];
        discovered: Array<{
          id: string;
          displayName?: string;
          shutdownDate?: string | null;
        }>;
      };
      gemini: {
        activeModel: string;
        orderedModels: string[];
        discovered: Array<{
          id: string;
          displayName?: string;
          shutdownDate?: string | null;
        }>;
      };
    };
  } | null>(null);
  const [isResolvingAiAlert, setIsResolvingAiAlert] = useState(false);
  const [voucherPreviewModal, setVoucherPreviewModal] = useState<{
    url: string;
    title: string;
    subtitle?: string;
    petInscriptionName?: string | null;
    petInscriptionColor?: PetInscriptionColorId | null;
  } | null>(null);
  const [copiedTrackingId, setCopiedTrackingId] = useState<string | null>(null);
  const [copiedDedicationId, setCopiedDedicationId] = useState<string | null>(null);
  const [downloadingMasterOrderId, setDownloadingMasterOrderId] = useState<
    string | null
  >(null);

  const handleUpdateItemStatus = async (
    orderId: string,
    itemId: string,
    itemStatus: "pending" | "manufacturing" | "ready_at_hub",
  ) => {
    setUpdatingItemId(itemId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_item_status",
          itemId,
          itemStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          "error",
          data?.error || "No se pudo actualizar el estado del producto.",
        );
        return;
      }
      if (data?.order) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? data.order : o)),
        );
      }
      showToast(
        "success",
        itemStatus === "ready_at_hub"
          ? "Producto marcado como recibido en oficina Apolena."
          : "Estado del producto actualizado.",
      );
    } catch {
      showToast("error", "Error de conexión al actualizar el producto.");
    } finally {
      setUpdatingItemId(null);
    }
  };

  const handleDownloadMasterWithBleed = async (
    order: OrderRecord,
    explicitItem?: OrderPackageItem,
  ) => {
    const item = explicitItem || order.packages?.[0]?.items?.[0];
    if (!item) return;

    setDownloadingMasterOrderId(order.id);

    let imageSrc = item.customizations?.master_art_url || null;
    const isWatermarked = (url?: string | null) =>
      Boolean(
        url &&
          (url.includes("/previews/") || url.includes("/uploads/previews/")),
      );

    // Si no tiene master_art_url o apunta a una vista previa con marca de agua, consultar al servidor
    if (!imageSrc || isWatermarked(imageSrc)) {
      try {
        const res = await fetch(
          `/api/admin/orders/${order.id}?itemId=${encodeURIComponent(item.id)}`,
        );
        if (res.ok) {
          const data = await res.json();
          if (data.masterArtUrl && !isWatermarked(data.masterArtUrl)) {
            imageSrc = data.masterArtUrl;
            // Actualizar solo el item descargado en el estado local preservando los demás ítems
            setOrders((prev) =>
              prev.map((o) => {
                if (o.id !== order.id) return o;
                return {
                  ...o,
                  packages: (o.packages || []).map((pkg) => ({
                    ...pkg,
                    items: (pkg.items || []).map((itm) =>
                      itm.id === item.id
                        ? {
                            ...itm,
                            customizations: {
                              ...(itm.customizations || {}),
                              master_art_url: data.masterArtUrl,
                            },
                          }
                        : itm,
                    ),
                  })),
                };
              }),
            );
          }
        }
      } catch (err) {
        console.warn(
          "No se pudo obtener el archivo maestro limpio del servidor:",
          err,
        );
      }
    }

    if (!imageSrc) {
      imageSrc =
        item.generated_art_url ||
        item.pet_photo_url ||
        "/samples/cat-suit.jpg";
    }

    const bleedSpec = resolvePrintBleedSpec(
      {
        sizeId: item.customizations?.size_id,
        cmDimensions:
          item.customizations?.cm_dimensions || item.customizations?.size_label,
      },
      CANVAS_WRAP_BLEED_CM,
    );

    const finishMode =
      item.customizations?.finish_mode === "museum-matte"
        ? "museum-matte"
        : "full-bleed";

    const inscriptionPetName =
      (item.customizations?.pet_inscription?.enabled &&
        item.customizations?.pet_inscription?.pet_name?.trim()) ||
      item.customizations?.pet_name?.trim() ||
      null;
    const inscriptionPetColor =
      item.customizations?.pet_inscription?.color || "white";

    try {
      const isPencilItem =
        item.customizations?.product_type === "retrato_lapiz" ||
        (item.customizations as any)?.inscription_layout === "bottom-centered";
      const exported = await exportPrintReadyImage(
        imageSrc,
        bleedSpec.preset,
        finishMode,
        CANVAS_WRAP_BLEED_CM,
        inscriptionPetName,
        isPencilItem ? "dark" : inscriptionPetColor,
        {
          cropPosition: item.customizations?.crop_position || null,
          orientation: item.customizations?.orientation || null,
          dedicationQuote:
            typeof (item.customizations as any)?.dedication_quote === "string"
              ? (item.customizations as any).dedication_quote
              : null,
          inscriptionLayout: isPencilItem
            ? "bottom-centered"
            : "corner-diagonal",
        },
      );

      const orderProdType = getOrderProductType(order);
      const productSlug =
        orderProdType === "fotolienzo"
          ? "fotolienzo"
          : orderProdType === "retrato_lapiz"
            ? "retrato-lapiz"
            : orderProdType === "cuadros_duo"
              ? "cuadro-duo"
              : "cuadro";
      const fileName = `Orden-${order.order_code}-${productSlug}-${bleedSpec.faceWidthCm}x${bleedSpec.faceHeightCm}cm-impresion-${bleedSpec.totalWidthCm}x${bleedSpec.totalHeightCm}cm-300DPI.png`;

      if (exported.blob) {
        const blobUrl = URL.createObjectURL(exported.blob);
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
      } else {
        const link = document.createElement("a");
        link.href = exported.dataUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }

      showToast(
        "success",
        `Archivo Maestro HD descargado en ${bleedSpec.totalCmLabel} (+${CANVAS_WRAP_BLEED_CM} cm en los 4 lados para remangado).`,
      );
    } catch {
      // Fallback directo si la imagen externa tiene restricción CORS
      window.open(imageSrc, "_blank", "noopener,noreferrer");
      showToast(
        "error",
        "No se pudo procesar en navegador por CORS; se abrió la imagen original en una nueva pestaña.",
      );
    } finally {
      setDownloadingMasterOrderId(null);
    }
  };

  const [editingOrder, setEditingOrder] = useState<OrderRecord | null>(null);
  const [editingTrackingOrder, setEditingTrackingOrder] =
    useState<OrderRecord | null>(null);

  const handleOrderUpdated = (updatedOrder: OrderRecord) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
    );
    showToast("success", "Expediente de la orden actualizado correctamente.");
  };
  // Filters & Modal for Users
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<
    "all" | "super_admin" | "admin" | "user"
  >("all");
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPhone, setNewUserPhone] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] = useState<UserRole>("user");
  const [isCreatingUser, setIsCreatingUser] = useState(false);

  // Feedback alerts
  const [feedbackMessage, setFeedbackMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setFeedbackMessage({ type, text });
    setTimeout(() => setFeedbackMessage(null), 4000);
  };

  const copyTracking = (trackingId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(trackingId);
    setCopiedTrackingId(trackingId);
    setTimeout(() => setCopiedTrackingId(null), 2000);
  };

  const copyDedication = (text: string, id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopiedDedicationId(id);
    showToast("success", "Dedicatoria copiada al portapapeles.");
    setTimeout(() => setCopiedDedicationId(null), 2500);
  };

  const {
    connectionState: realtimeState,
    isSyncing: isRealtimeSyncing,
    lastSyncedAt: lastOrdersSyncedAt,
    refreshNow: refreshOrdersNow,
    seedKnownOrders,
  } = useRealtimeAdminOrders({
    enabled: Boolean(currentUser && isAdminRole(currentUser.role)),
    onOrdersSync: (freshOrders, _freshEmailQueue, freshCounts) => {
      setOrders(freshOrders);
      if (typeof freshCounts?.emails === "number") {
        setSidebarCounts((prev) => ({
          ...prev,
          emails: freshCounts.emails as number,
        }));
      }
    },
    onNewOrders: (added) => {
      if (added.length === 1) {
        const o = added[0];
        const ptLabel = getOrderProductMeta(getOrderProductType(o)).shortLabel;
        showToast(
          "success",
          `Nueva orden recibida: ${o.order_code} (${ptLabel}) · S/ ${o.total_amount.toFixed(2)}`,
        );
      } else if (added.length > 1) {
        showToast(
          "success",
          `${added.length} nuevas órdenes recibidas en tiempo real.`,
        );
      }
    },
  });

  // Cargar contador inicial de carritos y retratos recuperables (30 días) para el badge del sidebar
  useEffect(() => {
    if (!currentUser || !isAdminRole(currentUser.role)) return;
    let cancelled = false;
    fetch("/api/admin/abandoned-carts?range=30d", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && typeof json?.funnel?.recoverableCount === "number") {
          setAbandonedCartsCount(json.funnel.recoverableCount);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  const loadEmailsPage = useCallback(
    async (opts?: {
      page?: number;
      status?: "all" | "sent" | "pending" | "failed";
      template?: string;
      q?: string;
    }) => {
      const targetPage = opts?.page ?? emailPage;
      const targetStatus = opts?.status ?? emailStatusFilter;
      const targetTemplate = opts?.template ?? emailTemplateFilter;
      const targetQ = opts?.q ?? emailSearch;

      emailAbortRef.current?.abort();
      const controller = new AbortController();
      emailAbortRef.current = controller;
      const reqSeq = ++emailReqSeqRef.current;

      setIsLoadingEmails(true);
      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: "15",
        });
        if (targetStatus !== "all") params.set("status", targetStatus);
        if (targetTemplate !== "all") params.set("template", targetTemplate);
        if (targetQ.trim()) params.set("q", targetQ.trim());

        const res = await fetch(`/api/admin/emails?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok || reqSeq !== emailReqSeqRef.current) return;
        const data = await res.json();
        if (reqSeq !== emailReqSeqRef.current) return;
        setEmailQueue(Array.isArray(data.emails) ? data.emails : []);
        if (data.counts) {
          setEmailCounts(data.counts);
          setSidebarCounts((prev) => ({
            ...prev,
            emails: Number(data.counts.total || 0),
          }));
        }
        if (Array.isArray(data.templates)) {
          setEmailTemplates(data.templates);
        }
        if (data.pagination) {
          setEmailPagination(data.pagination);
        }
        if (typeof data.is_resend_configured === "boolean") {
          setIsResendConfigured(data.is_resend_configured);
        }
        setLoadedModules((prev) =>
          prev.emails ? prev : { ...prev, emails: true },
        );
      } catch (err: any) {
        if (err?.name === "AbortError") return;
      } finally {
        if (reqSeq === emailReqSeqRef.current) {
          setIsLoadingEmails(false);
        }
      }
    },
    [emailPage, emailStatusFilter, emailTemplateFilter, emailSearch],
  );

  const loadOrdersOnly = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/orders?scope=orders", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.orders)) {
        setOrders(data.orders);
        seedKnownOrders(data.orders);
      }
      if (typeof data.counts?.emails === "number") {
        setSidebarCounts((prev) => ({ ...prev, emails: data.counts.emails }));
      }
    } catch {
      // ignore
    }
  }, [seedKnownOrders]);

  const loadUsersModule = useCallback(async (force = false) => {
    if (!force && loadedModules.users) return;
    setLoadingModule("users");
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const nextUsers = Array.isArray(data.users) ? data.users : [];
      setUsers(nextUsers);
      setSidebarCounts((prev) => ({ ...prev, users: nextUsers.length }));
      setLoadedModules((prev) => ({ ...prev, users: true }));
    } catch {
      // ignore
    } finally {
      setLoadingModule((prev) => (prev === "users" ? null : prev));
    }
  }, [loadedModules.users]);

  const loadProductsModule = useCallback(async (force = false) => {
    if (!force && loadedModules.products) return;
    setLoadingModule("products");
    try {
      const [res, catRes] = await Promise.all([
        fetch("/api/admin/orders?scope=products", { cache: "no-store" }),
        fetch("/api/admin/portrait-categories", { cache: "no-store" }),
      ]);
      if (catRes.ok) {
        const catData = await catRes.json();
        if (Array.isArray(catData.categories)) {
          setPortraitCategories(catData.categories);
        }
      }
      if (!res.ok) return;
      const data = await res.json();
      const nextProducts = Array.isArray(data.products) ? data.products : [];
      setProducts(nextProducts);
      setLoadedModules((prev) => ({ ...prev, products: true }));
    } catch {
      // ignore
    } finally {
      setLoadingModule((prev) => (prev === "products" ? null : prev));
    }
  }, [loadedModules.products]);

  const loadSubscribersModule = useCallback(async (force = false) => {
    if (!force && loadedModules.subscribers) return;
    setLoadingModule("subscribers");
    try {
      const res = await fetch("/api/admin/orders?scope=subscribers", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      const nextSubs = Array.isArray(data.subscribers) ? data.subscribers : [];
      setSubscribers(nextSubs);
      setSidebarCounts((prev) => ({ ...prev, subscribers: nextSubs.length }));
      setLoadedModules((prev) => ({ ...prev, subscribers: true }));
    } catch {
      // ignore
    } finally {
      setLoadingModule((prev) => (prev === "subscribers" ? null : prev));
    }
  }, [loadedModules.subscribers]);

  const loadAdminData = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/admin/orders?scope=bootstrap", {
        cache: "no-store",
      });
      if (res.status === 401) {
        window.location.replace("/auth/login?callbackUrl=/dashboard");
        return;
      }
      if (res.status === 403 || !res.ok) {
        window.location.replace("/orders");
        return;
      }
      const data = await res.json();
      if (!data?.currentUser || !isAdminRole(data.currentUser.role)) {
        window.location.replace("/orders");
        return;
      }
      setCurrentUser(data.currentUser);
      setCachedSessionUser(data.currentUser);
      const initialOrders = data.orders || [];
      setOrders(initialOrders);
      seedKnownOrders(initialOrders);
      setIsResendConfigured(Boolean(data.is_resend_configured));
      setSettings(data.settings || null);
      if (data.counts) {
        setSidebarCounts((prev) => ({ ...prev, ...data.counts }));
      }
      if (data.settings?.ADMIN_NOTIFICATION_EMAILS?.emails) {
        setAdminEmailsInput(
          data.settings.ADMIN_NOTIFICATION_EMAILS.emails.join(", "),
        );
      }
      if (data.settings?.ADMIN_NOTIFICATION_EMAILS?.supplier_email) {
        setSupplierEmailInput(
          data.settings.ADMIN_NOTIFICATION_EMAILS.supplier_email,
        );
      }
    } catch {
      window.location.replace("/orders");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRetryPendingEmails = async (emailId?: string) => {
    if (emailId) {
      setRetryingEmailId(emailId);
    } else {
      setIsRetryingEmails(true);
    }
    try {
      const res = await fetch("/api/admin/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          "error",
          data.error || "Error al procesar la cola de correos.",
        );
        return;
      }
      if (data.result?.is_configured === false) {
        showToast(
          "error",
          "RESEND_API_KEY no configurada. Agrega tu clave en el archivo .env o en Vercel.",
        );
      } else if (data.result?.sent > 0) {
        showToast(
          "success",
          `Se enviaron ${data.result.sent} correos correctamente.`,
        );
        void loadEmailsPage();
      } else if (data.result?.errors?.length > 0) {
        showToast("error", data.result.errors[0]);
        void loadEmailsPage();
      } else {
        showToast("success", "No hay correos pendientes con intentos restantes.");
      }
    } catch (e: any) {
      showToast("error", e?.message || "Error al reintentar correos.");
    } finally {
      setIsRetryingEmails(false);
      setRetryingEmailId(null);
    }
  };

  const loadCoupons = useCallback(async (force = false) => {
    if (!force && loadedModules.coupons) return;
    setLoadingModule("coupons");
    try {
      const res = await fetch("/api/admin/coupons", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.coupons)) {
          setCoupons(data.coupons);
          setSidebarCounts((prev) => ({
            ...prev,
            coupons: data.coupons.filter((c: DiscountCoupon) => c.isActive).length,
          }));
        }
        setLoadedModules((prev) => ({ ...prev, coupons: true }));
      }
    } catch {
      // ignore
    } finally {
      setLoadingModule((prev) => (prev === "coupons" ? null : prev));
    }
  }, [loadedModules.coupons]);

  const loadAiHealthSummary = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/ai-health?scope=summary", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setAiHealthData((prev) => ({
          ...(prev || {
            envStatus: { openai: false, gemini: false, fal: false },
            providerStats: {},
          }),
          health: data.health,
          budgetSnapshots: data.budgetSnapshots,
          lowBalanceAlerts: data.lowBalanceAlerts,
        }));
      }
    } catch {}
  }, []);

  const loadAiHealth = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/ai-health?scope=stats", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setAiHealthData((prev) => ({
          ...(prev || {}),
          ...data,
        }));
        setLoadedModules((prev) => ({ ...prev, aiHealthFull: true }));
      }
    } catch {}
  }, []);

  const handleResolveAiAlert = async () => {
    setIsResolvingAiAlert(true);
    try {
      const res = await fetch("/api/admin/ai-health", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resolve_alert" }),
      });
      if (res.ok) {
        showToast("success", "Alerta de créditos IA marcada como resuelta.");
        await loadAiHealthSummary();
      }
    } catch {
      showToast("error", "No se pudo actualizar la alerta.");
    } finally {
      setIsResolvingAiAlert(false);
    }
  };

  useEffect(() => {
    void loadAdminData();
    void loadAiHealthSummary();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Carga perezosa (bajo demanda) al abrir cada módulo por primera vez
  useEffect(() => {
    if (!currentUser) return;
    if (activeTab === "users") {
      void loadUsersModule();
    } else if (
      activeTab === "cuadros" ||
      activeTab === "categories" ||
      activeTab === "collections" ||
      activeTab === "cuadros_duo" ||
      activeTab === "fotolienzo" ||
      activeTab === "retrato_lapiz" ||
      activeTab.startsWith("family:") ||
      activeTab === "settings"
    ) {
      void loadProductsModule();
    } else if (activeTab === "coupons") {
      void loadCoupons();
      void loadProductsModule();
    } else if (activeTab === "subscribers") {
      void loadSubscribersModule();
    } else if (activeTab === "integrations" && !loadedModules.aiHealthFull) {
      void loadAiHealth();
    }
  }, [
    activeTab,
    currentUser,
    loadedModules.aiHealthFull,
    loadUsersModule,
    loadProductsModule,
    loadCoupons,
    loadSubscribersModule,
    loadAiHealth,
  ]);

  // Reset de página en grilla de personajes al cambiar filtros o vista
  useEffect(() => {
    setCharsPage(1);
  }, [
    adminCharCategoryFilter,
    adminCharSubjectFilter,
    adminCharStatusFilter,
    adminCharSearch,
    adminCharViewMode,
  ]);

  // Carga paginada en servidor para Notificaciones (con debounce de búsqueda)
  useEffect(() => {
    if (!currentUser || activeTab !== "emails") return;
    const delay = emailSearch.trim() ? 250 : 0;
    const t = setTimeout(() => {
      void loadEmailsPage();
    }, delay);
    return () => clearTimeout(t);
  }, [
    currentUser,
    activeTab,
    emailPage,
    emailStatusFilter,
    emailTemplateFilter,
    emailSearch,
    loadEmailsPage,
  ]);

  const isSuperAdmin = currentUser?.role === "super_admin";

  // ============================================================================
  // 1. GESTIÓN DE ÓRDENES, PRIORIZACIÓN OPERATIVA Y MODAL DE DETALLE
  // ============================================================================
  type OrderLifecycleAction =
    | "verify_advance_50"
    | "set_step_manufacturing"
    | "set_step_in_transit"
    | "set_step_delivered"
    | "complete_final_50_payment"
    | "cancel_order";

  // Ejecución real (lógica original, sin cambios)
  const executeOrderLifecycleAction = async (
    orderId: string,
    action: OrderLifecycleAction,
  ) => {
    setUpdatingOrderId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (res.ok && data.order) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? data.order : o)),
        );
        showToast("success", "Estado de la orden actualizado correctamente.");
      } else {
        showToast("error", data.error || "No se pudo actualizar la orden.");
      }
    } finally {
      setUpdatingOrderId(null);
    }
  };

  // Wrapper: abre el modal de confirmación y ejecuta solo en onConfirm
  const handleOrderLifecycleAction = async (
    orderId: string,
    action: OrderLifecycleAction,
    e?: React.MouseEvent,
  ) => {
    if (e) e.stopPropagation();

    const orderCode =
      orders.find((o) => o.id === orderId)?.order_code || "esta orden";

    if (action === "verify_advance_50") {
      const targetOrder = orders.find((o) => o.id === orderId);
      const isFullOrder = Number(targetOrder?.remaining_amount || 0) <= 0;
      setConfirmModalData({
        open: true,
        title: "Aprobar Pago",
        description: isFullOrder
          ? `¿Confirmas que el pago del 100% (S/ ${Number(targetOrder?.total_amount || 0).toFixed(2)}) de la orden ${orderCode} fue recibido y deseas aprobarlo?`
          : `¿Confirmas que el adelanto del 50% de la orden ${orderCode} fue recibido y deseas aprobarlo?`,
        variant: "success",
        action: async () => {
          await executeOrderLifecycleAction(orderId, action);
        },
      });
      return;
    }

    if (
      action === "set_step_manufacturing" ||
      action === "set_step_in_transit" ||
      action === "set_step_delivered"
    ) {
      const stepLabel =
        action === "set_step_manufacturing"
          ? "En Fabricación"
          : action === "set_step_in_transit"
            ? "En Camino"
            : "Entregado";
      setConfirmModalData({
        open: true,
        title: "Actualizar Estado de Orden",
        description: `¿Deseas cambiar el estado de la orden ${orderCode} a "${stepLabel}"? El cliente verá el cambio en su seguimiento.`,
        variant: "default",
        action: async () => {
          await executeOrderLifecycleAction(orderId, action);
        },
      });
      return;
    }

    // complete_final_50_payment y cancel_order: comportamiento original (sin modal)
    await executeOrderLifecycleAction(orderId, action);
  };

  // Ordenamiento inteligente: Primero las órdenes pendientes/recientes urgentes, luego por fecha más reciente
  const prioritizedOrders = useMemo(() => {
    return [...orders].sort((a, b) => {
      const priorityDiff =
        getOrderOperationalPriority(a) - getOrderOperationalPriority(b);
      if (priorityDiff !== 0) return priorityDiff;
      return (
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    });
  }, [orders]);

  const matchesOrderProductGroup = useCallback(
    (order: OrderRecord, filter: string): boolean => {
      if (filter === "all") return true;
      const groupKeys = getOrderProductGroupKeys(order);
      return groupKeys.includes(filter);
    },
    [],
  );

  const orderProductFilterOptions = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    counts.set("retratos_artisticos", {
      label: "Retratos Artísticos",
      count: 0,
    });
    counts.set("fotolienzo", { label: "Fotolienzo", count: 0 });

    // Incluir dinámicamente cualquier producto futuro activo distinto a wall_art_canvas
    for (const prod of products) {
      if (isWallArtCanvasProduct(prod)) continue;
      const key = String(prod.product_type || prod.category || prod.slug)
        .trim()
        .toLowerCase()
        .replace(/-/g, "_");
      if (key && !counts.has(key)) {
        counts.set(key, {
          label: prod.title || getOrderProductGroupLabel(key),
          count: 0,
        });
      }
    }

    for (const order of orders) {
      const groupKeys = getOrderProductGroupKeys(order);
      for (const gk of groupKeys) {
        const existing = counts.get(gk);
        if (existing) {
          existing.count += 1;
        } else {
          counts.set(gk, {
            label: getOrderProductGroupLabel(gk),
            count: 1,
          });
        }
      }
    }

    return [
      { id: "all", label: "Todos los productos", count: orders.length },
      ...Array.from(counts.entries()).map(([id, info]) => ({
        id,
        label: info.label,
        count: info.count,
      })),
    ];
  }, [orders, products]);

  const scopedStatusCounts = useMemo(() => {
    const scoped =
      orderProductTypeFilter === "all"
        ? orders
        : orders.filter((o) =>
            matchesOrderProductGroup(o, orderProductTypeFilter),
          );
    const scopedMetrics = computeOrderDashboardMetrics(scoped);
    return {
      all: scopedMetrics.all,
      pending: scopedMetrics.pending,
      manufacturing: scopedMetrics.manufacturing,
      in_transit: scopedMetrics.in_transit,
      delivered: scopedMetrics.delivered,
      cancelled: scopedMetrics.cancelled,
    };
  }, [orders, orderProductTypeFilter, matchesOrderProductGroup]);

  const filteredOrders = useMemo(() => {
    return prioritizedOrders.filter((order) => {
      if (!matchesOrderProductGroup(order, orderProductTypeFilter)) {
        return false;
      }

      if (!matchesOrderStatusFilter(order, orderStatusFilter)) {
        return false;
      }

      const q = orderSearch.trim().toLowerCase();
      if (!q) return true;

      const item = order.packages?.[0]?.items?.[0];
      const productLabel = getOrderProductMeta(getOrderProductType(order)).label;

      return (
        order.tracking_id.toLowerCase().includes(q) ||
        order.order_code.toLowerCase().includes(q) ||
        (order.shipping?.name || "").toLowerCase().includes(q) ||
        (order.shipping?.email || "").toLowerCase().includes(q) ||
        (order.shipping?.phone || "").toLowerCase().includes(q) ||
        (order.shipping?.district || "").toLowerCase().includes(q) ||
        (item?.customizations?.theme_name || "").toLowerCase().includes(q) ||
        productLabel.toLowerCase().includes(q)
      );
    });
  }, [
    prioritizedOrders,
    orderSearch,
    orderStatusFilter,
    orderProductTypeFilter,
  ]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || null,
    [orders, selectedOrderId],
  );

  // ============================================================================
  // 2. GESTIÓN DE USUARIOS Y JERARQUÍA RBAC
  // ============================================================================
  const handleUpdateUser = async (
    userId: string,
    updates: { role?: UserRole; is_active?: boolean },
  ) => {
    setUpdatingUserId(userId);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, ...updates }),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        setUsers((prev) => prev.map((u) => (u.id === userId ? data.user : u)));
        showToast("success", "Perfil de usuario actualizado.");
      } else {
        showToast("error", data.error || "Error al actualizar el usuario.");
      }
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingUser(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newUserName,
          email: newUserEmail,
          phone: newUserPhone,
          password: newUserPassword,
          role: newUserRole,
        }),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        setUsers((prev) => [data.user, ...prev]);
        setShowCreateUserModal(false);
        setNewUserName("");
        setNewUserEmail("");
        setNewUserPhone("");
        setNewUserPassword("");
        setNewUserRole("user");
        showToast(
          "success",
          `Usuario ${data.user.email} creado con rol ${data.user.role}.`,
        );
      } else {
        showToast("error", data.error || "No se pudo crear el usuario.");
      }
    } finally {
      setIsCreatingUser(false);
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesRole = userRoleFilter === "all" || u.role === userRoleFilter;
      if (!matchesRole) return false;

      const q = userSearch.trim().toLowerCase();
      if (!q) return true;

      return (
        (u.name || "").toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone || "").toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userRoleFilter]);

  // Reset de paginación al cambiar filtros o búsquedas
  useEffect(() => {
    setOrdersPage(1);
  }, [orderSearch, orderStatusFilter, orderProductTypeFilter]);

  useEffect(() => {
    setUsersPage(1);
  }, [userSearch, userRoleFilter]);

  const ordersTotalPages = Math.max(
    1,
    Math.ceil(filteredOrders.length / ORDERS_PAGE_SIZE),
  );
  const paginatedOrders = useMemo(() => {
    const safePage = Math.min(ordersPage, ordersTotalPages);
    const start = (safePage - 1) * ORDERS_PAGE_SIZE;
    return filteredOrders.slice(start, start + ORDERS_PAGE_SIZE);
  }, [filteredOrders, ordersPage, ordersTotalPages]);

  const usersTotalPages = Math.max(
    1,
    Math.ceil(filteredUsers.length / USERS_PAGE_SIZE),
  );
  const paginatedUsers = useMemo(() => {
    const safePage = Math.min(usersPage, usersTotalPages);
    const start = (safePage - 1) * USERS_PAGE_SIZE;
    return filteredUsers.slice(start, start + USERS_PAGE_SIZE);
  }, [filteredUsers, usersPage, usersTotalPages]);

  // ============================================================================
  // 3. CONFIGURACIÓN DINÁMICA DEL SERVICIO "CUADROS PERSONALIZADOS"
  // ============================================================================
  const wallArtProduct = useMemo(() => {
    return (
      products.find(
        (p) =>
          p.slug === "cuadros-personalizados" ||
          p.slug === "personalized-wall-art",
      ) ||
      products.find((p) => p.slug !== "fotolienzo") ||
      products[0] ||
      null
    );
  }, [products]);

  const fotolienzoProduct = useMemo(() => {
    return products.find((p) => p.slug === "fotolienzo") || null;
  }, [products]);

  const pencilProduct = useMemo(() => {
    return (
      products.find(
        (p) =>
          p.slug === "retrato-a-lapiz" || p.product_type === "retrato_lapiz",
      ) || null
    );
  }, [products]);

  const duoProduct = useMemo(() => {
    return (
      products.find(
        (p) => p.slug === "cuadros-duo" || p.product_type === "cuadros_duo",
      ) || null
    );
  }, [products]);

  const extraCatalogFamilies = useMemo<SidebarCatalogFamilyItem[]>(() => {
    if (loadedModules.products) {
      const countsByCategory = new Map<string, number>();
      for (const prod of products) {
        if (isWallArtCanvasProduct(prod)) continue;
        const cat = String(prod.category || "accessories")
          .trim()
          .toLowerCase();
        countsByCategory.set(cat, (countsByCategory.get(cat) || 0) + 1);
      }
      return Array.from(countsByCategory.entries()).map(([category, count]) => {
        const meta = getProductFamilyMeta(category);
        return {
          category,
          label: meta.label,
          shortLabel: meta.shortLabel,
          count,
        };
      });
    }
    return (sidebarCounts.extraFamilies || []).map(({ category, count }) => {
      const meta = getProductFamilyMeta(category);
      return {
        category,
        label: meta.label,
        shortLabel: meta.shortLabel,
        count,
      };
    });
  }, [loadedModules.products, products, sidebarCounts.extraFamilies]);

  const activeTabMeta = useMemo(() => getAdminTabMeta(activeTab), [activeTab]);

  const isFotolienzoTab = activeTab === "fotolienzo";
  const activeCatalogProduct = isFotolienzoTab
    ? fotolienzoProduct
    : wallArtProduct;

  const isDuoCatalogCharacter = useCallback(
    (char: Pick<FamousCharacter, "id" | "subjectMode">): boolean =>
      char.subjectMode === "duo_pets" || isDuoCharacterId(char.id),
    [],
  );

  const cuadrosBadgeCount = useMemo(() => {
    const seen = new Set<string>();
    for (const c of wallArtProduct?.customization_config?.characters || []) {
      if (c.id) seen.add(c.id);
    }
    for (const c of duoProduct?.customization_config?.characters || []) {
      if (c.id) seen.add(c.id);
    }
    return seen.size;
  }, [wallArtProduct, duoProduct]);

  const duoBadgeCount =
    (duoProduct?.customization_config?.characters?.length || 0) +
    (duoProduct?.customization_config?.frames?.length || 0);

  const fotolienzoBadgeCount =
    (fotolienzoProduct?.customization_config?.sizes?.length || 0) +
    (fotolienzoProduct?.customization_config?.frames?.length || 0);

  const pencilBadgeCount =
    (pencilProduct?.customization_config?.sizes?.length || 0) +
    (pencilProduct?.customization_config?.frames?.length || 0);

  const wallArtConfig: ProductCustomizationConfig = useMemo(() => {
    const raw = activeCatalogProduct?.customization_config;
    if (!raw) {
      return {
        characters: [],
        sizes: [],
        frames: [],
        finishes: [],
        pricingDiscount: null,
      };
    }

    // En Retratos Artísticos unificamos todos los diseños IA (Universal + 1 Mascota + Dúo/Varias + Dueño/Pareja + Fine Art)
    const seenCharIds = new Set<string>();
    const rawMergedChars = isFotolienzoTab
      ? []
      : [
          ...(wallArtProduct?.customization_config?.characters || []),
          ...(duoProduct?.customization_config?.characters || []),
        ];
    const uniqueChars = rawMergedChars
      .filter((c) => {
        if (!c.id || seenCharIds.has(c.id)) return false;
        seenCharIds.add(c.id);
        return true;
      })
      .sort(
        (a, b) =>
          (a.catalogPosition ?? 9999) - (b.catalogPosition ?? 9999),
      );

    const seenFrameIds = new Set<string>();
    const uniqueFrames = (raw.frames || []).filter((f) => {
      if (!f.id || seenFrameIds.has(f.id)) return false;
      seenFrameIds.add(f.id);
      return true;
    });

    const seenSizeIds = new Set<string>();
    const uniqueSizes = (raw.sizes || []).filter((s) => {
      if (!s.id || seenSizeIds.has(s.id)) return false;
      seenSizeIds.add(s.id);
      return true;
    });

    return {
      characters: uniqueChars,
      categories: isFotolienzoTab
        ? []
        : resolveCatalogCategories(raw.categories, uniqueChars),
      sizes: uniqueSizes,
      frames: uniqueFrames,
      finishes: raw.finishes || [],
      pricingDiscount: raw.pricingDiscount || null,
    };
  }, [activeCatalogProduct, isFotolienzoTab, wallArtProduct, duoProduct]);

  const dynamicCategories = useMemo(
    () =>
      resolveCatalogCategories(
        wallArtConfig.categories,
        wallArtConfig.characters,
      ),
    [wallArtConfig.categories, wallArtConfig.characters],
  );

  const persistWallArtConfig = async (
    nextConfig: ProductCustomizationConfig,
    successMessage: string,
    targetProductOverride?: ProductRecord | null,
  ): Promise<boolean> => {
    const targetProduct = targetProductOverride || activeCatalogProduct;
    if (!targetProduct) return false;
    setIsSavingCuadros(true);
    try {
      const targetIsFotolienzo =
        targetProduct.slug === "fotolienzo" ||
        targetProduct.product_type === "fotolienzo";
      const targetIsDuo =
        targetProduct.slug === "cuadros-duo" ||
        targetProduct.product_type === "cuadros_duo";

      const payloadConfig: ProductCustomizationConfig = targetIsFotolienzo
        ? { ...nextConfig, characters: [] }
        : Array.isArray(nextConfig.characters)
          ? {
              ...nextConfig,
              characters: nextConfig.characters.filter((c) =>
                targetIsDuo
                  ? isDuoCatalogCharacter(c)
                  : !isDuoCatalogCharacter(c),
              ),
            }
          : nextConfig;

      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: targetProduct.id,
          productUpdate: {
            customization_config: payloadConfig,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.product) {
        if (Array.isArray(data.products) && data.products.length > 0) {
          setProducts(data.products);
        } else {
          setProducts((prev) =>
            prev.map((p) =>
              p.id === targetProduct.id || p.slug === data.product.slug
                ? data.product
                : p,
            ),
          );
        }
        if (successMessage) {
          showToast("success", successMessage);
        }
        return true;
      } else {
        showToast(
          "error",
          data.error ||
            `No se pudo guardar la configuración de ${targetIsFotolienzo ? "Fotolienzo" : "Retratos Artísticos"}.`,
        );
        return false;
      }
    } catch {
      showToast(
        "error",
        "Error de red al guardar la configuración del catálogo.",
      );
      return false;
    } finally {
      setIsSavingCuadros(false);
    }
  };

  const handleImageFileToDataUrl = (
    file: File,
    onLoaded: (dataUrl: string) => void,
  ) => {
    if (!file.type.startsWith("image/")) {
      showToast("error", "Selecciona una imagen válida (JPG, PNG o WEBP).");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxDim = 900;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          onLoaded(canvas.toDataURL("image/jpeg", 0.85));
        }
      };
      img.src = ev.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // --- Análisis Multimodal IA para Autocompletar Personaje (Costo $0) ---
  const handleAnalyzeCharacterImage = async (
    dataUrl: string,
    fileName?: string,
  ) => {
    if (!dataUrl) return;
    setIsAnalyzingCharacter(true);
    setAnalysisSuccessMsg(null);
    setAnalysisErrorMsg(null);

    try {
      const res = await fetch("/api/admin/analyze-character", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: dataUrl,
          fileName: fileName || "personaje.jpg",
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "No se pudo analizar la imagen.");
      }

      const { data, source } = json;
      setCharForm((prev) => {
        const currentVariants = parseCharacterVariantUrls(
          prev.lifestylePreviewUrl,
          prev.variantPreviewUrls,
        );
        const guaranteedVariants = ensureAtLeastOneVariant(
          currentVariants,
          dataUrl,
        );
        return {
          ...prev,
          name: data.name || prev.name,
          characterTitle: data.characterTitle || prev.characterTitle,
          category: inferCharacterCategory({
            category: data.category,
            name: data.name || prev.name,
            universe: data.universe || prev.universe,
          }),
          universe: data.universe || prev.universe,
          description: data.description || prev.description,
          prompt: data.prompt || prev.prompt,
          negativePrompt: data.negativePrompt || prev.negativePrompt,
          subjectMode: data.subjectMode || prev.subjectMode,
          artMode: data.artMode || prev.artMode,
          audienceTags: data.audienceTags || prev.audienceTags,
          supportsDedication:
            typeof data.supportsDedication === "boolean"
              ? data.supportsDedication
              : prev.supportsDedication,
          supportsPetName:
            typeof data.supportsPetName === "boolean"
              ? data.supportsPetName
              : prev.supportsPetName,
          priceTier: data.priceTier || prev.priceTier,
          styleBlueprint: data.styleBlueprint || prev.styleBlueprint,
          slotLabels: data.slotLabels || prev.slotLabels,
          characterImageUrl: dataUrl,
          fusionSampleUrl:
            !prev.fusionSampleUrl ||
            prev.fusionSampleUrl === "/samples/cat-suit.jpg"
              ? dataUrl
              : prev.fusionSampleUrl,
          lifestylePreviewUrl: guaranteedVariants[0] || "",
          variantPreviewUrls: guaranteedVariants,
        };
      });

      setAnalysisSuccessMsg(
        source === "gemini-flash-free" || source === "openai-mini-vision"
          ? "¡Vestuario analizado con IA de Visión! Campos autocompletados con precisión. Puedes editarlos libremente."
          : "¡Campos autocompletados con IA local! Puedes editarlos libremente.",
      );
    } catch (err: any) {
      console.error("Error analyzing character image:", err);
      setAnalysisErrorMsg(
        err?.message ||
          "No se pudo autocompletar con IA automáticamente. Puedes completar los campos manualmente.",
      );
    } finally {
      setIsAnalyzingCharacter(false);
    }
  };

  // --- CRUD Personajes / Escenas IA ---
  const applyUploadedReferenceImage = (dataUrl: string) => {
    setCharForm((prev) => {
      const prevVariants = parseCharacterVariantUrls(
        prev.lifestylePreviewUrl,
        prev.variantPreviewUrls,
      );
      const nextVariants = ensureAtLeastOneVariant(
        syncDefaultCharacterImageIntoVariants(
          prevVariants,
          dataUrl,
          prev.characterImageUrl,
        ),
        dataUrl,
      );
      return {
        ...prev,
        characterImageUrl: dataUrl,
        fusionSampleUrl: dataUrl,
        lifestylePreviewUrl: nextVariants[0] || "",
        variantPreviewUrls: nextVariants,
      };
    });
  };

  const openCreateCharacterModal = () => {
    const adaptiveOpt = getSubjectModeOption("adaptive");
    setEditingCharacterId(null);
    setAnalysisSuccessMsg(null);
    setAnalysisErrorMsg(null);
    setShowAdvancedSample(false);
    setDraggedVariantIdx(null);
    setDragOverVariantIdx(null);
    setVariantCropSession(null);
    setCharForm({
      id: `char-${Date.now().toString().slice(-5)}`,
      name: "",
      characterTitle: "",
      category: dynamicCategories[0] || "Personajes",
      universe: "Colección Apolena",
      description: "",
      accentColor: "bg-terracotta-500",
      tagColor: "bg-white/90 text-stone-800 border-stone-200/80",
      maskUrl: "/masks/default-mask.png",
      characterImageUrl: "",
      fusionSampleUrl: "",
      lifestylePreviewUrl: "",
      variantPreviewUrls: [],
      prompt: "",
      negativePrompt:
        "cartoon, illustration, low quality, blurry, deformed eyes, extra limbs",
      subjectMode: "adaptive",
      artMode: "scene_fusion",
      audienceTags: [...adaptiveOpt.defaultAudienceTags],
      priceTier: adaptiveOpt.defaultPriceTier,
      supportsPetName: true,
      supportsDedication: false,
      isAvailable: true,
    });
    setShowCharacterModal(true);
  };

  const openEditCharacterModal = (char: FamousCharacter) => {
    setEditingCharacterId(char.id);
    setAnalysisSuccessMsg(null);
    setAnalysisErrorMsg(null);
    setShowAdvancedSample(false);
    setDraggedVariantIdx(null);
    setDragOverVariantIdx(null);
    setVariantCropSession(null);
    const parsedVariants = parseCharacterVariantUrls(
      char.lifestylePreviewUrl,
      char.variantPreviewUrls,
    );
    const existingVariants =
      parsedVariants.length === 0 && char.characterImageUrl
        ? [char.characterImageUrl]
        : parsedVariants;
    setCharForm({
      ...char,
      lifestylePreviewUrl: existingVariants[0] || "",
      variantPreviewUrls: existingVariants,
      isAvailable: char.isAvailable !== false,
    });
    setShowCharacterModal(true);
  };

  useEffect(() => {
    if (!previewCharacterImage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPreviewCharacterImage(null);
        return;
      }
      const gallery = previewCharacterImage.gallery;
      if (!gallery || gallery.length <= 1) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setPreviewCharacterImage((prev) => {
          if (!prev?.gallery || prev.gallery.length <= 1) return prev;
          const nextIdx =
            ((prev.activeIndex ?? 0) - 1 + prev.gallery.length) %
            prev.gallery.length;
          return {
            ...prev,
            activeIndex: nextIdx,
            url: prev.gallery[nextIdx].url,
          };
        });
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setPreviewCharacterImage((prev) => {
          if (!prev?.gallery || prev.gallery.length <= 1) return prev;
          const nextIdx = ((prev.activeIndex ?? 0) + 1) % prev.gallery.length;
          return {
            ...prev,
            activeIndex: nextIdx,
            url: prev.gallery[nextIdx].url,
          };
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewCharacterImage]);

  const handleSaveCharacterForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!charForm.characterImageUrl) {
      showToast(
        "error",
        "Por favor, sube o selecciona una imagen para el personaje.",
      );
      return;
    }

    if (!charForm.name.trim()) {
      showToast("error", "Ingresa el nombre del personaje o escena.");
      return;
    }

    const cleanVariantUrls = parseCharacterVariantUrls(
      charForm.lifestylePreviewUrl,
      charForm.variantPreviewUrls,
    ).slice(0, MAX_CHARACTER_VARIANTS);

    if (cleanVariantUrls.length === 0) {
      showToast(
        "error",
        "Debe haber al menos 1 imagen en Variantes para mostrar este estilo en la tienda.",
      );
      return;
    }

    const currentChars = wallArtConfig.characters || [];

    const baseSlug =
      charForm.name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || `char-${Date.now().toString().slice(-4)}`;

    let cleanId = editingCharacterId;
    if (!cleanId) {
      const wantsDuoSlug = charForm.subjectMode === "duo_pets";
      const normalizedBase =
        wantsDuoSlug && !baseSlug.startsWith("duo-")
          ? `duo-${baseSlug}`
          : baseSlug;
      let candidateId = normalizedBase;
      let counter = 1;
      while (currentChars.some((c) => c.id === candidateId)) {
        candidateId = `${normalizedBase}-${counter++}`;
      }
      cleanId = candidateId;
    }

    const existingEditingChar = editingCharacterId
      ? currentChars.find((c) => c.id === editingCharacterId)
      : undefined;

    const resolvedMeta = resolveTemplateMeta({
      ...charForm,
      id: cleanId,
    });

    const characterRecord: FamousCharacter = {
      ...charForm,
      ...resolvedMeta,
      id: cleanId,
      petSlots:
        resolvedMeta.subjectMode === "duo_pets" ||
        resolvedMeta.subjectMode === "owner_pet" ||
        resolvedMeta.subjectMode === "couple_pet"
          ? 2
          : 1,
      slotLabels:
        charForm.slotLabels ||
        existingEditingChar?.slotLabels ||
        resolvedMeta.slotLabels,
      characterTitle:
        charForm.characterTitle || charForm.name || "Colección Apolena",
      universe: charForm.universe || "Colección Apolena",
      fusionSampleUrl: charForm.fusionSampleUrl || charForm.characterImageUrl,
      lifestylePreviewUrl: cleanVariantUrls[0] || "",
      variantPreviewUrls: cleanVariantUrls,
      maskUrl: charForm.maskUrl || "/masks/default-mask.png",
      tagColor:
        charForm.tagColor || "bg-white/90 text-stone-800 border-stone-200/80",
      accentColor: charForm.accentColor || "bg-terracotta-500",
      negativePrompt:
        charForm.negativePrompt ||
        "cartoon, illustration, low quality, blurry, deformed eyes",
      isAvailable: charForm.isAvailable !== false,
      status: charForm.isAvailable === false ? "draft" : "published",
    };

    setIsSavingCuadros(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterUpsert: {
            character: characterRecord,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.character) {
        const savedChar: FamousCharacter = data.character;
        if (Array.isArray(data.products) && data.products.length > 0) {
          setProducts(data.products);
        } else {
          const targetId = isDuoCatalogCharacter(savedChar)
            ? duoProduct?.id || wallArtProduct?.id
            : wallArtProduct?.id;
          setProducts((prev) =>
            prev.map((p) => {
              if (p.id !== targetId) return p;
              const prevChars = p.customization_config?.characters || [];
              const nextChars = editingCharacterId
                ? prevChars.map((c) =>
                    c.id === editingCharacterId ? savedChar : c,
                  )
                : [savedChar, ...prevChars.filter((c) => c.id !== savedChar.id)];
              return {
                ...p,
                customization_config: {
                  ...p.customization_config,
                  characters: nextChars,
                },
              };
            }),
          );
        }
        showToast(
          "success",
          editingCharacterId
            ? `Diseño "${savedChar.name}" actualizado.`
            : `Diseño "${savedChar.name}" agregado al catálogo.`,
        );
        setShowCharacterModal(false);
      } else {
        showToast(
          "error",
          data.error || "No se pudo guardar el diseño.",
        );
      }
    } catch {
      showToast("error", "Error de conexión al guardar el diseño.");
    } finally {
      setIsSavingCuadros(false);
    }
  };

  const [draggedCharId, setDraggedCharId] = useState<string | null>(null);
  const [dragOverCharId, setDragOverCharId] = useState<string | null>(null);
  const [isReorderingChars, setIsReorderingChars] = useState(false);
  const [pinnedCharIds, setPinnedCharIds] = useState<string[]>([]);
  const reorderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reorderRevisionRef = useRef(0);
  const { getCounts: getCharEngagementCounts } = useCharacterEngagement();

  useEffect(() => {
    if (activeTab !== "cuadros") return;
    fetch("/api/admin/characters/reorder", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data?.pinnedIds)) {
          setPinnedCharIds(data.pinnedIds);
        }
      })
      .catch(() => {});
  }, [activeTab]);

  const applyServerOrderedIds = (orderedIds: string[]) => {
    if (orderedIds.length === 0) return;
    const rankMap = new Map(orderedIds.map((id, idx) => [id, idx]));
    setProducts((prev) =>
      prev.map((p) => {
        const isWallArtBucket =
          (wallArtProduct &&
            (p.id === wallArtProduct.id || p.slug === wallArtProduct.slug)) ||
          (duoProduct &&
            (p.id === duoProduct.id || p.slug === duoProduct.slug));
        if (!isWallArtBucket) {
          return p;
        }
        const chars = p.customization_config?.characters || [];
        const sorted = [...chars]
          .map((c) => ({
            ...c,
            catalogPosition: rankMap.has(c.id)
              ? (rankMap.get(c.id) as number)
              : 9999,
          }))
          .sort(
            (a, b) =>
              (a.catalogPosition ?? 9999) - (b.catalogPosition ?? 9999),
          );
        return {
          ...p,
          customization_config: {
            ...p.customization_config,
            characters: sorted,
          },
        };
      }),
    );
  };

  const flushCharacterReorder = async (
    orderedIds: string[],
    nextPinnedIds: string[],
    revision: number,
    customSuccessMsg?: string,
  ) => {
    setIsReorderingChars(true);
    try {
      const res = await fetch("/api/admin/characters/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds, pinnedIds: nextPinnedIds }),
      });
      const data = await res.json();
      if (revision !== reorderRevisionRef.current) return;
      if (res.ok && data.success) {
        if (Array.isArray(data.pinnedIds)) {
          setPinnedCharIds(data.pinnedIds);
        }
        if (Array.isArray(data.orderedIds)) {
          applyServerOrderedIds(data.orderedIds);
        }
        showToast(
          "success",
          customSuccessMsg || "Orden prioritario de personajes guardado.",
        );
      } else {
        showToast(
          "error",
          data.error || "No se pudo guardar el orden de los personajes.",
        );
      }
    } catch {
      if (revision === reorderRevisionRef.current) {
        showToast(
          "error",
          "Error de red al guardar el orden de los personajes.",
        );
      }
    } finally {
      if (revision === reorderRevisionRef.current) {
        setIsReorderingChars(false);
      }
    }
  };

  const handleUnpinCharacter = (charId: string) => {
    const nextPinned = pinnedCharIds.filter((id) => id !== charId);
    setPinnedCharIds(nextPinned);
    const nextRevision = ++reorderRevisionRef.current;
    const currentIds = (wallArtConfig.characters || []).map((c) => c.id);
    void flushCharacterReorder(
      currentIds,
      nextPinned,
      nextRevision,
      "Diseño liberado al orden automático (Likes y Recientes).",
    );
  };

  const handleResetAutomaticOrder = () => {
    setPinnedCharIds([]);
    const nextRevision = ++reorderRevisionRef.current;
    const currentIds = (wallArtConfig.characters || []).map((c) => c.id);
    void flushCharacterReorder(
      currentIds,
      [],
      nextRevision,
      "Orden restablecido: prioridad por Likes y recién agregados.",
    );
  };

  const handleDropCharacter = (
    targetCharId: string,
    sourceIdOverride?: string | null,
  ) => {
    const sourceCharId = sourceIdOverride || draggedCharId;
    setDraggedCharId(null);
    setDragOverCharId(null);

    if (!sourceCharId || sourceCharId === targetCharId) {
      return;
    }

    const currentChars = [...(wallArtConfig.characters || [])];
    const fromIdx = currentChars.findIndex((c) => c.id === sourceCharId);
    const toIdx = currentChars.findIndex((c) => c.id === targetCharId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) {
      return;
    }

    const [moved] = currentChars.splice(fromIdx, 1);
    currentChars.splice(toIdx, 0, moved);

    const nextOrderedIds = currentChars.map((c) => c.id);

    // 1. Actualización optimista instantánea (0 ms) sobre todo el catálogo unificado
    applyServerOrderedIds(nextOrderedIds);

    // 2. Calcular prefijo con orden manual prioritario (0..toIdx + pines previos existentes)
    //    manteniendo el resto de diseños en orden dinámico por Likes DESC -> Recién agregados DESC
    const existingPinSet = new Set(pinnedCharIds);
    let maxManualIdx = toIdx;
    currentChars.forEach((c, idx) => {
      if (existingPinSet.has(c.id) && idx > maxManualIdx) {
        maxManualIdx = idx;
      }
    });
    const nextPinnedIds = currentChars
      .slice(0, maxManualIdx + 1)
      .map((c) => c.id);
    setPinnedCharIds(nextPinnedIds);

    // 3. Persistencia rápida en transacción única (debounce 250ms para agrupar arrastres consecutivos)
    const nextRevision = ++reorderRevisionRef.current;
    if (reorderTimerRef.current) {
      clearTimeout(reorderTimerRef.current);
    }
    reorderTimerRef.current = setTimeout(() => {
      void flushCharacterReorder(nextOrderedIds, nextPinnedIds, nextRevision);
    }, 250);
  };

  const handleToggleCharacterAvailability = async (charId: string) => {
    const targetChar = (wallArtConfig.characters || []).find(
      (c) => c.id === charId,
    );
    if (!targetChar) return;
    const nextAvailable = targetChar.isAvailable === false;

    setIsSavingCuadros(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterToggle: {
            id: charId,
            isAvailable: nextAvailable,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.character) {
        if (Array.isArray(data.products) && data.products.length > 0) {
          setProducts(data.products);
        }
        showToast(
          "success",
          nextAvailable
            ? `Diseño "${targetChar.name}" visible en la tienda.`
            : `Diseño "${targetChar.name}" ocultado de la tienda.`,
        );
      } else {
        showToast(
          "error",
          data.error || "No se pudo actualizar la visibilidad del diseño.",
        );
      }
    } catch {
      showToast("error", "Error de conexión al actualizar visibilidad.");
    } finally {
      setIsSavingCuadros(false);
    }
  };

  const handleDeleteCharacter = (charId: string, charName: string) => {
    const currentChars = wallArtConfig.characters || [];
    if (currentChars.length <= 1) {
      showToast(
        "error",
        "El estudio debe conservar al menos 1 diseño activo.",
      );
      return;
    }

    // Abre el modal para pedir confirmación
    setConfirmModalData({
      open: true,
      title: "Eliminar Diseño",
      description: `¿Estás seguro de que deseas eliminar el diseño "${charName}" del catálogo? Esta acción no se puede deshacer.`,
      variant: "destructive",
      action: async () => {
        setIsSavingCuadros(true);
        try {
          const res = await fetch("/api/admin/settings", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              characterDelete: {
                id: charId,
              },
            }),
          });
          const data = await res.json();
          if (res.ok && data.deleted) {
            if (Array.isArray(data.products) && data.products.length > 0) {
              setProducts(data.products);
            }
            setPinnedCharIds((prev) => prev.filter((id) => id !== charId));
            showToast("success", `Diseño "${charName}" eliminado del catálogo.`);
          } else {
            showToast(
              "error",
              data.error || "No se pudo eliminar el diseño.",
            );
          }
        } catch {
          showToast("error", "Error de conexión al eliminar el diseño.");
        } finally {
          setIsSavingCuadros(false);
        }
      },
    });
  };
  // --- CRUD Marcos de Cuadros ---
  const getNormalizedFrameImages = (frame: FrameOption): string[] => {
    if (Array.isArray(frame.images) && frame.images.length > 0) {
      return frame.images.filter((url): url is string => Boolean(url?.trim()));
    }
    if (frame.imageUrl?.trim()) {
      return [frame.imageUrl.trim()];
    }
    return [];
  };

  const openCreateFrameModal = () => {
    setEditingFrameId(null);
    setFrameForm({
      id: `frame-${Date.now().toString().slice(-5)}`,
      name: "",
      description: "",
      priceModifierPen: 45,
      colorHex: "#5C3A21",
      imageUrl: null,
      images: [],
      isAvailable: true,
    });
    setShowFrameModal(true);
  };

  const openEditFrameModal = (frame: FrameOption) => {
    const imgs = getNormalizedFrameImages(frame);
    setEditingFrameId(frame.id);
    setFrameForm({
      ...frame,
      imageUrl: imgs[0] || null,
      images: imgs,
      isAvailable: frame.isAvailable !== false,
    });
    setShowFrameModal(true);
  };

  const handleAddFrameModalImages = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      handleImageFileToDataUrl(file, (dataUrl) => {
        setFrameForm((prev) => {
          const currentImgs = getNormalizedFrameImages(prev);
          const nextImgs = [...currentImgs, dataUrl];
          return {
            ...prev,
            images: nextImgs,
            imageUrl: nextImgs[0] || null,
          };
        });
      });
    });
  };

  const handleReplaceFrameModalImage = (index: number, file: File | null) => {
    if (!file) return;
    handleImageFileToDataUrl(file, (dataUrl) => {
      setFrameForm((prev) => {
        const currentImgs = getNormalizedFrameImages(prev);
        const nextImgs = [...currentImgs];
        nextImgs[index] = dataUrl;
        return {
          ...prev,
          images: nextImgs,
          imageUrl: nextImgs[0] || null,
        };
      });
    });
  };

  const handleRemoveFrameModalImage = (index: number) => {
    setFrameForm((prev) => {
      const currentImgs = getNormalizedFrameImages(prev);
      const nextImgs = currentImgs.filter((_, idx) => idx !== index);
      return {
        ...prev,
        images: nextImgs,
        imageUrl: nextImgs[0] || null,
      };
    });
  };

  const handleDirectUploadFrameImages = (
    frame: FrameOption,
    files: FileList | null,
  ) => {
    if (!files || files.length === 0) return;
    const fileArray = Array.from(files);
    const loadedUrls: string[] = [];
    fileArray.forEach((file) => {
      handleImageFileToDataUrl(file, async (dataUrl) => {
        loadedUrls.push(dataUrl);
        if (loadedUrls.length === fileArray.length) {
          const currentImgs = getNormalizedFrameImages(frame);
          const nextImgs = [...currentImgs, ...loadedUrls];
          const nextFrames = (wallArtConfig.frames || []).map((f) =>
            f.id === frame.id
              ? { ...f, images: nextImgs, imageUrl: nextImgs[0] || null }
              : f,
          );
          await persistWallArtConfig(
            {
              ...wallArtConfig,
              frames: nextFrames,
            },
            `Imagen agregada al marco "${frame.name}".`,
          );
        }
      });
    });
  };

  const handleDirectReplaceFrameImage = (
    frame: FrameOption,
    imgIndex: number,
    file: File | null,
  ) => {
    if (!file) return;
    handleImageFileToDataUrl(file, async (dataUrl) => {
      const currentImgs = getNormalizedFrameImages(frame);
      const nextImgs = [...currentImgs];
      nextImgs[imgIndex] = dataUrl;
      const nextFrames = (wallArtConfig.frames || []).map((f) =>
        f.id === frame.id
          ? { ...f, images: nextImgs, imageUrl: nextImgs[0] || null }
          : f,
      );
      await persistWallArtConfig(
        {
          ...wallArtConfig,
          frames: nextFrames,
        },
        `Imagen del marco "${frame.name}" actualizada.`,
      );
    });
  };

  const handleDirectRemoveFrameImage = async (
    frame: FrameOption,
    imgIndex: number,
  ) => {
    const currentImgs = getNormalizedFrameImages(frame);
    const nextImgs = currentImgs.filter((_, idx) => idx !== imgIndex);
    const nextFrames = (wallArtConfig.frames || []).map((f) =>
      f.id === frame.id
        ? { ...f, images: nextImgs, imageUrl: nextImgs[0] || null }
        : f,
    );
    await persistWallArtConfig(
      {
        ...wallArtConfig,
        frames: nextFrames,
      },
      `Imagen eliminada del marco "${frame.name}".`,
    );
  };

  const handleSaveFrameForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentFrames = wallArtConfig.frames || [];
    const cleanId =
      editingFrameId ||
      `frame-${frameForm.name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")}`;

    const normalizedImgs = getNormalizedFrameImages(frameForm);
    const frameRecord: FrameOption = {
      ...frameForm,
      id: cleanId,
      priceModifierPen: Number(frameForm.priceModifierPen) || 0,
      images: normalizedImgs,
      imageUrl: normalizedImgs[0] || null,
    };

    const nextFrames = editingFrameId
      ? currentFrames.map((f) => (f.id === editingFrameId ? frameRecord : f))
      : [...currentFrames, frameRecord];

    setShowFrameModal(false);
    await persistWallArtConfig(
      {
        ...wallArtConfig,
        frames: nextFrames,
      },
      editingFrameId
        ? `Marco "${frameRecord.name}" actualizado.`
        : `Marco "${frameRecord.name}" agregado a Cuadros Personalizados.`,
    );
  };

  const handleToggleFrameAvailability = async (frameId: string) => {
    const nextFrames = (wallArtConfig.frames || []).map((f) =>
      f.id === frameId ? { ...f, isAvailable: f.isAvailable === false } : f,
    );
    await persistWallArtConfig(
      {
        ...wallArtConfig,
        frames: nextFrames,
      },
      "Disponibilidad del marco actualizada.",
    );
  };

  const handleDeleteFrame = async (frameId: string, frameName: string) => {
    const currentFrames = wallArtConfig.frames || [];
    if (currentFrames.length <= 1) {
      showToast(
        "error",
        "El servicio debe tener al menos 1 opción de marco o bastidor.",
      );
      return;
    }
    const nextFrames = currentFrames.filter((f) => f.id !== frameId);
    await persistWallArtConfig(
      {
        ...wallArtConfig,
        frames: nextFrames,
      },
      `Marco "${frameName}" eliminado.`,
    );
  };

  // --- CRUD Medidas de Cuadros (300 DPI) ---
  const openCreateSizeModal = () => {
    setEditingSizeId(null);
    setSizeForm({
      id: `size-${Date.now().toString().slice(-5)}`,
      tier: "Especial",
      label: "45 × 60 cm",
      cmDimensions: "45 × 60 cm",
      inchDimensions: '18 × 24"',
      dpi: 300,
      baseWidthPx: 5315,
      baseHeightPx: 7087,
      recommendedUse: "Salas principales y dormitorios amplios",
      pricePen: 210,
      compareAtPricePen: 230,
      isAvailable: true,
      sizeDiscount: null,
    });
    setShowSizeModal(true);
  };

  const openEditSizeModal = (preset: PrintPreset) => {
    setEditingSizeId(preset.id);
    setSizeForm({
      ...preset,
      compareAtPricePen: preset.compareAtPricePen,
      isAvailable: preset.isAvailable !== false,
      sizeDiscount: preset.sizeDiscount || null,
    });
    setShowSizeModal(true);
  };

  const handleSaveSizeForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentSizes = wallArtConfig.sizes || [];
    const cleanId =
      editingSizeId ||
      `size-${sizeForm.cmDimensions
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")}`;

    const rawOwnDiscount = sizeForm.sizeDiscount;
    const normalizedOwnDiscount =
      rawOwnDiscount &&
      rawOwnDiscount.enabled &&
      Number.isFinite(Number(rawOwnDiscount.value)) &&
      Number(rawOwnDiscount.value) > 0
        ? {
            enabled: true,
            type:
              rawOwnDiscount.type === "fixed"
                ? ("fixed" as const)
                : ("percentage" as const),
            value:
              rawOwnDiscount.type === "percentage"
                ? Math.min(90, Math.max(1, Number(rawOwnDiscount.value)))
                : Math.max(1, Number(rawOwnDiscount.value)),
            label: rawOwnDiscount.label?.trim().slice(0, 60) || null,
          }
        : null;

    const sizeRecord: PrintPreset = {
      ...sizeForm,
      id: cleanId,
      label: sizeForm.cmDimensions,
      dpi: Number(sizeForm.dpi) || 300,
      baseWidthPx: Number(sizeForm.baseWidthPx) || 3543,
      baseHeightPx: Number(sizeForm.baseHeightPx) || 4724,
      pricePen: Number(sizeForm.pricePen) || 0,
      compareAtPricePen: sizeForm.compareAtPricePen
        ? Number(sizeForm.compareAtPricePen)
        : undefined,
      isAvailable: sizeForm.isAvailable !== false,
      sizeDiscount: normalizedOwnDiscount,
    };

    const nextSizes = editingSizeId
      ? currentSizes.map((s) => (s.id === editingSizeId ? sizeRecord : s))
      : [...currentSizes, sizeRecord];

    setShowSizeModal(false);
    await persistWallArtConfig(
      {
        ...wallArtConfig,
        sizes: nextSizes,
      },
      editingSizeId
        ? `Medida "${sizeRecord.tier} (${sizeRecord.cmDimensions})" actualizada.`
        : `Medida "${sizeRecord.tier} (${sizeRecord.cmDimensions})" agregada.`,
    );
  };

  const handleToggleSizeAvailability = async (sizeId: string) => {
    const nextSizes = (wallArtConfig.sizes || []).map((s) =>
      s.id === sizeId ? { ...s, isAvailable: s.isAvailable === false } : s,
    );
    await persistWallArtConfig(
      {
        ...wallArtConfig,
        sizes: nextSizes,
      },
      "Disponibilidad de la medida actualizada.",
    );
  };

  const handleDeleteSize = async (sizeId: string, sizeLabel: string) => {
    const currentSizes = wallArtConfig.sizes || [];
    if (currentSizes.length <= 1) {
      showToast("error", "El servicio debe tener al menos 1 medida activa.");
      return;
    }
    const nextSizes = currentSizes.filter((s) => s.id !== sizeId);
    await persistWallArtConfig(
      {
        ...wallArtConfig,
        sizes: nextSizes,
      },
      `Medida "${sizeLabel}" eliminada.`,
    );
  };

  // --- Acabados de Lienzo (Full Bleed / Paspartú) ---
  const handleUpdateFinishField = (
    finishId: string,
    updates: Partial<ProductFinishOption>,
  ) => {
    if (!activeCatalogProduct) return;
    const nextFinishes = (wallArtConfig.finishes || []).map((fin) =>
      fin.id === finishId ? { ...fin, ...updates } : fin,
    );
    setProducts((prev) =>
      prev.map((p) =>
        p.id === activeCatalogProduct.id
          ? {
              ...p,
              customization_config: {
                ...wallArtConfig,
                finishes: nextFinishes,
              },
            }
          : p,
      ),
    );
  };

  // ============================================================================
  // 4. CONFIGURACIÓN GLOBAL DE APOLENA (platform_settings)
  // ============================================================================
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const rawEmailTokens = adminEmailsInput
      .split(/[,;\n]+/)
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const invalidEmails = rawEmailTokens.filter((em) => !emailPattern.test(em));
    if (invalidEmails.length > 0) {
      showToast(
        "error",
        `Revisa el formato de los siguientes correos: ${invalidEmails.join(", ")}`,
      );
      return;
    }
    const parsedEmails = Array.from(new Set(rawEmailTokens));
    if (parsedEmails.length === 0) {
      showToast(
        "error",
        "Debes registrar al menos un correo receptor válido para notificaciones.",
      );
      return;
    }
    const cleanSupplierEmail = supplierEmailInput.trim().includes("@")
      ? supplierEmailInput.trim().toLowerCase()
      : "mariano260996@gmail.com";
    const nextSettings = {
      ...settings,
      ADMIN_NOTIFICATION_EMAILS: {
        ...settings.ADMIN_NOTIFICATION_EMAILS,
        emails: parsedEmails,
        supplier_email: cleanSupplierEmail,
      },
    };
    setSettings(nextSettings);
    setAdminEmailsInput(nextSettings.ADMIN_NOTIFICATION_EMAILS.emails.join(", "));
    setSupplierEmailInput(cleanSupplierEmail);
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: nextSettings }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast(
        "success",
        "Configuración global de Apolena guardada en platform_settings.",
      );
    } else {
      showToast(
        "error",
        data.error || "No tienes permisos para editar la configuración global.",
      );
    }
  };

  const handleConfirmDeleteOrder = async () => {
    if (!deletingOrder) return;
    setIsDeletingOrder(true);
    try {
      const res = await fetch(
        `/api/admin/orders/${encodeURIComponent(deletingOrder.id)}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) {
        showToast("error", data.error || "No se pudo eliminar la orden.");
        return;
      }
      const deletedId = deletingOrder.id;
      const deletedCode = deletingOrder.order_code;
      const deletedTracking = deletingOrder.tracking_id;
      setOrders((prev) => prev.filter((o) => o.id !== deletedId));
      setEmailQueue((prev) =>
        prev.filter(
          (e) =>
            !e.subject.includes(deletedCode) &&
            !e.subject.includes(deletedTracking),
        ),
      );
      if (selectedOrderId === deletedId) {
        setSelectedOrderId(null);
      }
      setDeletingOrder(null);
      showToast(
        "success",
        `Orden ${deletedCode} y todo su contenido relacionado fueron eliminados.`,
      );
    } catch {
      showToast("error", "Error de conexión al eliminar la orden.");
    } finally {
      setIsDeletingOrder(false);
    }
  };

  // KPI Counters (excluyen órdenes canceladas/reembolsadas de pendientes y volumen de ventas)
  const orderMetrics = computeOrderDashboardMetrics(orders);
  const totalPending = orderMetrics.pending;
  const totalManufacturing = orderMetrics.manufacturing;
  const totalInTransit = orderMetrics.in_transit;
  const totalDelivered = orderMetrics.delivered;
  const totalCancelled = orderMetrics.cancelled;
  const totalActivePending = orderMetrics.activePending;
  const totalUnverifiedAdvance = orderMetrics.unverifiedAdvance;
  const totalRevenuePen = orderMetrics.totalRevenuePen;

  // Guardia estricta en cliente: Jamás renderizar el Dashboard Administrativo si no es admin o super_admin verificado
  if (isLoading || !currentUser || !isAdminRole(currentUser.role)) {
    return (
      <div className="min-h-screen flex flex-col bg-cream-50 text-stone-900">
        <Header />
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="bg-white border border-cream-200 rounded-3xl p-10 text-center space-y-3 shadow-soft max-w-sm w-full">
            <Loader2 className="w-6 h-6 animate-spin text-terracotta-500 mx-auto" />
            <p className="text-xs font-medium text-stone-500">
              Verificando permisos de acceso...
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-cream-50 text-stone-900">
      <Header />

      {/* ================================================================= */}
      {/* SHELL FULL-WIDTH CON SIDEBAR LATERAL COLAPSABLE                   */}
      {/* ================================================================= */}
      <div className="flex-1 flex flex-col lg:flex-row w-full min-h-[calc(100vh-74px)]">
        <AdminDashboardSidebar
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            if (tab === "fotolienzo" || tab === "retrato_lapiz") {
              setCuadrosSection((prev) =>
                prev === "characters" || prev === "categories" ? "sizes" : prev,
              );
            }
          }}
          badges={{
            orders: orders.length,
            pendingOrders: totalPending,
            abandonedCarts: abandonedCartsCount,
            cuadros: loadedModules.products
              ? cuadrosBadgeCount
              : sidebarCounts.cuadros,
            cuadrosDuo: loadedModules.products ? duoBadgeCount : 0,
            fotolienzo: loadedModules.products
              ? fotolienzoBadgeCount
              : sidebarCounts.fotolienzo,
            retratoLapiz: loadedModules.products ? pencilBadgeCount : 0,
            users: loadedModules.users ? users.length : sidebarCounts.users,
            activeCoupons: loadedModules.coupons
              ? coupons.filter((c) => c.isActive).length
              : sidebarCounts.coupons,
            subscribers: loadedModules.subscribers
              ? subscribers.length
              : sidebarCounts.subscribers,
            emails: loadedModules.emails
              ? emailCounts.total
              : sidebarCounts.emails,
          }}
          extraCatalogFamilies={extraCatalogFamilies}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          onOpenMobile={() => setMobileSidebarOpen(true)}
          isSuperAdmin={isSuperAdmin}
          userEmail={currentUser.email}
        />

        <main className="flex-1 min-w-0 w-full px-4 sm:px-6 lg:px-8 xl:px-10 py-6 sm:py-7 space-y-6">
          {/* Global Toast Feedback */}
          {feedbackMessage && (
            <div
              className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-5 py-3.5 rounded-2xl shadow-hover border text-xs font-semibold transition-all ${
                feedbackMessage.type === "success"
                  ? "bg-stone-900 text-white border-stone-800"
                  : "bg-rose-600 text-white border-rose-500"
              }`}
            >
              {feedbackMessage.type === "success" ? (
                <Check className="w-4 h-4 text-terracotta-500 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-white flex-shrink-0" />
              )}
              <span>{feedbackMessage.text}</span>
            </div>
          )}

          {/* CABECERA CONTEXTUAL DEL MÓDULO ACTIVO */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-cream-200">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-serif text-xl sm:text-2xl font-bold text-stone-900">
                  {activeTabMeta.title}
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-terracotta-500 text-white text-[11px] font-bold">
                  {isSuperAdmin ? (
                    <Crown className="w-3 h-3" />
                  ) : (
                    <ShieldCheck className="w-3 h-3" />
                  )}
                  <span>{isSuperAdmin ? "Super Admin" : "Admin"}</span>
                </span>
              </div>
              <p className="text-xs text-stone-500 mt-1">
                {activeTabMeta.subtitle}
              </p>
            </div>

            {activeTab === "orders" && (
              <div className="flex items-center gap-2 shrink-0">
                <span
                  title={
                    realtimeState === "live"
                      ? "Conectado en tiempo real vía Supabase Realtime"
                      : "Sincronización automática cada 15 segundos"
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border ${
                    realtimeState === "live"
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  <span className="relative flex h-2 w-2">
                    <span
                      className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                        realtimeState === "live"
                          ? "bg-emerald-500"
                          : "bg-amber-500"
                      }`}
                    />
                    <span
                      className={`relative inline-flex rounded-full h-2 w-2 ${
                        realtimeState === "live"
                          ? "bg-emerald-600"
                          : "bg-amber-500"
                      }`}
                    />
                  </span>
                  <span>
                    {realtimeState === "live"
                      ? "En vivo"
                      : realtimeState === "connecting"
                        ? "Conectando..."
                        : "Auto-sync"}
                  </span>
                </span>

                <button
                  type="button"
                  onClick={() => void refreshOrdersNow()}
                  disabled={isRealtimeSyncing}
                  title={
                    lastOrdersSyncedAt
                      ? `Última sincronización: ${lastOrdersSyncedAt.toLocaleTimeString("es-PE")}`
                      : "Actualizar órdenes ahora"
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-cream-100 border border-cream-200 text-stone-700 text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-primary ${
                      isRealtimeSyncing ? "animate-spin" : ""
                    }`}
                  />
                  <span>Actualizar</span>
                </button>
              </div>
            )}
          </div>

          {/* KPI METRICS STRIP (VISIBLE EN GESTIÓN DE ÓRDENES) */}
          {activeTab === "orders" && (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("orders");
                  setOrderStatusFilter("pending");
                }}
                className={`text-left bg-white border rounded-2xl p-4 sm:p-5 shadow-soft transition-all hover:border-amber-400 cursor-pointer ${
                  orderStatusFilter === "pending" && activeTab === "orders"
                    ? "border-amber-500 ring-2 ring-amber-500/15"
                    : "border-amber-200"
                }`}
              >
                <span className="text-[11px] font-semibold text-amber-800 block">
                  Pendientes
                </span>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-amber-700 mt-1">
                  {totalPending}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("orders");
                  setOrderStatusFilter("manufacturing");
                }}
                className={`text-left bg-white border rounded-2xl p-4 sm:p-5 shadow-soft transition-all hover:border-terracotta-400 cursor-pointer ${
                  orderStatusFilter === "manufacturing" &&
                  activeTab === "orders"
                    ? "border-terracotta-500 ring-2 ring-terracotta-500/15"
                    : "border-cream-200"
                }`}
              >
                <span className="text-[11px] font-medium text-stone-500 block">
                  En Fabricación
                </span>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-stone-900 mt-1">
                  {totalManufacturing}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("orders");
                  setOrderStatusFilter("in_transit");
                }}
                className={`text-left bg-white border rounded-2xl p-4 sm:p-5 shadow-soft transition-all hover:border-terracotta-400 cursor-pointer ${
                  orderStatusFilter === "in_transit" && activeTab === "orders"
                    ? "border-terracotta-500 ring-2 ring-terracotta-500/15"
                    : "border-cream-200"
                }`}
              >
                <span className="text-[11px] font-medium text-stone-500 block">
                  En Camino
                </span>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-stone-900 mt-1">
                  {totalInTransit}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("orders");
                  setOrderStatusFilter("delivered");
                }}
                className={`text-left bg-white border rounded-2xl p-4 sm:p-5 shadow-soft transition-all hover:border-sage-400 cursor-pointer ${
                  orderStatusFilter === "delivered" && activeTab === "orders"
                    ? "border-sage-600 ring-2 ring-sage-600/15"
                    : "border-sage-200"
                }`}
              >
                <span className="text-[11px] font-semibold text-sage-700 block">
                  Entregados
                </span>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-sage-700 mt-1">
                  {totalDelivered}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("orders");
                  setOrderStatusFilter("cancelled");
                }}
                className={`text-left bg-white border rounded-2xl p-4 sm:p-5 shadow-soft transition-all hover:border-rose-400 cursor-pointer ${
                  orderStatusFilter === "cancelled" && activeTab === "orders"
                    ? "border-rose-500 ring-2 ring-rose-500/15"
                    : totalCancelled > 0
                      ? "border-rose-200"
                      : "border-cream-200"
                }`}
              >
                <span
                  className={`text-[11px] font-semibold block ${
                    totalCancelled > 0 ? "text-rose-700" : "text-stone-500"
                  }`}
                >
                  Canceladas
                </span>
                <p
                  className={`font-serif text-2xl sm:text-3xl font-bold mt-1 ${
                    totalCancelled > 0 ? "text-rose-700" : "text-stone-900"
                  }`}
                >
                  {totalCancelled}
                </p>
              </button>

              <div
                title="Suma exacta de órdenes vigentes (excluye canceladas y reembolsadas)"
                className="bg-white border border-cream-200 rounded-2xl p-4 sm:p-5 shadow-soft"
              >
                <span className="text-[11px] font-medium text-stone-500 block">
                  Volumen Total Órdenes
                </span>
                <p className="font-serif text-2xl sm:text-3xl font-bold text-stone-900 mt-1 tabular-nums">
                  {formatMoney(totalRevenuePen, "PEN")}
                </p>
              </div>
            </div>
          )}

        {/* ALERTA CRÍTICA DE CRÉDITOS IA REPORTADA POR USUARIOS */}
        {aiHealthData?.health?.activeAlert && (
          <div className="mb-5 p-4 sm:px-6 rounded-2xl bg-red-50 border-2 border-red-300 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-200">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="text-xs space-y-0.5">
                <p className="font-bold text-red-950 text-sm">
                  Alerta de Motor IA ({aiHealthData.health.lastProvider.toUpperCase()}) ·{" "}
                  {aiHealthData.health.alertCount}{" "}
                  {aiHealthData.health.alertCount === 1 ? "reporte" : "reportes"}
                </p>
                <p className="text-red-800">{aiHealthData.health.lastReason}</p>
                {aiHealthData.health.lastAlertAt && (
                  <p className="text-[11px] text-red-700">
                    Último reporte:{" "}
                    {new Date(aiHealthData.health.lastAlertAt).toLocaleString("es-PE")}{" "}
                    ({aiHealthData.health.lastReporterEmail || "Visitante"})
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {/429|quota|billing|credit|saldo/i.test(
                aiHealthData.health.lastReason || "",
              ) ? (
                <a
                  href={
                    aiHealthData.health.lastProvider
                      .toLowerCase()
                      .includes("gemini")
                      ? "https://aistudio.google.com/apikey"
                      : "https://platform.openai.com/settings/organization/billing/overview"
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-full bg-white hover:bg-red-100 border border-red-300 text-red-900 text-xs font-bold inline-flex items-center gap-1 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Recargar</span>
                </a>
              ) : isSuperAdmin ? (
                <button
                  type="button"
                  onClick={() => setActiveTab("integrations")}
                  className="px-3.5 py-2 rounded-full bg-white hover:bg-red-100 border border-red-300 text-red-900 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>Ver Integraciones</span>
                </button>
              ) : null}
              <button
                type="button"
                disabled={isResolvingAiAlert}
                onClick={handleResolveAiAlert}
                className="px-4 py-2 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Marcar resuelto</span>
              </button>
            </div>
          </div>
        )}

        {/* ALERTA PREVENTIVA DE SALDO BAJO EN MOTORES IA */}
        {aiHealthData?.lowBalanceAlerts &&
          aiHealthData.lowBalanceAlerts.length > 0 && (
            <div className="mb-5 space-y-2.5 animate-in fade-in duration-200">
              {aiHealthData.lowBalanceAlerts.map((alert) => {
                const isCritical = alert.status === "critical";
                return (
                  <div
                    key={alert.slug}
                    className={`p-4 sm:px-6 rounded-2xl border-2 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isCritical
                        ? "bg-red-50 border-red-300"
                        : "bg-amber-50 border-amber-300"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 ${
                          isCritical ? "bg-red-600" : "bg-amber-600"
                        }`}
                      >
                        <AlertCircle className="w-5 h-5" />
                      </div>
                      <div className="text-xs space-y-0.5">
                        <p
                          className={`font-bold text-sm ${
                            isCritical ? "text-red-950" : "text-amber-950"
                          }`}
                        >
                          {isCritical
                            ? `Saldo crítico en ${alert.name}`
                            : `Saldo bajo en ${alert.name}`}{" "}
                          · Quedan{" "}
                          <span className="font-mono">
                            {formatBudgetMoney(
                              alert.remainingBalance,
                              alert.budget.currency,
                            )}
                          </span>
                        </p>
                        <p
                          className={
                            isCritical ? "text-red-800" : "text-amber-900"
                          }
                        >
                          Aprox.{" "}
                          <strong>
                            {alert.remainingImagesEstimate} imágenes
                          </strong>{" "}
                          restantes (umbral configurado:{" "}
                          {formatBudgetMoney(
                            alert.budget.lowBalanceThreshold,
                            alert.budget.currency,
                          )}
                          ). Recarga pronto para evitar interrupciones en
                          Retratos Artísticos.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {alert.billingUrl && (
                        <a
                          href={alert.billingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`px-3.5 py-2 rounded-full bg-white border text-xs font-bold inline-flex items-center gap-1 transition-colors ${
                            isCritical
                              ? "border-red-300 text-red-900 hover:bg-red-100"
                              : "border-amber-300 text-amber-950 hover:bg-amber-100"
                          }`}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Recargar</span>
                        </a>
                      )}
                      {isSuperAdmin && activeTab !== "integrations" && (
                        <button
                          type="button"
                          onClick={() => setActiveTab("integrations")}
                          className="px-4 py-2 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <span>Registrar recarga</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        {activeTab === "orders" ? (
          /* ================================================================= */
          /* TAB 1: CARDS RESUMIDAS CON PRIORIDAD + MODAL DE DETALLE COMPLETO  */
          /* ================================================================= */
          <div className="space-y-5">
            {/* Operational Alert Banner when there are orders in "pending" status */}
            {totalPending > 0 ? (
              <div className="bg-terracotta-50 border border-terracotta-200 rounded-2xl p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-terracotta-500 text-white flex items-center justify-center flex-shrink-0 shadow-soft">
                    <BellRing className="w-4 h-4" />
                  </div>
                  <div className="text-xs">
                    <p className="font-bold text-stone-900">
                      Atención Prioritaria: Tienes {totalPending}{" "}
                      {totalPending === 1
                        ? "orden pendiente"
                        : "órdenes pendientes"}{" "}
                      por validar pago y enviar a fabricación
                      {totalUnverifiedAdvance > 0 &&
                        ` (${totalUnverifiedAdvance} por verificar pago)`}
                      .
                    </p>
                    <p className="text-stone-600 mt-0.5">
                      Verifica el comprobante y despacha la orden al proveedor
                      para pasarla automáticamente a En Fabricación.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOrderStatusFilter("pending")}
                  className="px-4 py-2 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto flex-shrink-0 transition-all cursor-pointer"
                >
                  <span>Ver Solo Pendientes ({totalPending})</span>
                </button>
              </div>
            ) : (
              <div className="bg-sage-50/80 border border-sage-200 rounded-2xl p-3.5 sm:px-5 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 text-sage-800">
                  <CheckCircle2 className="w-4 h-4 text-sage-600 flex-shrink-0" />
                  <span>
                    <strong>Todo al día.</strong> No hay órdenes pendientes de
                    validación o despacho al proveedor en este momento.
                  </span>
                </div>
              </div>
            )}

            {/* Search, Product Type & Priority Filter Bar */}
            <div className="bg-white border border-cream-200 rounded-3xl p-4 sm:p-5 shadow-soft space-y-3.5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="relative flex-1 min-w-[260px]">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Buscar por Tracking ID, código de orden, cliente o teléfono..."
                    className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-cream-50 border border-cream-200 text-xs text-stone-900 focus:outline-none focus:border-terracotta-500"
                  />
                  {orderSearch && (
                    <button
                      type="button"
                      onClick={() => setOrderSearch("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {[
                    {
                      id: "priority_all",
                      label: `Todas (${scopedStatusCounts.all})`,
                    },
                    {
                      id: "pending",
                      label: `Pendientes (${scopedStatusCounts.pending})`,
                    },
                    {
                      id: "manufacturing",
                      label: `Fabricación (${scopedStatusCounts.manufacturing})`,
                    },
                    {
                      id: "in_transit",
                      label: `En Camino (${scopedStatusCounts.in_transit})`,
                    },
                    {
                      id: "delivered",
                      label: `Entregados (${scopedStatusCounts.delivered})`,
                    },
                    {
                      id: "cancelled",
                      label: `Canceladas (${scopedStatusCounts.cancelled})`,
                    },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setOrderStatusFilter(tab.id as typeof orderStatusFilter)
                      }
                      className={`px-3.5 py-2 rounded-full font-semibold transition-all cursor-pointer ${
                        orderStatusFilter === tab.id ||
                        (tab.id === "priority_all" &&
                          orderStatusFilter === "active_pending")
                          ? "bg-stone-900 text-white shadow-soft"
                          : "bg-cream-50 text-stone-600 hover:bg-cream-100 border border-cream-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Filtro dinámico por Producto (actuales y futuros multi-familia) */}
              <div className="pt-3 border-t border-cream-200/80 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 mr-1">
                  Producto:
                </span>
                {orderProductFilterOptions.map((pt) => {
                  const isActive = orderProductTypeFilter === pt.id;
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => setOrderProductTypeFilter(pt.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        isActive
                          ? "bg-primary text-white shadow-2xs"
                          : "bg-cream-50 text-stone-600 hover:bg-cream-100 border border-cream-200"
                      }`}
                    >
                      <span>{pt.label}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-white text-stone-600 border border-cream-200"
                        }`}
                      >
                        {pt.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Compact Order Cards Grid */}
            {filteredOrders.length === 0 ? (
              <div className="bg-white border border-cream-200 rounded-3xl p-12 text-center space-y-2.5 shadow-soft">
                <p className="font-serif text-xl font-semibold text-stone-900">
                  No hay órdenes en esta vista
                </p>
                <p className="text-xs text-stone-500">
                  Prueba cambiando el filtro a <strong>Todas</strong> o
                  limpiando el buscador.
                </p>
                {(orderStatusFilter !== "priority_all" ||
                  orderProductTypeFilter !== "all") && (
                  <button
                    type="button"
                    onClick={() => {
                      setOrderStatusFilter("priority_all");
                      setOrderProductTypeFilter("all");
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-stone-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    <span>Ver todas las órdenes ({orders.length})</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
              <div className="grid grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3 gap-4">
                {paginatedOrders.map((order, orderIdx) => {
                  const allItems = getAllOrderItems(order);
                  const item = allItems[0];
                  const consolidation = getOrderConsolidationProgress(order);
                  const productEntry = resolveOrderProductEntry(order);
                  const ProductCardContent = productEntry.CardContent;
                  const isBusy = updatingOrderId === order.id;
                  const isCancelledOrRefunded = isOrderCancelledOrRefunded(order);
                  const isPendingOrder =
                    order.status !== "delivered" &&
                    order.status !== "completed" &&
                    !isCancelledOrRefunded;
                  const needsAdvanceVerification =
                    order.payment_status === "partial_pending" &&
                    !isCancelledOrRefunded;

                  const stepBadge = isCancelledOrRefunded
                    ? {
                        label:
                          order.payment_status === "refunded"
                            ? "Cancelada · Reembolsada"
                            : "Cancelada",
                        cls: "bg-rose-50 text-rose-700 border-rose-200",
                        progress: 0,
                      }
                    : order.status === "pending"
                      ? {
                          label: "Pendiente",
                          cls: "bg-amber-100 text-amber-900 border-amber-300",
                          progress: 0,
                        }
                      : order.status === "manufacturing"
                        ? {
                            label: "En Fabricación",
                            cls: "bg-amber-50 text-amber-800 border-amber-200",
                            progress: 1,
                          }
                        : order.status === "in_transit"
                          ? {
                              label: "En Camino",
                              cls: "bg-sky-50 text-sky-800 border-sky-200",
                              progress: 2,
                            }
                          : {
                              label:
                                order.remaining_amount > 0 &&
                                order.payment_status !== "paid_full"
                                  ? "Entregado (Cobrar Saldo)"
                                  : "Entregado",
                              cls: "bg-sage-100 text-sage-800 border-sage-200",
                              progress: 3,
                            };

                  return (
                    <div
                      key={`order-${order.id}-${orderIdx}`}
                      onClick={() => setSelectedOrderId(order.id)}
                      className={`group cursor-pointer bg-white rounded-3xl p-5 shadow-soft hover:shadow-card transition-all border flex flex-col justify-between gap-4 relative overflow-hidden ${
                        needsAdvanceVerification
                          ? "border-terracotta-400 ring-1 ring-terracotta-400/30"
                          : isPendingOrder
                            ? "border-stone-300 hover:border-terracotta-500"
                            : "border-cream-200 hover:border-stone-300"
                      }`}
                    >
                      {/* Top Strip: Priority Indicator + Order Code + Time + Step Status */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative w-14 h-14 rounded-2xl overflow-hidden border border-cream-200 bg-cream-100 flex-shrink-0">
                            <img
                              src={
                                item?.customizations?.master_art_url ||
                                item?.generated_art_url ||
                                item?.pet_photo_url ||
                                "/samples/cat-suit.jpg"
                              }
                              alt={order.order_code}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-stone-900">
                                {order.order_code}
                              </span>
                              {!order.buyer_id && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-300 text-[10px] font-semibold">
                                  Invitado
                                </span>
                              )}
                              <OrderProductBadge order={order} compact />
                              {consolidation.isMultiItem && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/25 text-[10px] font-bold">
                                  {consolidation.totalUnits} productos
                                </span>
                              )}
                              {consolidation.isMultiItem &&
                                order.status === "manufacturing" && (
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                      consolidation.allReadyAtHub
                                        ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                                        : "bg-amber-50 text-amber-900 border-amber-200"
                                    }`}
                                  >
                                    {consolidation.allReadyAtHub
                                      ? "Listo para consolidar"
                                      : `Oficina: ${consolidation.readyAtHubCount}/${consolidation.totalItems}`}
                                  </span>
                                )}
                              {item?.customizations?.dedication_note && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-semibold">
                                  <Gift className="w-3 h-3 text-[#D99B26]" />
                                  <span>Regalo</span>
                                </span>
                              )}
                              <span className="text-[11px] text-stone-400 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {formatRelativeTime(order.created_at)}
                              </span>
                            </div>

                            <p className="text-xs font-semibold text-stone-800 truncate">
                              {order.shipping?.name || "Cliente Apolena"}
                            </p>
                            <p className="text-[11px] text-stone-500 truncate flex items-center gap-1 flex-wrap">
                              <MapPin className="w-3 h-3 text-terracotta-500 flex-shrink-0" />
                              <span>
                                {order.shipping?.district},{" "}
                                {order.shipping?.department} ·{" "}
                                {order.shipping?.phone}
                              </span>
                              {parseDeliveryPinFromOrder(
                                order.shipping?.reference,
                                item?.customizations?.delivery_location,
                                order.shipping,
                              ).pin && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-bold">
                                  Pin GPS
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`px-3 py-1 rounded-full text-[11px] font-bold border flex-shrink-0 ${stepBadge.cls}`}
                        >
                          {stepBadge.label}
                        </span>
                      </div>

                      {/* Middle Compact Key Data: Tracking + Product Size/Frame + Payment Pill */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-2xl bg-cream-50 border border-cream-200 text-xs">
                        <div className="space-y-0.5 min-w-0">
                          <span className="text-[10px] uppercase tracking-wider text-stone-400 font-semibold block">
                            Tracking ID
                          </span>
                          <button
                            type="button"
                            onClick={(e) => copyTracking(order.tracking_id, e)}
                            className="font-mono font-bold text-stone-800 hover:text-terracotta-600 inline-flex items-center gap-1 truncate"
                            title="Copiar Tracking ID"
                          >
                            <span className="truncate">
                              {order.tracking_id}
                            </span>
                            {copiedTrackingId === order.tracking_id ? (
                              <Check className="w-3 h-3 text-sage-600 flex-shrink-0" />
                            ) : (
                              <Copy className="w-3 h-3 text-stone-400 flex-shrink-0" />
                            )}
                          </button>
                        </div>

                        <ProductCardContent order={order} item={item} />

                        <div className="col-span-2 sm:col-span-1 space-y-0.5 min-w-0">
                          <span className="text-[10px] uppercase tracking-wider text-stone-400 font-semibold block truncate">
                            Total & Estado Pago
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`font-bold whitespace-nowrap ${
                                order.payment_status === "refunded"
                                  ? "line-through text-stone-400"
                                  : "text-stone-900"
                              }`}
                            >
                              S/ {order.total_amount.toFixed(2)}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                                order.payment_status === "paid_full"
                                  ? "bg-sage-100 text-sage-800"
                                  : order.payment_status === "partial_paid"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              {order.payment_status === "paid_full"
                                ? "100% Pagado"
                                : order.payment_status === "refunded"
                                  ? "Reembolsado"
                                  : order.payment_status === "partial_paid"
                                    ? order.remaining_amount > 0
                                      ? `Pago parcial (falta S/ ${order.remaining_amount.toFixed(2)})`
                                      : "Pago parcial"
                                    : order.remaining_amount > 0
                                      ? "Pago Por Verificar"
                                      : "Pago Por Verificar"}
                            </span>
                          </div>
                        </div>

                        {/* Fila de Courier / Despacho si ya está asignado */}
                        {order.packages?.[0]?.courier && (
                          <div className="col-span-2 sm:col-span-3 pt-1.5 mt-0.5 border-t border-cream-200/70 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                            <div className="flex items-center gap-1.5 text-stone-700 min-w-0">
                              <Truck className="w-3.5 h-3.5 text-primary shrink-0" />
                              <span className="font-semibold text-primary truncate">
                                {order.packages[0].courier}
                              </span>
                              {order.packages[0].tracking_number && (
                                <span className="text-stone-500 font-mono text-[10px] truncate">
                                  (Guía: {order.packages[0].tracking_number})
                                </span>
                              )}
                            </div>
                            {order.packages[0].carrier_phone && (
                              <span className="text-stone-500 text-[10px] shrink-0">
                                Tel: {order.packages[0].carrier_phone}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Dedicatoria para regalo (preview + copiar rápido para el taller) */}
                      {item?.customizations?.dedication_note && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="px-3.5 py-2.5 rounded-2xl bg-white border border-[#E6ECE9] text-xs flex items-center justify-between gap-2.5 shadow-2xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Gift className="w-3.5 h-3.5 text-[#D99B26] shrink-0" />
                            <p className="truncate text-stone-700 italic font-serif text-[11px]">
                              &ldquo;{item.customizations.dedication_note}&rdquo;
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) =>
                              copyDedication(
                                item.customizations!.dedication_note!,
                                `card-${order.id}`,
                                e
                              )
                            }
                            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-stone-50 border border-stone-200 text-[10px] font-semibold text-stone-700 shadow-2xs transition-all active:scale-95 cursor-pointer"
                            title="Copiar dedicatoria al portapapeles"
                          >
                            {copiedDedicationId === `card-${order.id}` ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span className="text-emerald-700 font-bold">¡Copiado!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 text-stone-500" />
                                <span>Copiar</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {/* Mini Visual Step Progress Bar + Quick Next Action + "Ver Detalle" Modal Trigger */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {/* Quick Next Action for Fast Management */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {order.payment_status === "partial_pending" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={(e) =>
                                handleOrderLifecycleAction(
                                  order.id,
                                  "verify_advance_50",
                                  e,
                                )
                              }
                              className="px-3 py-1.5 rounded-full bg-terracotta-500 hover:bg-terracotta-600 text-white text-[11px] font-bold flex items-center gap-1 shadow-soft transition-all"
                            >
                              <Check className="w-3 h-3" />
                              <span>
                                {order.remaining_amount > 0
                                  ? "Verificar 50%"
                                  : "Verificar Pago 100%"}
                              </span>
                            </button>
                          )}

                          {order.status === "pending" &&
                            order.payment_status === "paid_full" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSupplierModalOrder(order);
                                }}
                                className="px-3 py-1.5 rounded-full bg-primary hover:bg-primary-600 text-white text-[11px] font-bold flex items-center gap-1 shadow-soft transition-all cursor-pointer"
                              >
                                <Mail className="w-3 h-3 text-[#D99B26]" />
                                <span>Enviar a Proveedor</span>
                              </button>
                            )}

                          {order.status === "manufacturing" &&
                            !consolidation.allReadyAtHub && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedOrderId(order.id);
                                }}
                                className="px-3 py-1.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3 text-amber-700" />
                                <span>
                                  Recibir en Oficina ({consolidation.readyAtHubCount}/
                                  {consolidation.totalItems})
                                </span>
                              </button>
                            )}

                          {order.status === "manufacturing" &&
                            consolidation.allReadyAtHub && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingTrackingOrder(order);
                                }}
                                className="px-3 py-1.5 rounded-full bg-primary hover:bg-primary-600 text-white text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                              >
                                <Truck className="w-3 h-3 text-[#D99B26]" />
                                <span>Despachar (Courier)</span>
                              </button>
                            )}

                          {order.status === "in_transit" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={(e) =>
                                handleOrderLifecycleAction(
                                  order.id,
                                  "set_step_delivered",
                                  e,
                                )
                              }
                              className="px-3 py-1.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer"
                            >
                              <PackageCheck className="w-3 h-3 text-terracotta-400" />
                              <span>Marcar Entregado</span>
                            </button>
                          )}

                          {order.status === "delivered" &&
                            order.remaining_amount > 0 &&
                            order.payment_status !== "paid_full" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={(e) =>
                                  handleOrderLifecycleAction(
                                    order.id,
                                    "complete_final_50_payment",
                                    e,
                                  )
                                }
                                className="px-3 py-1.5 rounded-full bg-sage-600 hover:bg-sage-700 text-white text-[11px] font-bold flex items-center gap-1 shadow-soft transition-all"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>
                                  {`Confirmar Saldo (S/ ${order.remaining_amount.toFixed(2)})`}
                                </span>
                              </button>
                            )}

                          {/* Botón Editar Orden */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingOrder(order);
                            }}
                            className="px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold flex items-center gap-1 shadow-soft transition-all cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Editar Orden</span>
                          </button>

                          {/* Botón Editar Courier (solo visible cuando ya fue despachada) */}
                          {(order.status === "in_transit" ||
                            order.status === "delivered" ||
                            order.status === "completed") &&
                            !isCancelledOrRefunded && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingTrackingOrder(order);
                                }}
                                className="px-3 py-1.5 rounded-full bg-primary hover:bg-primary-600 text-white text-[11px] font-bold flex items-center gap-1 shadow-soft transition-all cursor-pointer"
                                title="Editar Tracking ID y datos del Courier (Shalom, DiDi, inDrive, etc.)"
                              >
                                <Truck className="w-3 h-3 text-[#D99B26]" />
                                <span>Courier</span>
                              </button>
                            )}

                          {/* Botón Eliminar Orden (admin y super_admin) */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeletingOrder(order);
                            }}
                            className="px-3 py-1.5 rounded-full bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 hover:border-red-600 text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                            title="Eliminar orden y contenido relacionado"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Eliminar</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedOrderId(order.id);
                          }}
                          className="ml-auto px-3.5 py-1.5 rounded-full bg-cream-100 group-hover:bg-stone-900 group-hover:text-white text-stone-800 text-xs font-semibold flex items-center gap-1.5 transition-all"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Ver Detalle Completo</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <PaginationBar
                page={Math.min(ordersPage, ordersTotalPages)}
                totalPages={ordersTotalPages}
                totalItems={filteredOrders.length}
                pageSize={ORDERS_PAGE_SIZE}
                onPageChange={setOrdersPage}
                itemLabel="órdenes"
              />
              </div>
            )}
          </div>
        ) : activeTab === "abandoned" ? (
          /* ================================================================= */
          /* TAB: CARRITOS PENDIENTES / ABANDONADOS Y EMBUDO                   */
          /* ================================================================= */
          <AdminAbandonedCartsPanel
            onRecoverableCountChange={setAbandonedCartsCount}
            onOrderCreated={() => {
              void loadOrdersOnly();
            }}
            onOpenOrder={(orderCode) => {
              setOrderStatusFilter("priority_all");
              setOrderProductTypeFilter("all");
              setOrderSearch(orderCode);
              setOrdersPage(1);
              setActiveTab("orders");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onEmailDispatched={() => {
              if (emailPage !== 1) {
                setEmailPage(1);
              } else {
                void loadEmailsPage({ page: 1 });
              }
            }}
          />
        ) : activeTab === "users" ? (
          /* ================================================================= */
          /* TAB 2: GESTIÓN DE USUARIOS Y ROLES (RBAC)                         */
          /* ================================================================= */
          <div className="space-y-6">
            {/* RBAC Policy Callout & Create User CTA */}
            <div className="bg-white border border-cream-200 rounded-3xl p-6 sm:p-8 shadow-soft flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-1.5 max-w-2xl">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-terracotta-600 uppercase tracking-wider">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Jerarquía de Roles de Apolena</span>
                </div>
                <h2 className="font-serif text-2xl font-semibold text-stone-900">
                  Directorio de Usuarios y Permisos
                </h2>
                <p className="text-xs text-stone-500 leading-relaxed">
                  {isSuperAdmin ? (
                    <>
                      Como <strong>Super Admin</strong> tienes acceso total para
                      crear y gestionar usuarios con rol <code>user</code>,{" "}
                      <code>admin</code> y <code>super_admin</code>. La cuenta
                      principal <strong>{SUPER_ADMIN_EMAIL}</strong> tiene el
                      rol <code>super_admin</code> garantizado de forma
                      permanente.
                    </>
                  ) : (
                    <>
                      Como <strong>Administrador</strong> puedes crear y
                      gestionar cuentas con rol <strong>Usuario</strong> (
                      <code>user</code>) y <strong>Administrador</strong> (
                      <code>admin</code>). Las cuentas <code>super_admin</code>{" "}
                      están protegidas y solo pueden ser modificadas por un
                      Super Admin.
                    </>
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowCreateUserModal(true)}
                className="px-5 py-3 rounded-full bg-terracotta-500 hover:bg-terracotta-600 text-white text-xs font-semibold shadow-soft transition-all flex items-center gap-2 self-start lg:self-auto"
              >
                <UserPlus className="w-4 h-4" />
                <span>Nuevo Usuario / Admin</span>
              </button>
            </div>

            {/* Search & Role Filter */}
            <div className="bg-white border border-cream-200 rounded-3xl p-4 sm:p-5 shadow-soft flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Buscar usuario por nombre, correo o teléfono..."
                  className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-cream-50 border border-cream-200 text-xs text-stone-900 focus:outline-none focus:border-terracotta-500"
                />
                {userSearch && (
                  <button
                    type="button"
                    onClick={() => setUserSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {[
                  { id: "all", label: `Todos (${users.length})` },
                  {
                    id: "super_admin",
                    label: `Super Admin (${users.filter((u) => u.role === "super_admin").length})`,
                  },
                  {
                    id: "admin",
                    label: `Admins (${users.filter((u) => u.role === "admin").length})`,
                  },
                  {
                    id: "user",
                    label: `Usuarios (${users.filter((u) => u.role === "user").length})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() =>
                      setUserRoleFilter(tab.id as typeof userRoleFilter)
                    }
                    className={`px-3.5 py-2 rounded-full font-semibold transition-all ${
                      userRoleFilter === tab.id
                        ? "bg-stone-900 text-white"
                        : "bg-cream-50 text-stone-600 hover:bg-cream-100 border border-cream-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Users List */}
            {loadingModule === "users" && !loadedModules.users ? (
              <div className="bg-white border border-cream-200 rounded-3xl p-10 text-center space-y-2 shadow-soft">
                <Loader2 className="w-5 h-5 animate-spin text-primary mx-auto" />
                <p className="text-xs text-stone-500">Cargando directorio de usuarios...</p>
              </div>
            ) : (
            <div className="bg-white border border-cream-200 rounded-3xl overflow-hidden shadow-soft">
              <div className="divide-y divide-cream-200">
                {paginatedUsers.map((u, uIdx) => {
                  const uEmail = (u.email || "").toLowerCase();
                  const isImmutableMaster =
                    uEmail === SUPER_ADMIN_EMAIL.toLowerCase();
                  const isTargetSuperAdmin = u.role === "super_admin";
                  const canCurrentActorEdit =
                    !isImmutableMaster && (isSuperAdmin || !isTargetSuperAdmin);
                  const userOrdersCount = orders.filter(
                    (o) =>
                      o.buyer_id === u.id ||
                      (o.shipping?.email &&
                        o.shipping.email.toLowerCase() === uEmail),
                  ).length;

                  const initials = (u.name || u.email || "U")
                    .split(" ")
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase())
                    .join("");

                  return (
                    <div
                      key={`user-${u.id}-${uIdx}`}
                      className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-cream-50/60 transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        {u.avatar_url ? (
                          <img
                            src={u.avatar_url}
                            alt={u.name || u.email}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-full object-cover border-2 border-terracotta-500 flex-shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-full bg-stone-900 text-white font-bold text-xs flex items-center justify-center border-2 border-terracotta-500 flex-shrink-0">
                            {initials}
                          </div>
                        )}

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-stone-900 truncate">
                              {u.name}
                            </span>

                            {u.role === "super_admin" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-terracotta-500 text-white text-[10px] font-bold uppercase tracking-wider">
                                <Crown className="w-3 h-3" />
                                <span>Super Admin</span>
                              </span>
                            ) : u.role === "admin" ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-stone-900 text-white text-[10px] font-bold uppercase tracking-wider">
                                <ShieldCheck className="w-3 h-3 text-terracotta-400" />
                                <span>Admin</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cream-100 text-stone-700 border border-cream-200 text-[10px] font-semibold uppercase tracking-wider">
                                Usuario
                              </span>
                            )}

                            {isImmutableMaster && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                                <Lock className="w-2.5 h-2.5" />
                                <span>Propietario Principal</span>
                              </span>
                            )}

                            {!u.is_active && (
                              <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold uppercase">
                                Suspendido
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500">
                            <span>{u.email}</span>
                            {u.phone && <span>· Tel: {u.phone}</span>}
                            <span>
                              · <strong>{userOrdersCount}</strong>{" "}
                              {userOrdersCount === 1 ? "orden" : "órdenes"}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Controls for Role & Active Status */}
                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        {canCurrentActorEdit ? (
                          <>
                            <div className="flex items-center gap-1.5 bg-cream-50 border border-cream-200 rounded-full px-3 py-1.5">
                              <span className="text-[11px] text-stone-500 font-medium">
                                Rol:
                              </span>
                              <select
                                disabled={updatingUserId === u.id}
                                value={u.role}
                                onChange={(e) =>
                                  handleUpdateUser(u.id, {
                                    role: e.target.value as UserRole,
                                  })
                                }
                                className="bg-transparent font-semibold text-stone-900 focus:outline-none cursor-pointer"
                              >
                                <option value="user">Usuario (user)</option>
                                <option value="admin">
                                  Administrador (admin)
                                </option>
                                {isSuperAdmin && (
                                  <option value="super_admin">
                                    Super Admin (super_admin)
                                  </option>
                                )}
                              </select>
                            </div>

                            <button
                              type="button"
                              disabled={updatingUserId === u.id}
                              onClick={() =>
                                handleUpdateUser(u.id, {
                                  is_active: !u.is_active,
                                })
                              }
                              className={`px-3.5 py-1.5 rounded-full font-semibold border transition-all ${
                                u.is_active
                                  ? "bg-white text-stone-700 border-cream-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200"
                                  : "bg-sage-600 text-white border-sage-600 hover:bg-sage-700"
                              }`}
                            >
                              {u.is_active ? "Suspender" : "Reactivar"}
                            </button>

                            {isSuperAdmin &&
                              u.id !== currentUser?.id &&
                              u.role !== "super_admin" && (
                                <button
                                  type="button"
                                  disabled={updatingUserId === u.id}
                                  onClick={() =>
                                    setConfirmModalData({
                                      open: true,
                                      title: `Eliminar usuario ${u.name || u.email}`,
                                      description: `Esta acción eliminará definitivamente la cuenta (${u.email}), todos sus retratos generados, órdenes y archivos en Storage. Después podrá volver a registrarse como una cuenta nueva.`,
                                      variant: "destructive",
                                      action: async () => {
                                        setUpdatingUserId(u.id);
                                        try {
                                          const res = await fetch(
                                            "/api/admin/users",
                                            {
                                              method: "DELETE",
                                              headers: {
                                                "Content-Type":
                                                  "application/json",
                                              },
                                              body: JSON.stringify({
                                                userId: u.id,
                                              }),
                                            },
                                          );
                                          const data = await res.json();
                                          if (!res.ok) {
                                            showToast(
                                              "error",
                                              data?.error ||
                                                "No se pudo eliminar el usuario.",
                                            );
                                            return;
                                          }
                                          showToast(
                                            "success",
                                            `Usuario ${u.email} eliminado (${data.deletedJobs || 0} retratos y ${data.deletedOrders || 0} órdenes limpiadas).`,
                                          );
                                          await Promise.all([
                                            loadUsersModule(true),
                                            loadOrdersOnly(),
                                          ]);
                                        } catch {
                                          showToast(
                                            "error",
                                            "Error de conexión al eliminar el usuario.",
                                          );
                                        } finally {
                                          setUpdatingUserId(null);
                                        }
                                      },
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full font-semibold border bg-white text-red-700 border-red-200 hover:bg-red-600 hover:text-white hover:border-red-600 transition-all cursor-pointer"
                                  title="Eliminar usuario y todo su historial"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Eliminar</span>
                                </button>
                              )}
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-cream-100 text-stone-500 text-[11px] font-medium">
                            <Lock className="w-3 h-3" />
                            <span>
                              {isImmutableMaster
                                ? "Rol Super Admin Permanente"
                                : "Protegido (Requiere Super Admin)"}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {usersTotalPages > 1 && (
                <div className="px-5 pb-4">
                  <PaginationBar
                    page={Math.min(usersPage, usersTotalPages)}
                    totalPages={usersTotalPages}
                    totalItems={filteredUsers.length}
                    pageSize={USERS_PAGE_SIZE}
                    onPageChange={setUsersPage}
                    itemLabel="usuarios"
                  />
                </div>
              )}
            </div>
            )}

            {/* Modal para Crear Nuevo Usuario / Admin */}
            {showCreateUserModal && (
              <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white border border-cream-200 rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-hover space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-terracotta-600 block">
                        Gestión de Accesos
                      </span>
                      <h3 className="font-serif text-2xl font-semibold text-stone-900">
                        Crear Usuario en Apolena
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCreateUserModal(false)}
                      className="w-8 h-8 rounded-full bg-cream-100 hover:bg-cream-200 flex items-center justify-center text-stone-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form
                    onSubmit={handleCreateUser}
                    className="space-y-4 text-xs"
                  >
                    <div className="space-y-1">
                      <label className="font-semibold text-stone-800 block">
                        Nombre Completo
                      </label>
                      <input
                        type="text"
                        required
                        value={newUserName}
                        onChange={(e) => setNewUserName(e.target.value)}
                        placeholder="Ej. María Fernanda Quispe"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 focus:outline-none focus:border-terracotta-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-stone-800 block">
                        Correo Electrónico
                      </label>
                      <input
                        type="email"
                        required
                        value={newUserEmail}
                        onChange={(e) => setNewUserEmail(e.target.value)}
                        placeholder="correo@ejemplo.com"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 focus:outline-none focus:border-terracotta-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="font-semibold text-stone-800 block">
                          Teléfono
                        </label>
                        <input
                          type="text"
                          value={newUserPhone}
                          onChange={(e) => setNewUserPhone(e.target.value)}
                          placeholder="999 888 777"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 focus:outline-none focus:border-terracotta-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-semibold text-stone-800 block">
                          Rol Asignado
                        </label>
                        <select
                          value={newUserRole}
                          onChange={(e) =>
                            setNewUserRole(e.target.value as UserRole)
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 font-semibold text-stone-900 focus:outline-none focus:border-terracotta-500"
                        >
                          <option value="user">Usuario (user)</option>
                          <option value="admin">Administrador (admin)</option>
                          {isSuperAdmin && (
                            <option value="super_admin">
                              Super Admin (super_admin)
                            </option>
                          )}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-stone-800 block">
                        Contraseña Temporal
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newUserPassword}
                        onChange={(e) => setNewUserPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 focus:outline-none focus:border-terracotta-500"
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowCreateUserModal(false)}
                        className="px-4 py-2.5 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 font-semibold"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={isCreatingUser}
                        className="px-5 py-2.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white font-semibold shadow-soft flex items-center gap-1.5"
                      >
                        {isCreatingUser && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>Crear Cuenta</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        ) : activeTab === "categories" ? (
          <div className="space-y-6">
            <AdminPortraitCategoriesSection
              categories={portraitCategories}
              onCategoriesChange={setPortraitCategories}
              showToast={showToast}
            />
          </div>
        ) : activeTab === "collections" ? (
          <div className="space-y-6">
            <AdminCategoriesSection
              categories={dynamicCategories}
              characters={wallArtConfig.characters || []}
              isSaving={isSavingCuadros}
              showToast={showToast}
              onSaveCategories={async (
                nextCategories,
                nextCharacters,
                successMessage,
              ) => {
                const nextNonDuo = nextCharacters
                  ? nextCharacters.filter((c) => !isDuoCatalogCharacter(c))
                  : undefined;
                const nextDuo = nextCharacters
                  ? nextCharacters.filter((c) => isDuoCatalogCharacter(c))
                  : undefined;

                const prevDuoCats = new Map(
                  (duoProduct?.customization_config?.characters || []).map(
                    (c) => [c.id, c.category],
                  ),
                );
                const duoCategoryChanged = Boolean(
                  nextDuo &&
                    duoProduct &&
                    nextDuo.some((c) => prevDuoCats.get(c.id) !== c.category),
                );

                await persistWallArtConfig(
                  {
                    ...wallArtConfig,
                    categories: nextCategories,
                    ...(nextNonDuo ? { characters: nextNonDuo } : {}),
                  },
                  duoCategoryChanged ? "" : successMessage,
                  wallArtProduct,
                );

                if (duoCategoryChanged && duoProduct && nextDuo) {
                  await persistWallArtConfig(
                    {
                      ...duoProduct.customization_config,
                      characters: nextDuo,
                    },
                    successMessage,
                    duoProduct,
                  );
                }

                if (
                  adminCharCategoryFilter !== "Todos" &&
                  !nextCategories.some(
                    (c) =>
                      c.toLowerCase() ===
                      adminCharCategoryFilter.toLowerCase(),
                  )
                ) {
                  setAdminCharCategoryFilter("Todos");
                }
              }}
            />
          </div>
        ) : activeTab === "cuadros" ||
          activeTab === "cuadros_duo" ||
          activeTab === "fotolienzo" ||
          activeTab === "retrato_lapiz" ? (
          loadingModule === "products" && !loadedModules.products ? (
            <div className="bg-white border border-cream-200 rounded-3xl p-12 text-center space-y-2 shadow-soft">
              <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto" />
              <p className="text-xs text-stone-500">
                Cargando catálogo de{" "}
                {isFotolienzoTab ? "Fotolienzo" : "Retratos Artísticos"}...
              </p>
            </div>
          ) : (
          /* ================================================================= */
          /* TAB: CONFIGURACIÓN DINÁMICA DE RETRATOS ARTÍSTICOS / FOTOLIENZO   */
          /* ================================================================= */
          <div className="space-y-6">
            {/* Header Unificado del Catálogo + Selector Simplificado (Retratos Artísticos vs Fotolienzo) */}
            <div className="bg-white border border-cream-200 rounded-3xl p-5 sm:p-7 shadow-soft space-y-4">
              {/* Filtro Superior de Formato (2 pestañas limpias y escalables) */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-cream-200">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      {
                        id: "cuadros" as AdminDashboardTab,
                        label: "Retratos Artísticos",
                        count: cuadrosBadgeCount,
                      },
                      {
                        id: "fotolienzo" as AdminDashboardTab,
                        label: "Fotolienzo",
                        count: null,
                      },
                    ] as const
                  ).map((prodTab) => {
                    const isSelected =
                      prodTab.id === "fotolienzo"
                        ? isFotolienzoTab
                        : !isFotolienzoTab;
                    return (
                      <button
                        key={prodTab.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(prodTab.id);
                          setAdminCharCategoryFilter("Todos");
                          setAdminCharSubjectFilter("all");
                          if (prodTab.id === "fotolienzo") {
                            setCuadrosSection((prev) =>
                              prev === "characters" ||
                              prev === "portrait_categories" ||
                              prev === "categories"
                                ? "sizes"
                                : prev,
                            );
                          }
                        }}
                        className={`px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer border ${
                          isSelected
                            ? "bg-primary text-[#F5C451] border-primary shadow-xs"
                            : "bg-cream-50 text-stone-700 border-cream-200 hover:bg-cream-100"
                        }`}
                      >
                        <span>{prodTab.label}</span>
                        {prodTab.count !== null && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${
                              isSelected
                                ? "bg-white/15 text-[#F5C451]"
                                : "bg-stone-200/70 text-stone-600"
                            }`}
                          >
                            {prodTab.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <Link
                  href={isFotolienzoTab ? "/productos/fotolienzo" : "/productos"}
                  target="_blank"
                  className="text-[11px] font-bold text-primary hover:underline inline-flex items-center gap-1 shrink-0"
                >
                  <span>Ver en tienda</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>

              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#111816]">
                  {isFotolienzoTab ? "Fotolienzo" : "Retratos Artísticos"}
                </h2>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {!isFotolienzoTab && (
                  <>
                    <button
                      type="button"
                      onClick={() => setCuadrosSection("characters")}
                      className={`px-4 py-2.5 rounded-full font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                        cuadrosSection === "characters"
                          ? "bg-stone-900 text-white shadow-soft"
                          : "bg-cream-50 text-stone-700 hover:bg-cream-100 border border-cream-200"
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-terracotta-400" />
                      <span>
                        Diseños ({wallArtConfig.characters?.length || 0})
                      </span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setCuadrosSection("sizes")}
                  className={`px-4 py-2.5 rounded-full font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    cuadrosSection === "sizes"
                      ? "bg-stone-900 text-white shadow-soft"
                      : "bg-cream-50 text-stone-700 hover:bg-cream-100 border border-cream-200"
                  }`}
                >
                  <Ruler className="w-3.5 h-3.5 text-terracotta-400" />
                  <span>
                    Medidas 300 DPI ({wallArtConfig.sizes?.length || 0})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setCuadrosSection("frames")}
                  className={`px-4 py-2.5 rounded-full font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    cuadrosSection === "frames"
                      ? "bg-stone-900 text-white shadow-soft"
                      : "bg-cream-50 text-stone-700 hover:bg-cream-100 border border-cream-200"
                  }`}
                >
                  <Palette className="w-3.5 h-3.5 text-terracotta-400" />
                  <span>Marcos ({wallArtConfig.frames?.length || 0})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCuadrosSection("finishes")}
                  className={`px-4 py-2.5 rounded-full font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    cuadrosSection === "finishes"
                      ? "bg-stone-900 text-white shadow-soft"
                      : "bg-cream-50 text-stone-700 hover:bg-cream-100 border border-cream-200"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 text-terracotta-400" />
                  <span>Acabados ({wallArtConfig.finishes?.length || 0})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCatalogInsightsModal(true)}
                  className="px-3.5 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all bg-primary/10 text-primary hover:bg-primary hover:text-white border border-primary/25 cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Insights</span>
                </button>
                </div>
              </div>
            </div>

            <AdminCatalogInsightsModal
              isOpen={showCatalogInsightsModal}
              onClose={() => setShowCatalogInsightsModal(false)}
            />

            {/* SUB-SECTION 1: PERSONAJES Y ESCENAS IA (solo en Cuadros Personalizados) */}
            {!isFotolienzoTab && cuadrosSection === "characters" && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
                  <div>
                    <h3 className="font-serif text-lg sm:text-xl font-semibold text-[#111816]">
                      Diseños
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    {isReorderingChars && (
                      <span className="px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold inline-flex items-center gap-1.5">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Guardando orden...</span>
                      </span>
                    )}
                    {pinnedCharIds.length > 0 && (
                      <button
                        type="button"
                        disabled={isReorderingChars}
                        onClick={handleResetAutomaticOrder}
                        title="Quitar pines manuales y ordenar automáticamente por Likes y recientes"
                        className="px-3.5 py-2 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 border border-cream-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-stone-500" />
                        <span>Orden automático ({pinnedCharIds.length} fijados)</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isSavingCuadros}
                      onClick={openCreateCharacterModal}
                      className="px-4 py-2.5 rounded-full bg-terracotta-500 hover:bg-terracotta-600 text-white text-xs font-semibold shadow-soft flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Nuevo Diseño</span>
                    </button>
                  </div>
                </div>

                {/* Barra de Filtros (Audiencia, Colección, Estado, Búsqueda) + Conmutador Tarjetas / Lista */}
                {(() => {
                  const allChars = wallArtConfig.characters || [];
                  const getCat = (c: FamousCharacter) =>
                    inferCharacterCategory({
                      category: c.category,
                      slug: c.id,
                      name: c.name,
                      universe: c.universe,
                    });

                  const matchesAudienceFilter = (
                    char: FamousCharacter,
                    filter: string,
                  ): boolean => {
                    if (filter === "all") return true;
                    const m = resolveTemplateMeta(char);
                    if (filter === "multi_pets") {
                      return (
                        m.audienceTags.includes("multi_pets") ||
                        m.audienceTags.includes("duo_pets")
                      );
                    }
                    if (filter === "man_pet") {
                      return (
                        m.audienceTags.includes("man_pet") ||
                        m.audienceTags.includes("owner_pet")
                      );
                    }
                    if (filter === "woman_pet") {
                      return (
                        m.audienceTags.includes("woman_pet") ||
                        m.audienceTags.includes("owner_pet")
                      );
                    }
                    return m.audienceTags.includes(filter as any);
                  };

                  const activeParentCategories = portraitCategories.filter(
                    (c) => !c.parent_id && c.is_active !== false,
                  );
                  const audienceFilterPills: Array<{
                    id: string;
                    label: string;
                  }> =
                    activeParentCategories.length > 0
                      ? [
                          { id: "all", label: "Todos" },
                          ...activeParentCategories.map((c) => ({
                            id: c.id,
                            label: c.name,
                          })),
                        ]
                      : [
                          { id: "all", label: "Todos" },
                          { id: "dogs", label: "Perros" },
                          { id: "cats", label: "Gatos" },
                          { id: "multi_pets", label: "Múltiples mascotas" },
                          { id: "man_pet", label: "Hombre y mascota" },
                          { id: "woman_pet", label: "Mujer y mascota" },
                          { id: "couple_pet", label: "Pareja y mascota" },
                          { id: "other_pets", label: "Otras mascotas" },
                        ];

                  const audienceCounts: Record<string, number> = {};
                  for (const pill of audienceFilterPills) {
                    audienceCounts[pill.id] = allChars.filter((c) =>
                      matchesAudienceFilter(c, pill.id),
                    ).length;
                  }

                  const activeSubcategoryPills =
                    adminCharSubjectFilter !== "all"
                      ? portraitCategories.filter(
                          (c) => c.parent_id === adminCharSubjectFilter,
                        )
                      : [];

                  const subCounts: Record<string, number> = {};
                  for (const sub of activeSubcategoryPills) {
                    subCounts[sub.id] = allChars.filter((c) => {
                      const m = resolveTemplateMeta(c);
                      return m.audienceTags.includes(sub.id);
                    }).length;
                  }

                  const cleanQuery = adminCharSearch.trim().toLowerCase();
                  const filteredChars = allChars
                    .map((char, globalIdx) => ({ char, globalIdx }))
                    .filter(({ char }) => {
                      if (
                        !matchesAudienceFilter(char, adminCharSubjectFilter)
                      ) {
                        return false;
                      }
                      if (adminCharSubcategoryFilter !== "all") {
                        const m = resolveTemplateMeta(char);
                        if (
                          !m.audienceTags.includes(adminCharSubcategoryFilter)
                        ) {
                          return false;
                        }
                      }
                      const isActive = char.isAvailable !== false;
                      if (adminCharStatusFilter === "active" && !isActive) {
                        return false;
                      }
                      if (adminCharStatusFilter === "hidden" && isActive) {
                        return false;
                      }
                      if (cleanQuery) {
                        const hay =
                          `${char.name} ${char.characterTitle} ${char.universe} ${getCat(char)}`.toLowerCase();
                        if (!hay.includes(cleanQuery)) return false;
                      }
                      return true;
                    });

                  const moveCharacterStep = (
                    charId: string,
                    direction: "up" | "down",
                  ) => {
                    const idx = allChars.findIndex((c) => c.id === charId);
                    if (idx === -1) return;
                    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
                    if (targetIdx < 0 || targetIdx >= allChars.length) return;
                    handleDropCharacter(allChars[targetIdx].id, charId);
                  };

                  return (
                    <>
                      <div className="bg-white border border-cream-200 rounded-2xl p-3.5 sm:p-4 shadow-2xs space-y-3">
                        <div className="flex flex-wrap items-center gap-1.5 pb-2.5 border-b border-cream-100">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mr-1">
                            Categoría:
                          </span>
                          {audienceFilterPills.map((sf) => {
                            const count = audienceCounts[sf.id] || 0;
                            const isSelected =
                              adminCharSubjectFilter === sf.id;
                            return (
                              <button
                                key={sf.id}
                                type="button"
                                onClick={() => {
                                  setAdminCharSubjectFilter(sf.id);
                                  setAdminCharSubcategoryFilter("all");
                                }}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                                  isSelected
                                    ? "bg-stone-900 text-white border-stone-900"
                                    : "bg-cream-50 text-stone-600 border-cream-200 hover:border-stone-400"
                                }`}
                              >
                                <span>{sf.label}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold leading-none ${
                                    isSelected
                                      ? "bg-white/20 text-white"
                                      : "bg-stone-200/70 text-stone-600"
                                  }`}
                                >
                                  {count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                          {/* Píldoras de Subcategoría (cuando la categoría activa tiene subcategorías) */}
                          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                            {activeSubcategoryPills.length > 0 ? (
                              <>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mr-1 shrink-0">
                                  Subcategoría:
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAdminCharSubcategoryFilter("all")
                                  }
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer border ${
                                    adminCharSubcategoryFilter === "all"
                                      ? "bg-primary text-white border-primary shadow-2xs"
                                      : "bg-cream-50 text-stone-700 border-cream-200 hover:bg-cream-100"
                                  }`}
                                >
                                  <span>Todos</span>
                                </button>
                                {activeSubcategoryPills.map((sub) => {
                                  const count = subCounts[sub.id] || 0;
                                  const isSelected =
                                    adminCharSubcategoryFilter === sub.id;
                                  return (
                                    <button
                                      key={sub.id}
                                      type="button"
                                      onClick={() =>
                                        setAdminCharSubcategoryFilter(sub.id)
                                      }
                                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer border ${
                                        isSelected
                                          ? "bg-primary text-white border-primary shadow-2xs"
                                          : "bg-cream-50 text-stone-700 border-cream-200 hover:bg-cream-100"
                                      }`}
                                    >
                                      <span>{sub.name}</span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold leading-none ${
                                          isSelected
                                            ? "bg-[#D99B26]/25 text-[#F5C451]"
                                            : "bg-stone-200/70 text-stone-600"
                                        }`}
                                      >
                                        {count}
                                      </span>
                                    </button>
                                  );
                                })}
                              </>
                            ) : (
                              <span className="text-[11px] text-stone-400">
                                {filteredChars.length} de {allChars.length}{" "}
                                diseños
                              </span>
                            )}
                          </div>

                          {/* Búsqueda + Estado + Conmutador Vista Tarjetas / Lista */}
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <div className="relative flex-1 sm:flex-none sm:w-48">
                              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={adminCharSearch}
                                onChange={(e) =>
                                  setAdminCharSearch(e.target.value)
                                }
                                placeholder="Buscar diseño..."
                                className="w-full pl-8 pr-7 py-1.5 rounded-full bg-cream-50 border border-cream-200 text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-primary"
                              />
                              {adminCharSearch && (
                                <button
                                  type="button"
                                  onClick={() => setAdminCharSearch("")}
                                  aria-label="Limpiar búsqueda"
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>

                            <select
                              value={adminCharStatusFilter}
                              onChange={(e) =>
                                setAdminCharStatusFilter(
                                  e.target.value as
                                    | "all"
                                    | "active"
                                    | "hidden",
                                )
                              }
                              aria-label="Filtrar por estado"
                              className="px-3 py-1.5 rounded-full bg-cream-50 border border-cream-200 text-xs font-semibold text-stone-700 focus:outline-none focus:border-primary cursor-pointer"
                            >
                              <option value="all">Todos</option>
                              <option value="active">Activos</option>
                              <option value="hidden">Ocultos</option>
                            </select>

                            {/* Selector Vista Tarjetas vs Lista Rápida */}
                            <div className="inline-flex items-center p-0.5 rounded-full bg-cream-100 border border-cream-200">
                              <button
                                type="button"
                                onClick={() => setAdminCharViewMode("grid")}
                                title="Vista en tarjetas"
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                                  adminCharViewMode === "grid"
                                    ? "bg-stone-900 text-white shadow-2xs"
                                    : "text-stone-600 hover:text-stone-900"
                                }`}
                              >
                                <LayoutGrid className="w-3.5 h-3.5" />
                                <span>Tarjetas</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setAdminCharViewMode("list")}
                                title="Vista en lista compacta para ordenar rápido"
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                                  adminCharViewMode === "list"
                                    ? "bg-stone-900 text-white shadow-2xs"
                                    : "text-stone-600 hover:text-stone-900"
                                }`}
                              >
                                <List className="w-3.5 h-3.5" />
                                <span>Lista</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        {(adminCharCategoryFilter !== "Todos" ||
                          adminCharSubjectFilter !== "all" ||
                          adminCharStatusFilter !== "all" ||
                          cleanQuery) && (
                          <div className="flex items-center justify-between text-[11px] text-stone-500 pt-1 border-t border-cream-100">
                            <span>
                              Mostrando <strong>{filteredChars.length}</strong>{" "}
                              de {allChars.length} diseños
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setAdminCharCategoryFilter("Todos");
                                setAdminCharSubjectFilter("all");
                                setAdminCharStatusFilter("all");
                                setAdminCharSearch("");
                              }}
                              className="font-semibold text-primary hover:underline cursor-pointer"
                            >
                              Limpiar filtros
                            </button>
                          </div>
                        )}
                      </div>

                      {filteredChars.length === 0 ? (
                        <div className="bg-white border border-cream-200 rounded-3xl p-10 text-center space-y-2">
                          <p className="font-serif text-lg font-semibold text-stone-800">
                            No hay personajes con estos filtros
                          </p>
                          <p className="text-xs text-stone-500">
                            Prueba cambiando la categoría o limpiando el texto
                            de búsqueda.
                          </p>
                        </div>
                      ) : adminCharViewMode === "list" ? (
                        /* VISTA LISTA COMPACTA PARA ORDENAR RÁPIDO */
                        <div className="bg-white border border-cream-200 rounded-3xl overflow-hidden shadow-soft divide-y divide-cream-200/80">
                          {filteredChars.map(({ char, globalIdx }) => {
                            const isActive = char.isAvailable !== false;
                            const isPinned = pinnedCharIds.includes(char.id);
                            const charLikes =
                              getCharEngagementCounts(char.id).likes;
                            const charCat = getCat(char);
                            const isDragging = draggedCharId === char.id;
                            const isDragOver =
                              dragOverCharId === char.id &&
                              draggedCharId !== null &&
                              draggedCharId !== char.id;

                            return (
                              <div
                                key={char.id}
                                draggable
                                onDragStart={(e) => {
                                  setDraggedCharId(char.id);
                                  e.dataTransfer.effectAllowed = "move";
                                  e.dataTransfer.setData("text/plain", char.id);
                                }}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  e.dataTransfer.dropEffect = "move";
                                  if (dragOverCharId !== char.id) {
                                    setDragOverCharId(char.id);
                                  }
                                }}
                                onDragLeave={(e) => {
                                  if (
                                    !e.currentTarget.contains(
                                      e.relatedTarget as Node | null,
                                    ) &&
                                    dragOverCharId === char.id
                                  ) {
                                    setDragOverCharId(null);
                                  }
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  const dtId =
                                    e.dataTransfer.getData("text/plain");
                                  handleDropCharacter(
                                    char.id,
                                    dtId || draggedCharId,
                                  );
                                }}
                                onDragEnd={() => {
                                  setDraggedCharId(null);
                                  setDragOverCharId(null);
                                }}
                                className={`px-3.5 sm:px-5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 transition-all cursor-grab active:cursor-grabbing ${
                                  isDragOver
                                    ? "bg-emerald-50/70 ring-2 ring-inset ring-primary/35"
                                    : isDragging
                                      ? "opacity-45 bg-cream-50"
                                      : isActive
                                        ? "hover:bg-cream-50/70"
                                        : "bg-stone-50/60 opacity-70"
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <div
                                    className="flex items-center gap-1.5 text-stone-400 shrink-0 select-none"
                                    title="Arrastra para reordenar"
                                  >
                                    <GripVertical className="w-4 h-4" />
                                    <span className="text-[10px] font-mono font-bold w-7 text-center py-0.5 rounded-md bg-cream-100 text-stone-700 border border-cream-200">
                                      #{globalIdx + 1}
                                    </span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewCharacterImage({
                                        url: char.characterImageUrl,
                                        title: char.name || "Personaje IA",
                                        subtitle:
                                          char.characterTitle || char.universe,
                                      })
                                    }
                                    className="w-11 h-11 rounded-xl overflow-hidden border border-cream-200 bg-cream-100 shrink-0 cursor-zoom-in"
                                  >
                                    <img
                                      src={char.characterImageUrl}
                                      alt={char.name}
                                      loading="lazy"
                                      className="w-full h-full object-cover object-top"
                                    />
                                  </button>

                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-serif text-sm font-bold text-stone-900 truncate">
                                        {char.name}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-[10px] font-bold">
                                        {charCat}
                                      </span>
                                      {(() => {
                                        const cMeta = resolveTemplateMeta(char);
                                        if (cMeta.artMode === "scene_fusion") {
                                          return null;
                                        }
                                        return (
                                          <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200 text-[10px] font-bold">
                                            {getArtTechniqueOption(cMeta.artMode).shortLabel}
                                          </span>
                                        );
                                      })()}
                                      <span
                                        title="Total de Likes"
                                        className="px-1.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold inline-flex items-center gap-0.5"
                                      >
                                        <Heart className="w-2.5 h-2.5 fill-rose-500 text-rose-500" />
                                        <span>{charLikes}</span>
                                      </span>
                                      {isPinned && (
                                        <button
                                          type="button"
                                          disabled={isReorderingChars}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleUnpinCharacter(char.id);
                                          }}
                                          title="Quitar pin manual"
                                          className="px-1.5 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                                        >
                                          <Pin className="w-2.5 h-2.5" />
                                          <span>Fijado ×</span>
                                        </button>
                                      )}
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                                          isActive
                                            ? "bg-sage-100 text-sage-800"
                                            : "bg-stone-200 text-stone-600"
                                        }`}
                                      >
                                        {isActive ? "Activo" : "Oculto"}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-stone-500 truncate">
                                      {char.universe}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {/* Subir / Bajar 1 posición */}
                                  <div className="inline-flex items-center rounded-full border border-cream-200 bg-cream-50 p-0.5">
                                    <button
                                      type="button"
                                      disabled={
                                        globalIdx === 0 || isReorderingChars
                                      }
                                      onClick={() =>
                                        moveCharacterStep(char.id, "up")
                                      }
                                      title="Subir una posición"
                                      aria-label={`Subir ${char.name}`}
                                      className="p-1 rounded-full text-stone-600 hover:bg-white hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={
                                        globalIdx === allChars.length - 1 ||
                                        isReorderingChars
                                      }
                                      onClick={() =>
                                        moveCharacterStep(char.id, "down")
                                      }
                                      title="Bajar una posición"
                                      aria-label={`Bajar ${char.name}`}
                                      className="p-1 rounded-full text-stone-600 hover:bg-white hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" />
                                    </button>
                                  </div>

                                  <Link
                                    href={`/producto/${char.id}`}
                                    target="_blank"
                                    title="Ver diseño en tienda"
                                    aria-label={`Ver ${char.name} en tienda`}
                                    className="p-1.5 rounded-full text-stone-500 hover:bg-cream-100 hover:text-primary transition-colors"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </Link>

                                  <button
                                    type="button"
                                    disabled={isSavingCuadros}
                                    onClick={() => setTestingCharacter(char)}
                                    title="Probar diseño con foto de muestra"
                                    className="px-2.5 py-1.5 rounded-full bg-primary hover:bg-primary-600 text-[#F5C451] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <FlaskConical className="w-3 h-3" />
                                    <span>Probar</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isSavingCuadros}
                                    onClick={() =>
                                      setRegeneratingCharacter(char)
                                    }
                                    title="Generar nueva imagen similar con sutiles cambios originales"
                                    className="px-2.5 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-primary text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <Sparkles className="w-3 h-3" />
                                    <span>Renovar</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isSavingCuadros}
                                    onClick={() => openEditCharacterModal(char)}
                                    className="px-3 py-1.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    <span>Editar</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isSavingCuadros}
                                    onClick={() =>
                                      handleToggleCharacterAvailability(char.id)
                                    }
                                    className="px-2.5 py-1.5 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 text-[11px] font-semibold cursor-pointer"
                                  >
                                    {isActive ? "Ocultar" : "Activar"}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isSavingCuadros}
                                    onClick={() =>
                                      handleDeleteCharacter(char.id, char.name)
                                    }
                                    title="Eliminar personaje"
                                    aria-label={`Eliminar ${char.name}`}
                                    className="p-1.5 rounded-full text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (() => {
                        /* VISTA TARJETAS (GRILLA RESPONSIVE FULL-WIDTH CON PAGINACIÓN) */
                        const totalCharPages = Math.max(
                          1,
                          Math.ceil(filteredChars.length / CHARS_GRID_PAGE_SIZE),
                        );
                        const safeCharsPage = Math.min(charsPage, totalCharPages);
                        const paginatedGridChars = filteredChars.slice(
                          (safeCharsPage - 1) * CHARS_GRID_PAGE_SIZE,
                          safeCharsPage * CHARS_GRID_PAGE_SIZE,
                        );
                        return (
                          <div className="space-y-4">
                            <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
                              {paginatedGridChars.map(({ char, globalIdx: charIdx }) => {
                            const isActive = char.isAvailable !== false;
                            const isPinned = pinnedCharIds.includes(char.id);
                            const charLikes =
                              getCharEngagementCounts(char.id).likes;
                            const isDragging = draggedCharId === char.id;
                            const isDragOver =
                              dragOverCharId === char.id &&
                              draggedCharId !== null &&
                              draggedCharId !== char.id;
                            return (
                      <div
                        key={char.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedCharId(char.id);
                          e.dataTransfer.effectAllowed = "move";
                          e.dataTransfer.setData("text/plain", char.id);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          if (dragOverCharId !== char.id) {
                            setDragOverCharId(char.id);
                          }
                        }}
                        onDragLeave={(e) => {
                          if (
                            !e.currentTarget.contains(
                              e.relatedTarget as Node | null,
                            ) &&
                            dragOverCharId === char.id
                          ) {
                            setDragOverCharId(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const dtId = e.dataTransfer.getData("text/plain");
                          handleDropCharacter(char.id, dtId || draggedCharId);
                        }}
                        onDragEnd={() => {
                          setDraggedCharId(null);
                          setDragOverCharId(null);
                        }}
                        className={`bg-white border rounded-3xl p-5 shadow-soft flex flex-col justify-between gap-4 transition-all cursor-grab active:cursor-grabbing ${
                          isDragOver
                            ? "border-primary ring-2 ring-primary/25 scale-[1.01] bg-emerald-50/30"
                            : isDragging
                              ? "opacity-45 border-dashed border-stone-400"
                              : isActive
                                ? "border-cream-200 hover:border-cream-300"
                                : "border-stone-200 opacity-65"
                        }`}
                      >
                        <div className="flex items-start gap-4">
                          <div className="flex flex-col items-center gap-1.5 pt-1 text-stone-400 select-none shrink-0" title="Arrastra para reordenar">
                            <GripVertical className="w-4 h-4 text-stone-400" />
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-cream-100 text-stone-600 border border-cream-200">
                              #{charIdx + 1}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewCharacterImage({
                                url: char.characterImageUrl,
                                title: char.name || "Personaje IA",
                                subtitle: char.characterTitle || char.universe,
                              })
                            }
                            title={`Ver imagen completa de ${char.name}`}
                            className="group/thumb relative w-20 h-20 rounded-2xl overflow-hidden border border-cream-200 bg-cream-100 flex-shrink-0 cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-terracotta-500"
                          >
                            <img
                              src={char.characterImageUrl}
                              alt={char.name}
                              loading="lazy"
                              className="w-full h-full object-cover object-top group-hover/thumb:scale-105 transition-transform duration-300"
                            />
                            <div className="absolute inset-0 bg-black/0 group-hover/thumb:bg-black/40 transition-colors flex items-center justify-center">
                              <Maximize2 className="w-4 h-4 text-white opacity-0 group-hover/thumb:opacity-100 transition-opacity drop-shadow" />
                            </div>
                          </button>

                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-terracotta-600">
                                {char.characterTitle}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span
                                  title="Likes recibidos"
                                  className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold inline-flex items-center gap-1"
                                >
                                  <Heart className="w-2.5 h-2.5 fill-rose-500 text-rose-500" />
                                  <span>{charLikes}</span>
                                </span>
                                {isPinned && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleUnpinCharacter(char.id);
                                    }}
                                    title="Orden manual fijado · Clic para soltar al orden automático por Likes"
                                    className="px-2 py-0.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Pin className="w-2.5 h-2.5" />
                                    <span>Fijado ×</span>
                                  </button>
                                )}
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                    isActive
                                      ? "bg-sage-100 text-sage-800"
                                      : "bg-stone-200 text-stone-600"
                                  }`}
                                >
                                  {isActive ? "Activo en Estudio" : "Oculto"}
                                </span>
                              </div>
                            </div>

                            <h4 className="font-serif text-lg font-bold text-stone-900 truncate">
                              {char.name}
                            </h4>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-[10px] font-bold">
                                {inferCharacterCategory({
                                  category: char.category,
                                  slug: char.id,
                                  name: char.name,
                                  universe: char.universe,
                                })}
                              </span>
                              {(() => {
                                const cMeta = resolveTemplateMeta(char);
                                if (cMeta.artMode === "scene_fusion") {
                                  return null;
                                }
                                return (
                                  <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200 text-[10px] font-bold">
                                    {getArtTechniqueOption(cMeta.artMode).shortLabel}
                                  </span>
                                );
                              })()}
                              <span className="text-[11px] font-medium text-stone-500 truncate">
                                {char.universe}
                              </span>
                            </div>
                            <p className="text-xs text-stone-600 line-clamp-2">
                              {char.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={`/producto/${char.id}`}
                              target="_blank"
                              title="Ver diseño en tienda"
                              aria-label={`Ver ${char.name} en tienda`}
                              className="p-1.5 rounded-full bg-cream-50 border border-cream-200 text-stone-600 hover:bg-cream-100 hover:text-primary transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>

                            <button
                              type="button"
                              disabled={isSavingCuadros}
                              onClick={() => setTestingCharacter(char)}
                              className="px-2.5 py-1.5 rounded-full bg-primary hover:bg-primary-600 text-[#F5C451] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <FlaskConical className="w-3 h-3" />
                              <span>Probar</span>
                            </button>

                            <button
                              type="button"
                              disabled={isSavingCuadros}
                              onClick={() => setRegeneratingCharacter(char)}
                              title="Generar nueva imagen similar con sutiles cambios originales"
                              className="px-2.5 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-primary font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>Renovar</span>
                            </button>

                            <button
                              type="button"
                              disabled={isSavingCuadros}
                              onClick={() => openEditCharacterModal(char)}
                              className="px-3 py-1.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Editar</span>
                            </button>

                            <button
                              type="button"
                              disabled={isSavingCuadros}
                              onClick={() =>
                                handleToggleCharacterAvailability(char.id)
                              }
                              className="px-3 py-1.5 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 font-semibold cursor-pointer"
                            >
                              {isActive ? "Ocultar" : "Activar"}
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={isSavingCuadros}
                            onClick={() =>
                              handleDeleteCharacter(char.id, char.name)
                            }
                            className="px-3 py-1.5 rounded-full text-rose-600 hover:bg-rose-50 font-semibold flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Eliminar</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                            </div>
                            <PaginationBar
                              page={safeCharsPage}
                              totalPages={totalCharPages}
                              totalItems={filteredChars.length}
                              pageSize={CHARS_GRID_PAGE_SIZE}
                              onPageChange={setCharsPage}
                              itemLabel="estilos"
                            />
                          </div>
                        );
                      })()}
                    </>
                  );
                })()}
              </div>
            )}

            {/* SUB-SECTION 2: MARCOS DE GALERÍA */}
            {cuadrosSection === "frames" && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
                  <div>
                    <h3 className="font-serif text-xl font-semibold text-stone-900">
                      Marcos de Cuadros y Bastidores
                    </h3>
                    <p className="text-xs text-stone-500">
                      Gestiona los marcos disponibles, su color de
                      previsualización en vivo y su precio adicional en Soles
                      (S/).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Tabla compartida · Aplica a los 4 formatos
                    </span>
                    <button
                      type="button"
                      disabled={isSavingCuadros}
                      onClick={openCreateFrameModal}
                      className="px-4 py-2.5 rounded-full bg-terracotta-500 hover:bg-terracotta-600 text-white text-xs font-semibold shadow-soft flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Nuevo Marco</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
                  {(wallArtConfig.frames || []).map((frame, frameIdx) => {
                    const isActive = frame.isAvailable !== false;
                    const frameImgs = getNormalizedFrameImages(frame);
                    const primaryImg = frameImgs[0] || null;
                    return (
                      <div
                        key={`frame-${frame.id}-${frameIdx}`}
                        className={`bg-white border rounded-3xl p-5 shadow-soft flex flex-col justify-between gap-4 ${
                          isActive
                            ? "border-cream-200"
                            : "border-stone-200 opacity-65"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3.5 min-w-0">
                            {primaryImg ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewCharacterImage({
                                    url: primaryImg,
                                    title: frame.name,
                                    subtitle: frame.description,
                                  })
                                }
                                title="Ver imagen completa del marco"
                                className="group/fthumb relative w-14 h-14 rounded-2xl border-2 border-stone-200 flex-shrink-0 overflow-hidden bg-cream-50 shadow-inner cursor-zoom-in"
                              >
                                <img
                                  src={primaryImg}
                                  alt={frame.name}
                                  className="w-full h-full object-cover group-hover/fthumb:scale-105 transition-transform"
                                />
                                <span
                                  className="absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full border border-white shadow-xs"
                                  style={{ backgroundColor: frame.colorHex }}
                                  title={`Color Hex: ${frame.colorHex}`}
                                />
                                <span className="absolute inset-0 bg-stone-950/0 group-hover/fthumb:bg-stone-950/35 transition-colors flex items-center justify-center">
                                  <Maximize2 className="w-3.5 h-3.5 text-white opacity-0 group-hover/fthumb:opacity-100 transition-opacity" />
                                </span>
                              </button>
                            ) : (
                              <div
                                className="w-14 h-14 rounded-2xl border-2 border-stone-200 flex-shrink-0 shadow-inner"
                                style={{ backgroundColor: frame.colorHex }}
                                title={`Color Hex: ${frame.colorHex}`}
                              />
                            )}
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2">
                                <h4 className="font-bold text-sm text-stone-900 truncate">
                                  {frame.name}
                                </h4>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                    isActive
                                      ? "bg-sage-100 text-sage-800"
                                      : "bg-stone-200 text-stone-600"
                                  }`}
                                >
                                  {isActive ? "Activo" : "Oculto"}
                                </span>
                              </div>
                              <p className="text-xs text-stone-500">
                                {frame.description}
                              </p>
                              <p className="text-[11px] font-mono text-stone-400">
                                ID: {frame.id} · Color: {frame.colorHex}
                              </p>
                            </div>
                          </div>

                          <span className="px-3 py-1 rounded-full bg-terracotta-50 text-terracotta-700 border border-terracotta-200 text-xs font-bold whitespace-nowrap">
                            {frame.priceModifierPen === 0
                              ? "Incluido (S/ 0)"
                              : `+ S/ ${frame.priceModifierPen}`}
                          </span>
                        </div>

                        {/* Galería de Imágenes del Marco (Subir, Modificar, Ver y Eliminar) */}
                        <div className="bg-cream-50/70 border border-cream-200/80 rounded-2xl p-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-stone-700 flex items-center gap-1.5">
                              <ImageIcon className="w-3.5 h-3.5 text-terracotta-600" />
                              <span>
                                Imágenes del marco ({frameImgs.length})
                              </span>
                            </span>
                            <label className="px-2.5 py-1 rounded-full bg-white hover:bg-cream-100 border border-cream-200 text-[11px] font-semibold text-stone-800 cursor-pointer flex items-center gap-1 shadow-2xs transition-colors">
                              <Upload className="w-3 h-3 text-terracotta-600" />
                              <span>Subir imagen</span>
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                disabled={isSavingCuadros}
                                onChange={(e) => {
                                  handleDirectUploadFrameImages(
                                    frame,
                                    e.target.files,
                                  );
                                  e.target.value = "";
                                }}
                                className="hidden"
                              />
                            </label>
                          </div>

                          {frameImgs.length > 0 ? (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              {frameImgs.map((imgUrl, imgIdx) => (
                                <div
                                  key={`${frame.id}-img-${imgIdx}`}
                                  className="group/cardimg relative rounded-xl border border-cream-200 bg-white p-1.5 flex flex-col gap-1.5 shadow-2xs"
                                >
                                  <div className="relative aspect-[4/3] w-full rounded-lg overflow-hidden bg-cream-100">
                                    <img
                                      src={imgUrl}
                                      alt={`${frame.name} ${imgIdx + 1}`}
                                      className="w-full h-full object-cover"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewCharacterImage({
                                          url: imgUrl,
                                          title: `${frame.name} (Imagen ${imgIdx + 1})`,
                                          subtitle: frame.description,
                                        })
                                      }
                                      title="Ver imagen completa"
                                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-stone-900/75 hover:bg-stone-900 text-white flex items-center justify-center shadow-xs transition-colors"
                                    >
                                      <Maximize2 className="w-3 h-3" />
                                    </button>
                                    {imgIdx === 0 && (
                                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-stone-900/75 text-white text-[9px] font-bold uppercase">
                                        Principal
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center justify-between gap-1 text-[10px]">
                                    <label className="flex-1 py-1 px-1.5 rounded-lg bg-cream-100 hover:bg-cream-200 text-stone-700 font-semibold cursor-pointer text-center truncate transition-colors">
                                      Modificar
                                      <input
                                        type="file"
                                        accept="image/*"
                                        disabled={isSavingCuadros}
                                        onChange={(e) => {
                                          handleDirectReplaceFrameImage(
                                            frame,
                                            imgIdx,
                                            e.target.files?.[0] || null,
                                          );
                                          e.target.value = "";
                                        }}
                                        className="hidden"
                                      />
                                    </label>
                                    <button
                                      type="button"
                                      disabled={isSavingCuadros}
                                      onClick={() =>
                                        handleDirectRemoveFrameImage(
                                          frame,
                                          imgIdx,
                                        )
                                      }
                                      title="Eliminar imagen"
                                      className="py-1 px-2 rounded-lg text-rose-600 hover:bg-rose-50 font-semibold flex items-center justify-center transition-colors"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[11px] text-stone-400 italic">
                              Sin imágenes cargadas. Sube una o más fotos de
                              referencia del marco o bastidor.
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-cream-100 text-xs">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isSavingCuadros}
                              onClick={() => openEditFrameModal(frame)}
                              className="px-3.5 py-1.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white font-semibold flex items-center gap-1.5"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Editar Marco</span>
                            </button>

                            <button
                              type="button"
                              disabled={isSavingCuadros}
                              onClick={() =>
                                handleToggleFrameAvailability(frame.id)
                              }
                              className="px-3.5 py-1.5 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 font-semibold"
                            >
                              {isActive ? "Ocultar" : "Activar"}
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={isSavingCuadros}
                            onClick={() =>
                              handleDeleteFrame(frame.id, frame.name)
                            }
                            className="px-3 py-1.5 rounded-full text-rose-600 hover:bg-rose-50 font-semibold flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Eliminar</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* SUB-SECTION 3: MEDIDAS Y PRECIOS 300 DPI */}
            {cuadrosSection === "sizes" && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
                  <div>
                    <h3 className="font-serif text-xl font-semibold text-stone-900">
                      Medidas y Precios de Imprenta (300 DPI)
                    </h3>
                    <p className="text-xs text-stone-500">
                      Configura las dimensiones en centímetros, resolución en
                      píxeles y precios base de los cuadros personalizados.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      {isFotolienzoTab
                        ? "Medidas compartidas · Ajuste Fotolienzo (-S/ 30)"
                        : "Tabla maestra 300 DPI · Base para todos los Cuadros"}
                    </span>
                    <button
                      type="button"
                      disabled={isSavingCuadros}
                      onClick={openCreateSizeModal}
                      className="px-4 py-2.5 rounded-full bg-terracotta-500 hover:bg-terracotta-600 text-white text-xs font-semibold shadow-soft flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Nueva Medida 300 DPI</span>
                    </button>
                  </div>
                </div>

                {/* Acceso rápido al módulo centralizado de Cupones y Descuentos Promocionales */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 rounded-2xl bg-white border border-cream-200 shadow-2xs text-xs">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Tag className="w-3.5 h-3.5 text-primary shrink-0" />
                    {isPricingDiscountActive(wallArtConfig.pricingDiscount) ? (
                      <>
                        <span className="font-semibold text-stone-800">
                          Descuento promocional activo:
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200 text-[10px] font-bold">
                          {wallArtConfig.pricingDiscount?.type === "percentage"
                            ? `-${wallArtConfig.pricingDiscount.value}%`
                            : `-S/ ${Number(wallArtConfig.pricingDiscount?.value || 0).toFixed(2)}`}
                          {wallArtConfig.pricingDiscount?.label
                            ? ` · ${wallArtConfig.pricingDiscount.label}`
                            : ""}
                        </span>
                      </>
                    ) : (
                      <span className="text-stone-600">
                        Sin descuento promocional activo para este formato.
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("coupons");
                      setCouponsSubTab("discounts");
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cream-100 hover:bg-primary text-primary hover:text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                  >
                    <span>Gestionar en Cupones y Promos</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
                  {(wallArtConfig.sizes || []).map((preset, presetIdx) => {
                    const isActive = preset.isAvailable !== false;
                    const resolvedPrice = resolveSizePricing(
                      preset,
                      wallArtConfig.pricingDiscount,
                    );
                    return (
                      <div
                        key={`size-${preset.id}-${presetIdx}`}
                        className={`bg-white border rounded-3xl p-5 shadow-soft flex flex-col justify-between gap-4 ${
                          isActive
                            ? resolvedPrice.isPromoApplied
                              ? "border-emerald-200 ring-1 ring-emerald-100"
                              : "border-cream-200"
                            : "border-stone-200 opacity-65"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-serif text-lg font-bold text-stone-900">
                                {preset.cmDimensions} ({preset.inchDimensions})
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                  isActive
                                    ? "bg-sage-100 text-sage-800"
                                    : "bg-stone-200 text-stone-600"
                                }`}
                              >
                                {isActive ? "Activo" : "Oculto"}
                              </span>
                              {isActive && resolvedPrice.isPromoApplied && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-200">
                                  {resolvedPrice.promoBadgeLabel}
                                  {resolvedPrice.promoCampaignLabel
                                    ? ` · ${resolvedPrice.promoCampaignLabel}`
                                    : ""}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-stone-500">
                              {preset.recommendedUse}
                            </p>
                            <p className="text-[11px] font-mono text-stone-500">
                              {preset.baseWidthPx} × {preset.baseHeightPx} px ·{" "}
                              {preset.dpi} DPI ({preset.inchDimensions})
                            </p>
                          </div>

                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span
                              className={`px-3.5 py-1.5 rounded-full text-white text-xs font-bold whitespace-nowrap ${
                                isActive && resolvedPrice.isPromoApplied
                                  ? "bg-[#1A3C34]"
                                  : "bg-stone-900"
                              }`}
                            >
                              S/{" "}
                              {(isActive && resolvedPrice.isPromoApplied
                                ? resolvedPrice.finalPricePen
                                : preset.pricePen
                              ).toFixed(2)}
                            </span>
                            {isActive && resolvedPrice.isPromoApplied ? (
                              <div className="flex items-center gap-1.5 text-[10px] whitespace-nowrap">
                                <span className="text-stone-400 line-through">
                                  Base S/ {preset.pricePen.toFixed(2)}
                                </span>
                                <span className="text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                  -S/ {resolvedPrice.promoDiscountPen.toFixed(2)}
                                </span>
                              </div>
                            ) : (
                              preset.compareAtPricePen &&
                              preset.compareAtPricePen > preset.pricePen && (
                                <div className="flex items-center gap-1.5 text-[10px] whitespace-nowrap">
                                  <span className="text-stone-400 line-through">
                                    Antes S/ {preset.compareAtPricePen.toFixed(2)}
                                  </span>
                                  <span className="text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                    Ahorras S/{" "}
                                    {(
                                      preset.compareAtPricePen - preset.pricePen
                                    ).toFixed(2)}
                                  </span>
                                </div>
                              )
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-cream-100 text-xs">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isSavingCuadros}
                              onClick={() => openEditSizeModal(preset)}
                              className="px-3.5 py-1.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white font-semibold flex items-center gap-1.5"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Editar Medida / Precio</span>
                            </button>

                            <button
                              type="button"
                              disabled={isSavingCuadros}
                              onClick={() =>
                                handleToggleSizeAvailability(preset.id)
                              }
                              className="px-3.5 py-1.5 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 font-semibold"
                            >
                              {isActive ? "Ocultar" : "Activar"}
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={isSavingCuadros}
                            onClick={() =>
                              handleDeleteSize(
                                preset.id,
                                `${preset.tier} (${preset.cmDimensions})`,
                              )
                            }
                            className="px-3 py-1.5 rounded-full text-rose-600 hover:bg-rose-50 font-semibold flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Eliminar</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* SUB-SECTION 4: ACABADOS DE LIENZO */}
            {cuadrosSection === "finishes" && (
              <div className="bg-white border border-cream-200 rounded-3xl p-6 sm:p-8 shadow-soft space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-xl font-semibold text-stone-900">
                      Acabados del Borde para Enmarcar
                    </h3>
                    <p className="text-xs text-stone-500">
                      Personaliza el nombre, descripción y recargo opcional en
                      Soles para los modos Lienzo Completo y Con Paspartú.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Tabla compartida · Aplica a los 4 formatos
                    </span>
                    <button
                      type="button"
                      disabled={isSavingCuadros}
                      onClick={() =>
                        persistWallArtConfig(
                          wallArtConfig,
                          "Acabados de lienzo guardados para todos los productos.",
                        )
                      }
                      className="px-5 py-2.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold shadow-soft flex items-center gap-1.5 cursor-pointer"
                    >
                      {isSavingCuadros ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5 text-terracotta-400" />
                      )}
                      <span>Guardar Acabados</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {(wallArtConfig.finishes || []).map((fin, finIdx) => (
                    <div
                      key={`finish-${fin.id}-${finIdx}`}
                      className="p-5 rounded-2xl bg-cream-50 border border-cream-200 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] text-stone-500">
                          ID: {fin.id}
                        </span>
                        <label className="inline-flex items-center gap-1.5 font-semibold text-stone-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={fin.isAvailable !== false}
                            onChange={(e) =>
                              handleUpdateFinishField(fin.id, {
                                isAvailable: e.target.checked,
                              })
                            }
                            className="rounded border-stone-300 text-terracotta-500 focus:ring-terracotta-500"
                          />
                          <span>Disponible</span>
                        </label>
                      </div>

                      <div className="space-y-1">
                        <label className="font-semibold text-stone-800 block">
                          Nombre del Acabado
                        </label>
                        <input
                          type="text"
                          value={fin.name}
                          onChange={(e) =>
                            handleUpdateFinishField(fin.id, {
                              name: e.target.value,
                            })
                          }
                          className="w-full px-3.5 py-2 rounded-xl bg-white border border-cream-200"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-semibold text-stone-800 block">
                          Descripción
                        </label>
                        <input
                          type="text"
                          value={fin.description}
                          onChange={(e) =>
                            handleUpdateFinishField(fin.id, {
                              description: e.target.value,
                            })
                          }
                          className="w-full px-3.5 py-2 rounded-xl bg-white border border-cream-200"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-semibold text-stone-800 block">
                          Precio Adicional (S/)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={fin.priceModifierPen}
                          onChange={(e) =>
                            handleUpdateFinishField(fin.id, {
                              priceModifierPen: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3.5 py-2 rounded-xl bg-white border border-cream-200"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* MODAL: CREAR / EDITAR PERSONAJE IA */}
            {showCharacterModal && (
              <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
                <div className="bg-white border border-cream-200 rounded-3xl max-w-3xl w-full p-6 sm:p-8 shadow-hover space-y-5 my-auto max-h-[92vh] overflow-y-auto">
                  <div className="flex items-center justify-between pb-3 border-b border-cream-200">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-terracotta-600 block">
                        Colección Cuadros Personalizados · Asistente IA
                      </span>
                      <h3 className="font-serif text-2xl font-semibold text-stone-900">
                        {editingCharacterId
                          ? "Editar Personaje / Escena IA"
                          : "Nuevo Personaje / Escena IA"}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCharacterModal(false)}
                      className="w-8 h-8 rounded-full bg-cream-100 hover:bg-cream-200 flex items-center justify-center text-stone-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form
                    noValidate
                    onSubmit={handleSaveCharacterForm}
                    className="space-y-5 text-xs"
                  >
                    {/* PASO 1 PRINCIPAL: SUBIR IMAGEN DEL PERSONAJE */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="font-semibold text-stone-900 block text-sm">
                          1. Imagen de Referencia / Vestuario
                        </label>
                        <span className="text-[11px] text-terracotta-600 font-medium">
                          Paso obligatorio
                        </span>
                      </div>

                      {!charForm.characterImageUrl ? (
                        <div
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (e.dataTransfer.files?.[0]) {
                              const file = e.dataTransfer.files[0];
                              handleImageFileToDataUrl(file, (dataUrl) => {
                                applyUploadedReferenceImage(dataUrl);
                                handleAnalyzeCharacterImage(dataUrl, file.name);
                              });
                            }
                          }}
                          className="border-2 border-dashed border-terracotta-300 hover:border-terracotta-500 rounded-2xl p-6 sm:p-8 bg-amber-50/30 text-center transition-colors flex flex-col items-center justify-center gap-3 cursor-pointer"
                        >
                          <div className="w-12 h-12 rounded-full bg-terracotta-100 text-terracotta-600 flex items-center justify-center">
                            <Upload className="w-6 h-6" />
                          </div>
                          <div className="space-y-1">
                            <p className="font-semibold text-stone-800 text-sm">
                              Arrastra la imagen del personaje aquí o haz clic
                              para seleccionarla
                            </p>
                            <p className="text-stone-500 text-xs">
                              Formatos JPG, PNG o WEBP de alta resolución.
                            </p>
                          </div>

                          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-medium border border-amber-200">
                            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                            <span>
                              Modelo IA: Analiza vestuario, época y temática
                              para autocompletar todo a costo $0
                            </span>
                          </div>

                          <label className="mt-1 px-4 py-2 rounded-full bg-stone-900 hover:bg-stone-800 text-white font-semibold text-xs cursor-pointer shadow-soft inline-flex items-center gap-1.5">
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span>Subir Imagen de Referencia</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                if (e.target.files?.[0]) {
                                  const file = e.target.files[0];
                                  handleImageFileToDataUrl(file, (dataUrl) => {
                                    applyUploadedReferenceImage(dataUrl);
                                    handleAnalyzeCharacterImage(
                                      dataUrl,
                                      file.name,
                                    );
                                  });
                                }
                                e.target.value = "";
                              }}
                              className="hidden"
                            />
                          </label>
                        </div>
                      ) : (
                        <div className="p-4 rounded-2xl bg-cream-50 border border-cream-200 flex flex-col sm:flex-row items-center gap-4">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewCharacterImage({
                                url: charForm.characterImageUrl,
                                title:
                                  charForm.name ||
                                  "Imagen de Referencia / Vestuario",
                                subtitle:
                                  charForm.characterTitle || charForm.universe,
                              })
                            }
                            title="Haz clic para ver la imagen en su tamaño completo"
                            className="group/preview relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border border-cream-200 shadow-soft bg-white shrink-0 cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-terracotta-500"
                          >
                            <img
                              src={charForm.characterImageUrl}
                              alt="Vestuario de referencia"
                              className="w-full h-full object-cover object-top group-hover/preview:scale-105 transition-transform duration-300"
                            />
                            <div className="absolute inset-0 bg-black/0 group-hover/preview:bg-black/45 transition-colors flex flex-col items-center justify-center gap-1">
                              <Maximize2 className="w-5 h-5 text-white opacity-0 group-hover/preview:opacity-100 transition-opacity drop-shadow" />
                              <span className="text-[9px] font-bold text-white opacity-0 group-hover/preview:opacity-100 transition-opacity">
                                Ver completa
                              </span>
                            </div>
                          </button>

                          <div className="flex-1 space-y-2.5 w-full text-left">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="font-semibold text-stone-900 block text-xs">
                                  Vestuario guía cargado (uso exclusivo para IA)
                                </span>
                                <span className="text-[11px] text-stone-500">
                                  La IA usa esta imagen como referencia al generar retratos. Las imágenes visibles en tienda se gestionan en Variantes abajo.
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewCharacterImage({
                                      url: charForm.characterImageUrl,
                                      title:
                                        charForm.name ||
                                        "Imagen de Referencia / Vestuario",
                                      subtitle:
                                        charForm.characterTitle ||
                                        charForm.universe,
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-full bg-white hover:bg-cream-100 text-stone-800 font-semibold text-[11px] flex items-center gap-1.5 border border-cream-200 shadow-2xs transition-colors"
                                >
                                  <Maximize2 className="w-3.5 h-3.5 text-terracotta-600" />
                                  <span>Ver completa</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isAnalyzingCharacter}
                                  onClick={() =>
                                    handleAnalyzeCharacterImage(
                                      charForm.characterImageUrl,
                                      charForm.name || "personaje.jpg",
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold text-[11px] flex items-center gap-1.5 border border-amber-200"
                                >
                                  {isAnalyzingCharacter ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                                  )}
                                  <span>Re-analizar con IA ($0)</span>
                                </button>

                                <label className="px-3 py-1.5 rounded-full bg-white hover:bg-cream-100 text-stone-700 font-semibold text-[11px] flex items-center gap-1.5 border border-cream-200 cursor-pointer">
                                  <ImagePlus className="w-3.5 h-3.5" />
                                  <span>Cambiar</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => {
                                      if (e.target.files?.[0]) {
                                        const file = e.target.files[0];
                                        handleImageFileToDataUrl(
                                          file,
                                          (dataUrl) => {
                                            applyUploadedReferenceImage(dataUrl);
                                            handleAnalyzeCharacterImage(
                                              dataUrl,
                                              file.name,
                                            );
                                          },
                                        );
                                      }
                                      e.target.value = "";
                                    }}
                                    className="hidden"
                                  />
                                </label>

                                {(() => {
                                  const refVariants = parseCharacterVariantUrls(
                                    charForm.lifestylePreviewUrl,
                                    charForm.variantPreviewUrls,
                                  );
                                  const isRefInVariants = refVariants.includes(
                                    charForm.characterImageUrl,
                                  );
                                  const isFull =
                                    refVariants.length >= MAX_CHARACTER_VARIANTS;

                                  if (isRefInVariants) {
                                    return (
                                      <span
                                        title="La imagen de referencia ya está incluida en variantes"
                                        className="px-3 py-1.5 rounded-full bg-primary/10 text-primary font-semibold text-[11px] inline-flex items-center gap-1.5 border border-primary/20 select-none"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>En variantes</span>
                                      </span>
                                    );
                                  }

                                  return (
                                    <button
                                      type="button"
                                      disabled={isFull}
                                      onClick={() => {
                                        if (!charForm.characterImageUrl) return;
                                        setCharForm((prev) => {
                                          const prevList =
                                            parseCharacterVariantUrls(
                                              prev.lifestylePreviewUrl,
                                              prev.variantPreviewUrls,
                                            );
                                          const { urls } =
                                            appendVariantImageToEnd(
                                              prevList,
                                              prev.characterImageUrl,
                                            );
                                          return {
                                            ...prev,
                                            lifestylePreviewUrl: urls[0] || "",
                                            variantPreviewUrls: urls,
                                          };
                                        });
                                        showToast(
                                          "success",
                                          "Imagen de referencia agregada a variantes.",
                                        );
                                      }}
                                      title={
                                        isFull
                                          ? `Límite de ${MAX_CHARACTER_VARIANTS} variantes alcanzado`
                                          : "Agregar la imagen guía del personaje a las variantes visibles"
                                      }
                                      className="px-3 py-1.5 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-45 text-white font-semibold text-[11px] inline-flex items-center gap-1.5 border border-primary shadow-2xs transition-colors cursor-pointer disabled:cursor-not-allowed"
                                    >
                                      <Plus className="w-3.5 h-3.5 text-[#F5C451]" />
                                      <span>Agregar a variantes</span>
                                    </button>
                                  );
                                })()}
                              </div>
                            </div>

                            {/* Estado del análisis IA */}
                            {isAnalyzingCharacter && (
                              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                                <Loader2 className="w-4 h-4 text-amber-600 animate-spin shrink-0" />
                                <span>
                                  Analizando fisonomía y temática del vestuario
                                  con IA (Costo $0)...
                                </span>
                              </div>
                            )}

                            {analysisSuccessMsg && !isAnalyzingCharacter && (
                              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-sage-50 border border-sage-200 text-sage-800 text-xs">
                                <CheckCircle2 className="w-4 h-4 text-sage-600 shrink-0" />
                                <span>{analysisSuccessMsg}</span>
                              </div>
                            )}

                            {analysisErrorMsg && !isAnalyzingCharacter && (
                              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                                <span>{analysisErrorMsg}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* PASO 2: MEJORES VARIANTES DEL PERSONAJE (HASTA 10 IMÁGENES EN GALERÍA / HOVER) */}
                    {(() => {
                      const currentVariants = parseCharacterVariantUrls(
                        charForm.lifestylePreviewUrl,
                        charForm.variantPreviewUrls,
                      );
                      const remainingSlots = Math.max(
                        0,
                        MAX_CHARACTER_VARIANTS - currentVariants.length,
                      );

                      const handleAddVariantFiles = async (
                        files: FileList | null,
                      ) => {
                        if (!files || files.length === 0) return;
                        if (remainingSlots <= 0) {
                          showToast(
                            "error",
                            `Solo puedes subir hasta ${MAX_CHARACTER_VARIANTS} variantes por personaje.`,
                          );
                          return;
                        }
                        const selectedFiles = Array.from(files).slice(
                          0,
                          remainingSlots,
                        );
                        if (files.length > remainingSlots) {
                          showToast(
                            "error",
                            `Límite de ${MAX_CHARACTER_VARIANTS} imágenes alcanzado. Se prepararon las primeras ${remainingSlots} para recortar.`,
                          );
                        }
                        const dataUrls = await Promise.all(
                          selectedFiles.map(
                            (file) =>
                              new Promise<string | null>((resolve) => {
                                const reader = new FileReader();
                                reader.onload = (ev) =>
                                  resolve(
                                    typeof ev.target?.result === "string"
                                      ? ev.target.result
                                      : null,
                                  );
                                reader.onerror = () => resolve(null);
                                reader.readAsDataURL(file);
                              }),
                          ),
                        );
                        const validQueue = dataUrls.filter(
                          (u): u is string => Boolean(u),
                        );
                        if (validQueue.length > 0) {
                          setVariantCropSession({
                            mode: "append",
                            queue: validQueue,
                            currentIndex: 0,
                          });
                        }
                      };

                      const handleRemoveVariantAt = (idxToRemove: number) => {
                        if (currentVariants.length <= 1) {
                          showToast(
                            "error",
                            "Siempre debe haber al menos 1 imagen en Variantes para mostrar en la tienda. Agrega otra antes de quitar esta.",
                          );
                          return;
                        }
                        setCharForm((prev) => {
                          const prevList = parseCharacterVariantUrls(
                            prev.lifestylePreviewUrl,
                            prev.variantPreviewUrls,
                          );
                          if (prevList.length <= 1) return prev;
                          const nextList = prevList.filter(
                            (_, idx) => idx !== idxToRemove,
                          );
                          return {
                            ...prev,
                            lifestylePreviewUrl: nextList[0] || "",
                            variantPreviewUrls: nextList,
                          };
                        });
                      };

                      const handleReorderVariant = (
                        fromIdx: number,
                        toIdx: number,
                      ) => {
                        if (fromIdx === toIdx) return;
                        setCharForm((prev) => {
                          const prevList = parseCharacterVariantUrls(
                            prev.lifestylePreviewUrl,
                            prev.variantPreviewUrls,
                          );
                          const nextList = reorderCharacterVariants(
                            prevList,
                            fromIdx,
                            toIdx,
                          );
                          return {
                            ...prev,
                            lifestylePreviewUrl: nextList[0] || "",
                            variantPreviewUrls: nextList,
                          };
                        });
                      };

                      const handlePromoteVariant = (idx: number) => {
                        if (idx <= 0) return;
                        setCharForm((prev) => {
                          const prevList = parseCharacterVariantUrls(
                            prev.lifestylePreviewUrl,
                            prev.variantPreviewUrls,
                          );
                          const nextList = promoteVariantToPrimary(
                            prevList,
                            idx,
                          );
                          return {
                            ...prev,
                            lifestylePreviewUrl: nextList[0] || "",
                            variantPreviewUrls: nextList,
                          };
                        });
                      };

                      return (
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="text-xs font-bold text-stone-800 flex flex-wrap items-center gap-1.5">
                              <span>2. Mejores Variantes del Personaje</span>
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                                1:1 Cuadrado (1120×1120) · #1 Principal · Drag & Drop
                              </span>
                            </label>
                            <span
                              className={`text-[11px] font-semibold tabular-nums ${
                                currentVariants.length === 0
                                  ? "text-red-600"
                                  : "text-stone-500"
                              }`}
                            >
                              {currentVariants.length} / {MAX_CHARACTER_VARIANTS}{" "}
                              <span className="font-normal text-[10px]">
                                (mín. 1 obligatoria)
                              </span>
                            </span>
                          </div>

                          {currentVariants.length === 0 ? (
                            <label className="flex items-center gap-3.5 p-3.5 rounded-2xl border border-dashed border-cream-300 bg-cream-50/40 hover:bg-cream-50 hover:border-primary/50 transition-all cursor-pointer">
                              <div className="w-11 h-11 rounded-xl bg-white border border-cream-200 flex items-center justify-center shrink-0 text-primary">
                                <ImagePlus className="w-5 h-5" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <span className="text-xs font-bold text-stone-800 block">
                                  Subir mejores variantes de este personaje
                                </span>
                                <span className="text-[11px] text-stone-500 block mt-0.5">
                                  Hasta {MAX_CHARACTER_VARIANTS} fotos. Al subir la imagen del
                                  personaje arriba también se guarda aquí automáticamente. La #1
                                  será la Principal en el carrusel de la Home page.
                                </span>
                              </div>
                              <span className="px-3 py-1.5 rounded-full bg-white border border-cream-200 text-[11px] font-semibold text-stone-700 shrink-0">
                                Subir imágenes
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                onChange={(e) => {
                                  handleAddVariantFiles(e.target.files);
                                  e.target.value = "";
                                }}
                                className="hidden"
                              />
                            </label>
                          ) : (
                            <div className="p-3 rounded-2xl border border-cream-200 bg-cream-50/50 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-[11px] text-stone-500">
                                  Arrastra para ordenar, recorta en formato cuadrado (<strong className="text-stone-700">1:1 · 1120×1120</strong>) o haz clic en una foto para ver su preview. La <strong className="text-primary">#1 Principal</strong> aparece primero en la Home page.
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  {remainingSlots > 0 && (
                                    <label className="px-2.5 py-1 rounded-full bg-white hover:bg-cream-100 text-primary font-semibold text-[11px] inline-flex items-center gap-1.5 border border-primary/25 cursor-pointer shrink-0">
                                      <ImagePlus className="w-3.5 h-3.5" />
                                      <span>Agregar ({remainingSlots} disp.)</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        multiple
                                        onChange={(e) => {
                                          handleAddVariantFiles(e.target.files);
                                          e.target.value = "";
                                        }}
                                        className="hidden"
                                      />
                                    </label>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-2">
                                {currentVariants.map((variantUrl, idx) => {
                                  const isPrimary = idx === 0;
                                  const isDraggingVar = draggedVariantIdx === idx;
                                  const isDragTargetVar =
                                    dragOverVariantIdx === idx &&
                                    draggedVariantIdx !== null &&
                                    draggedVariantIdx !== idx;
                                  const openVariantPreview = () =>
                                    setPreviewCharacterImage({
                                      url: variantUrl,
                                      title: charForm.name || "Estilo",
                                      subtitle:
                                        "Preview de variantes (orden ascendente en Home page)",
                                      gallery: currentVariants.map((u, i) => ({
                                        url: u,
                                        label:
                                          i === 0
                                            ? "Principal · #1"
                                            : `Variante #${i + 1}`,
                                      })),
                                      activeIndex: idx,
                                    });
                                  return (
                                    <div
                                      key={`${variantUrl.slice(0, 48)}-${idx}`}
                                      draggable={currentVariants.length > 1}
                                      onDragStart={(e) => {
                                        setDraggedVariantIdx(idx);
                                        e.dataTransfer.effectAllowed = "move";
                                        e.dataTransfer.setData(
                                          "text/plain",
                                          String(idx),
                                        );
                                      }}
                                      onDragOver={(e) => {
                                        if (draggedVariantIdx === null) return;
                                        e.preventDefault();
                                        e.dataTransfer.dropEffect = "move";
                                        if (dragOverVariantIdx !== idx) {
                                          setDragOverVariantIdx(idx);
                                        }
                                      }}
                                      onDragLeave={() => {
                                        if (dragOverVariantIdx === idx) {
                                          setDragOverVariantIdx(null);
                                        }
                                      }}
                                      onDrop={(e) => {
                                        e.preventDefault();
                                        if (
                                          draggedVariantIdx !== null &&
                                          draggedVariantIdx !== idx
                                        ) {
                                          handleReorderVariant(
                                            draggedVariantIdx,
                                            idx,
                                          );
                                        }
                                        setDraggedVariantIdx(null);
                                        setDragOverVariantIdx(null);
                                      }}
                                      onDragEnd={() => {
                                        setDraggedVariantIdx(null);
                                        setDragOverVariantIdx(null);
                                      }}
                                      className={`group/var w-[116px] sm:w-[126px] shrink-0 flex flex-col rounded-xl overflow-hidden border bg-white shadow-2xs transition-all ${
                                        currentVariants.length > 1
                                          ? "cursor-grab active:cursor-grabbing"
                                          : ""
                                      } ${
                                        isDragTargetVar
                                          ? "border-terracotta-500 ring-2 ring-terracotta-500/40 scale-[1.03]"
                                          : isDraggingVar
                                            ? "opacity-45 scale-95 border-dashed border-stone-400"
                                            : isPrimary
                                              ? "border-primary ring-2 ring-primary/20"
                                              : "border-cream-200 hover:border-cream-300"
                                      }`}
                                    >
                                      <div className="relative aspect-square w-full overflow-hidden bg-cream-100">
                                        <button
                                          type="button"
                                          onClick={openVariantPreview}
                                          title="Ver preview completa"
                                          className="block w-full h-full cursor-zoom-in focus:outline-none"
                                        >
                                          <img
                                            src={variantUrl}
                                            alt={`Variante ${idx + 1} de ${charForm.name || "personaje"}`}
                                            draggable={false}
                                            className="w-full h-full object-cover object-top select-none group-hover/var:scale-105 transition-transform duration-300"
                                          />
                                          <span className="absolute inset-0 bg-black/0 group-hover/var:bg-black/35 transition-colors flex flex-col items-center justify-center gap-0.5 pointer-events-none">
                                            <Eye className="w-4 h-4 text-white opacity-0 group-hover/var:opacity-100 transition-opacity drop-shadow" />
                                            <span className="text-[9px] font-bold text-white opacity-0 group-hover/var:opacity-100 transition-opacity drop-shadow">
                                              Preview
                                            </span>
                                          </span>
                                        </button>

                                        <span
                                          className={`pointer-events-none absolute top-1 left-1 px-1.5 py-0.5 rounded-full text-[8.5px] font-bold leading-none inline-flex items-center gap-0.5 shadow-xs ${
                                            isPrimary
                                              ? "bg-primary text-[#F5C451] border border-[#F5C451]/60"
                                              : "bg-black/65 text-white"
                                          }`}
                                        >
                                          {isPrimary && (
                                            <Crown className="w-2.5 h-2.5 shrink-0" />
                                          )}
                                          <span>
                                            {isPrimary
                                              ? "Principal"
                                              : `#${idx + 1}`}
                                          </span>
                                        </span>

                                        {currentVariants.length > 1 && (
                                          <span
                                            title="Arrastra para reordenar"
                                            className="absolute top-1 right-1 w-4 h-4 rounded-full bg-black/55 text-white flex items-center justify-center pointer-events-none"
                                          >
                                            <GripVertical className="w-2.5 h-2.5" />
                                          </span>
                                        )}

                                        <div className="absolute inset-x-1 bottom-1 flex items-center justify-between gap-1">
                                          <div className="flex items-center gap-1">
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                openVariantPreview();
                                              }}
                                              title="Ver preview completa"
                                              className="w-5 h-5 rounded-full bg-white/95 hover:bg-white text-stone-800 flex items-center justify-center shadow-xs cursor-pointer"
                                            >
                                              <Maximize2 className="w-2.5 h-2.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setVariantCropSession({
                                                  mode: "replace",
                                                  targetIndex: idx,
                                                  queue: [variantUrl],
                                                  currentIndex: 0,
                                                });
                                              }}
                                              title="Recortar en 1:1 (1120×1120)"
                                              className="w-5 h-5 rounded-full bg-white/95 hover:bg-amber-50 text-primary flex items-center justify-center shadow-xs cursor-pointer"
                                            >
                                              <Crop className="w-2.5 h-2.5" />
                                            </button>
                                          </div>
                                          <button
                                            type="button"
                                            disabled={
                                              currentVariants.length <= 1
                                            }
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleRemoveVariantAt(idx);
                                            }}
                                            title={
                                              currentVariants.length <= 1
                                                ? "Siempre debe quedar al menos 1 variante visible en la tienda"
                                                : "Quitar variante"
                                            }
                                            className={`w-5 h-5 rounded-full flex items-center justify-center shadow-xs transition-colors ${
                                              currentVariants.length <= 1
                                                ? "bg-white/60 text-stone-400 cursor-not-allowed"
                                                : "bg-white/95 hover:bg-red-50 text-red-600 cursor-pointer"
                                            }`}
                                          >
                                            <Trash2 className="w-2.5 h-2.5" />
                                          </button>
                                        </div>
                                      </div>

                                      {/* Barra compacta de orden + acceso rápido Principal */}
                                      <div className="px-1 py-1 bg-white border-t border-cream-200 flex items-center justify-between gap-0.5">
                                        <div className="flex items-center gap-0.5">
                                          <button
                                            type="button"
                                            disabled={idx === 0}
                                            onClick={() =>
                                              handleReorderVariant(idx, idx - 1)
                                            }
                                            title="Mover antes"
                                            aria-label="Mover variante antes"
                                            className="w-4 h-4 rounded border border-cream-200 bg-cream-50 hover:bg-cream-100 text-stone-700 disabled:opacity-30 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                                          >
                                            <ChevronLeft className="w-2.5 h-2.5" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={
                                              idx === currentVariants.length - 1
                                            }
                                            onClick={() =>
                                              handleReorderVariant(idx, idx + 1)
                                            }
                                            title="Mover después"
                                            aria-label="Mover variante después"
                                            className="w-4 h-4 rounded border border-cream-200 bg-cream-50 hover:bg-cream-100 text-stone-700 disabled:opacity-30 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                                          >
                                            <ChevronRight className="w-2.5 h-2.5" />
                                          </button>
                                        </div>

                                        {isPrimary ? (
                                          <span className="text-[8.5px] font-bold text-primary truncate">
                                            #1 Home
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handlePromoteVariant(idx)
                                            }
                                            title="Hacer imagen principal (#1)"
                                            className="px-1.5 py-0.5 rounded-full bg-cream-100 hover:bg-primary text-stone-700 hover:text-white text-[8.5px] font-bold transition-colors cursor-pointer truncate"
                                          >
                                            Principal
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}

                                {remainingSlots > 0 && (
                                  <label className="w-[116px] sm:w-[126px] min-h-[146px] shrink-0 rounded-xl border border-dashed border-cream-300 bg-white/70 hover:bg-white hover:border-primary/50 flex flex-col items-center justify-center gap-1 text-primary cursor-pointer transition-all">
                                    <ImagePlus className="w-4 h-4" />
                                    <span className="text-[10px] font-semibold">
                                      Añadir 1:1
                                    </span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      multiple
                                      onChange={(e) => {
                                        handleAddVariantFiles(e.target.files);
                                        e.target.value = "";
                                      }}
                                      className="hidden"
                                    />
                                  </label>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* PASO 2: CAMPOS ESENCIALES DEL DISEÑO */}
                    <div className="pt-2 border-t border-cream-200 space-y-3.5">
                      <div className="flex items-center justify-between">
                        <label className="font-semibold text-stone-900 block text-sm">
                          3. Datos del Diseño
                        </label>
                        <label className="inline-flex items-center gap-2 font-medium text-stone-700 cursor-pointer text-xs">
                          <input
                            type="checkbox"
                            checked={charForm.isAvailable !== false}
                            onChange={(e) =>
                              setCharForm({
                                ...charForm,
                                isAvailable: e.target.checked,
                              })
                            }
                            className="rounded border-stone-300 text-terracotta-500"
                          />
                          <span>Activo en tienda</span>
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="font-semibold text-stone-800 block">
                            Nombre del Diseño
                          </label>
                          <input
                            type="text"
                            required
                            value={charForm.name}
                            onChange={(e) =>
                              setCharForm({ ...charForm, name: e.target.value })
                            }
                            placeholder="Ej. Sapa Inca Imperial"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 focus:outline-none focus:border-terracotta-500 text-xs"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="font-semibold text-stone-800 block">
                            Colección
                          </label>
                          <select
                            value={(() => {
                              const resolved = inferCharacterCategory({
                                category: charForm.category,
                                slug: charForm.id,
                                name: charForm.name,
                                universe: charForm.universe,
                              });
                              const matched = dynamicCategories.find(
                                (c) =>
                                  c.toLowerCase() === resolved.toLowerCase(),
                              );
                              return matched || dynamicCategories[0] || resolved;
                            })()}
                            onChange={(e) =>
                              setCharForm({
                                ...charForm,
                                category: e.target.value,
                              })
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 focus:outline-none focus:border-terracotta-500 text-xs font-semibold text-stone-800"
                          >
                            {dynamicCategories.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <AdminDesignMetaFields
                      value={charForm}
                      onChange={setCharForm}
                      onOpenTestModal={() => setTestingCharacter(charForm)}
                      portraitCategories={portraitCategories}
                    />

                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-cream-200">
                      <button
                        type="button"
                        disabled={isSavingCuadros}
                        onClick={() => setShowCharacterModal(false)}
                        className="px-4 py-2.5 rounded-full bg-cream-100 hover:bg-cream-200 disabled:opacity-50 text-stone-700 font-semibold cursor-pointer disabled:cursor-not-allowed"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={
                          isSavingCuadros ||
                          !charForm.characterImageUrl ||
                          parseCharacterVariantUrls(
                            charForm.lifestylePreviewUrl,
                            charForm.variantPreviewUrls,
                          ).length === 0
                        }
                        className="px-5 py-2.5 rounded-full bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white font-semibold shadow-soft flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {isSavingCuadros && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>
                          {isSavingCuadros ? "Guardando..." : "Guardar Diseño"}
                        </span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {testingCharacter && (
              <AdminDesignTestModal
                character={testingCharacter}
                onClose={() => setTestingCharacter(null)}
              />
            )}

            {regeneratingCharacter && (
              <AdminRegenerateDesignImageModal
                character={regeneratingCharacter}
                onClose={() => setRegeneratingCharacter(null)}
                onApplied={({ slug, imageUrl, lifestylePreviewUrl }) => {
                  setProducts((prev) =>
                    prev.map((prod) => {
                      const chars = prod.customization_config?.characters;
                      if (!Array.isArray(chars)) return prod;
                      let changed = false;
                      const nextChars = chars.map((ch) => {
                        if (ch.id !== slug) return ch;
                        changed = true;
                        const nextVariants =
                          Array.isArray(ch.variantPreviewUrls) &&
                          ch.variantPreviewUrls.length > 1
                            ? [imageUrl, ...ch.variantPreviewUrls.slice(1)]
                            : [imageUrl];
                        return {
                          ...ch,
                          characterImageUrl: imageUrl,
                          fusionSampleUrl: imageUrl,
                          lifestylePreviewUrl: lifestylePreviewUrl || imageUrl,
                          variantPreviewUrls: nextVariants,
                        };
                      });
                      if (!changed) return prod;
                      return {
                        ...prod,
                        customization_config: {
                          ...prod.customization_config,
                          characters: nextChars,
                        },
                      };
                    }),
                  );
                  showToast(
                    "success",
                    `Imagen renovada y guardada para "${regeneratingCharacter.name}".`,
                  );
                }}
              />
            )}

            {/* VISUALIZADOR DE IMAGEN COMPLETA DEL PERSONAJE / VESTUARIO Y VARIANTES */}
            {previewCharacterImage && (() => {
              const gallery = previewCharacterImage.gallery;
              const hasGallery = Boolean(gallery && gallery.length > 1);
              const activeIdx = Math.min(
                Math.max(0, previewCharacterImage.activeIndex ?? 0),
                gallery ? Math.max(0, gallery.length - 1) : 0,
              );
              const activeItem = gallery?.[activeIdx];
              const activeUrl = activeItem?.url || previewCharacterImage.url;
              const goToGalleryIndex = (nextIdx: number) => {
                if (!gallery || gallery.length === 0) return;
                const wrapped = (nextIdx + gallery.length) % gallery.length;
                setPreviewCharacterImage((prev) =>
                  prev
                    ? {
                        ...prev,
                        activeIndex: wrapped,
                        url: gallery[wrapped].url,
                      }
                    : prev,
                );
              };

              return (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={`Vista completa de ${previewCharacterImage.title}`}
                  onClick={() => setPreviewCharacterImage(null)}
                  className="fixed inset-0 z-[70] bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="relative bg-white border border-cream-200 rounded-3xl max-w-3xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
                  >
                    <div className="flex items-center justify-between px-5 py-3.5 border-b border-cream-200 bg-cream-50">
                      <div className="min-w-0 pr-3">
                        {previewCharacterImage.subtitle && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-terracotta-600 block truncate">
                            {previewCharacterImage.subtitle}
                          </span>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-serif text-base sm:text-lg font-bold text-stone-900 truncate">
                            {previewCharacterImage.title}
                          </h4>
                          {activeItem?.label && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                activeIdx === 0
                                  ? "bg-primary text-[#F5C451]"
                                  : "bg-stone-200 text-stone-700"
                              }`}
                            >
                              {activeItem.label}
                              {gallery && gallery.length > 1
                                ? ` (${activeIdx + 1}/${gallery.length})`
                                : ""}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={activeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-full bg-white hover:bg-cream-100 border border-cream-200 text-stone-700 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-terracotta-600" />
                          <span className="hidden sm:inline">Abrir original</span>
                        </a>

                        <button
                          type="button"
                          onClick={() => setPreviewCharacterImage(null)}
                          aria-label="Cerrar visualizador"
                          className="w-8 h-8 rounded-full bg-cream-100 hover:bg-cream-200 flex items-center justify-center text-stone-700 transition-colors cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="relative p-4 sm:p-6 bg-stone-950/95 flex items-center justify-center overflow-auto min-h-[260px]">
                      {hasGallery && (
                        <button
                          type="button"
                          onClick={() => goToGalleryIndex(activeIdx - 1)}
                          aria-label="Imagen anterior"
                          className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-stone-900 shadow-lg flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                      )}

                      <img
                        src={activeUrl}
                        alt={
                          activeItem?.label
                            ? `${previewCharacterImage.title} - ${activeItem.label}`
                            : previewCharacterImage.title
                        }
                        className="max-h-[65vh] w-auto max-w-full object-contain rounded-2xl shadow-2xl"
                      />

                      {hasGallery && (
                        <button
                          type="button"
                          onClick={() => goToGalleryIndex(activeIdx + 1)}
                          aria-label="Imagen siguiente"
                          className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-stone-900 shadow-lg flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      )}
                    </div>

                    {hasGallery && gallery && (
                      <div className="px-4 py-3 bg-cream-50 border-t border-cream-200 flex items-center gap-2 overflow-x-auto no-scrollbar overscroll-x-contain">
                        {gallery.map((item, thumbIdx) => {
                          const isCurrent = thumbIdx === activeIdx;
                          return (
                            <button
                              key={`${item.url.slice(0, 40)}-${thumbIdx}`}
                              type="button"
                              onClick={() => goToGalleryIndex(thumbIdx)}
                              className={`relative w-12 h-12 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                                isCurrent
                                  ? "border-primary ring-2 ring-primary/25 scale-105"
                                  : "border-cream-200 opacity-70 hover:opacity-100"
                              }`}
                              title={item.label || `Imagen #${thumbIdx + 1}`}
                            >
                              <img
                                src={item.url}
                                alt={item.label || `Miniatura #${thumbIdx + 1}`}
                                className="w-full h-full object-cover object-top"
                              />
                              <span
                                className={`absolute bottom-0.5 inset-x-0.5 text-center rounded text-[8px] font-bold leading-tight ${
                                  thumbIdx === 0
                                    ? "bg-primary/90 text-[#F5C451]"
                                    : "bg-black/65 text-white"
                                }`}
                              >
                                {thumbIdx === 0 ? "#1" : `#${thumbIdx + 1}`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* RECORTADOR CUADRADO 1:1 (1120x1120) PARA VARIANTES */}
            <PetPhotoCropModal
              isOpen={Boolean(variantCropSession)}
              imageUrl={
                variantCropSession
                  ? variantCropSession.queue[variantCropSession.currentIndex] ||
                    null
                  : null
              }
              fixedAspect="square"
              title={
                variantCropSession?.mode === "replace"
                  ? "Recortar variante (1:1)"
                  : "Recortar imagen de variante"
              }
              subtitle="Encuadra la foto en formato cuadrado (1120 × 1120 px)"
              queueLabel={
                variantCropSession && variantCropSession.queue.length > 1
                  ? `Imagen ${variantCropSession.currentIndex + 1} de ${variantCropSession.queue.length}`
                  : null
              }
              applyLabel={
                variantCropSession &&
                variantCropSession.currentIndex <
                  variantCropSession.queue.length - 1
                  ? "Aplicar y siguiente"
                  : "Aplicar recorte"
              }
              onSkip={
                variantCropSession && variantCropSession.queue.length > 1
                  ? () => {
                      setVariantCropSession((prev) => {
                        if (!prev) return null;
                        const nextIdx = prev.currentIndex + 1;
                        return nextIdx < prev.queue.length
                          ? { ...prev, currentIndex: nextIdx }
                          : null;
                      });
                    }
                  : undefined
              }
              onClose={() => setVariantCropSession(null)}
              onApplyCrop={(croppedDataUrl) => {
                if (!variantCropSession) return;
                if (
                  variantCropSession.mode === "replace" &&
                  typeof variantCropSession.targetIndex === "number"
                ) {
                  const targetIdx = variantCropSession.targetIndex;
                  setCharForm((prev) => {
                    const prevList = parseCharacterVariantUrls(
                      prev.lifestylePreviewUrl,
                      prev.variantPreviewUrls,
                    );
                    if (targetIdx < 0 || targetIdx >= prevList.length) {
                      return prev;
                    }
                    const nextList = [...prevList];
                    nextList[targetIdx] = croppedDataUrl;
                    return {
                      ...prev,
                      lifestylePreviewUrl: nextList[0] || "",
                      variantPreviewUrls: nextList,
                    };
                  });
                  setVariantCropSession(null);
                  return;
                }

                setCharForm((prev) => {
                  const prevList = parseCharacterVariantUrls(
                    prev.lifestylePreviewUrl,
                    prev.variantPreviewUrls,
                  );
                  if (prevList.length >= MAX_CHARACTER_VARIANTS) return prev;
                  const nextList = [...prevList, croppedDataUrl].slice(
                    0,
                    MAX_CHARACTER_VARIANTS,
                  );
                  return {
                    ...prev,
                    lifestylePreviewUrl: nextList[0] || "",
                    variantPreviewUrls: nextList,
                  };
                });

                setVariantCropSession((prev) => {
                  if (!prev) return null;
                  const nextIdx = prev.currentIndex + 1;
                  return nextIdx < prev.queue.length
                    ? { ...prev, currentIndex: nextIdx }
                    : null;
                });
              }}
            />

            {/* MODAL: CREAR / EDITAR MARCO DE CUADRO */}
            {showFrameModal && (
              <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
                <div className="bg-white border border-cream-200 rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-hover space-y-5 my-8 max-h-[90vh] overflow-y-auto">
                  <div className="flex items-center justify-between pb-3 border-b border-cream-200">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-terracotta-600 block">
                        Enmarcado de Galería
                      </span>
                      <h3 className="font-serif text-2xl font-semibold text-stone-900">
                        {editingFrameId ? "Editar Marco" : "Nuevo Marco"}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowFrameModal(false)}
                      className="w-8 h-8 rounded-full bg-cream-100 hover:bg-cream-200 flex items-center justify-center text-stone-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form
                    onSubmit={handleSaveFrameForm}
                    className="space-y-4 text-xs"
                  >
                    {/* Imágenes del Marco (Subir, Modificar, Ver, Eliminar) */}
                    <div className="space-y-2.5 bg-cream-50/80 border border-cream-200 rounded-2xl p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <label className="font-semibold text-stone-800 block">
                            Imágenes del Marco / Bastidor
                          </label>
                          <p className="text-[11px] text-stone-500">
                            Sube fotos reales de la moldura o bastidor. Puedes
                            modificarlas o eliminarlas en cualquier momento.
                          </p>
                        </div>
                        <label className="px-3 py-2 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-[11px] font-semibold cursor-pointer flex items-center gap-1.5 whitespace-nowrap shadow-xs transition-colors">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Subir imagen</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={(e) => {
                              handleAddFrameModalImages(e.target.files);
                              e.target.value = "";
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>

                      {getNormalizedFrameImages(frameForm).length > 0 ? (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                          {getNormalizedFrameImages(frameForm).map(
                            (imgUrl, imgIdx) => (
                              <div
                                key={`modal-frame-img-${imgIdx}`}
                                className="rounded-xl border border-cream-200 bg-white p-2 flex flex-col gap-2 shadow-2xs"
                              >
                                <div className="relative aspect-[4/3] w-full rounded-lg overflow-hidden bg-cream-100">
                                  <img
                                    src={imgUrl}
                                    alt={`${frameForm.name || "Marco"} ${imgIdx + 1}`}
                                    className="w-full h-full object-cover"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewCharacterImage({
                                        url: imgUrl,
                                        title: `${frameForm.name || "Marco"} (Imagen ${imgIdx + 1})`,
                                        subtitle: frameForm.description,
                                      })
                                    }
                                    title="Ver imagen completa"
                                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-stone-900/75 hover:bg-stone-900 text-white flex items-center justify-center shadow-xs"
                                  >
                                    <Maximize2 className="w-3 h-3" />
                                  </button>
                                  {imgIdx === 0 && (
                                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-stone-900/75 text-white text-[9px] font-bold uppercase">
                                      Principal
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center justify-between gap-1 text-[11px]">
                                  <label className="flex-1 py-1 px-2 rounded-lg bg-cream-100 hover:bg-cream-200 text-stone-800 font-semibold cursor-pointer text-center transition-colors">
                                    Modificar
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={(e) => {
                                        handleReplaceFrameModalImage(
                                          imgIdx,
                                          e.target.files?.[0] || null,
                                        );
                                        e.target.value = "";
                                      }}
                                      className="hidden"
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveFrameModalImage(imgIdx)
                                    }
                                    title="Eliminar imagen"
                                    className="py-1 px-2 rounded-lg text-rose-600 hover:bg-rose-50 font-semibold flex items-center justify-center transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ),
                          )}
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center gap-1.5 py-5 px-4 border-2 border-dashed border-cream-300 hover:border-terracotta-400 rounded-2xl bg-white/70 cursor-pointer transition-colors text-center">
                          <ImageIcon className="w-6 h-6 text-stone-400" />
                          <span className="text-xs font-semibold text-stone-700">
                            Haz clic aquí para subir una o más fotos del marco
                          </span>
                          <span className="text-[11px] text-stone-400">
                            JPG, PNG o WEBP (se optimizan automáticamente en la
                            nube)
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={(e) => {
                              handleAddFrameModalImages(e.target.files);
                              e.target.value = "";
                            }}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-stone-800 block">
                        Nombre del Marco
                      </label>
                      <input
                        type="text"
                        required
                        value={frameForm.name}
                        onChange={(e) =>
                          setFrameForm({ ...frameForm, name: e.target.value })
                        }
                        placeholder="Ej. Marco de Madera Nogal Clásico"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 focus:outline-none focus:border-terracotta-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-stone-800 block">
                        Descripción del Material / Acabado
                      </label>
                      <input
                        type="text"
                        required
                        value={frameForm.description}
                        onChange={(e) =>
                          setFrameForm({
                            ...frameForm,
                            description: e.target.value,
                          })
                        }
                        placeholder="Ej. Madera sólida con acabado satinado"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 focus:outline-none focus:border-terracotta-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1">
                        <label className="font-semibold text-stone-800 block">
                          Precio Adicional (S/)
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={frameForm.priceModifierPen}
                          onChange={(e) =>
                            setFrameForm({
                              ...frameForm,
                              priceModifierPen: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 focus:outline-none focus:border-terracotta-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-semibold text-stone-800 block">
                          Color del Marco (Visor)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={frameForm.colorHex}
                            onChange={(e) =>
                              setFrameForm({
                                ...frameForm,
                                colorHex: e.target.value,
                              })
                            }
                            className="w-10 h-10 rounded-xl border border-cream-200 cursor-pointer bg-white p-0.5"
                          />
                          <input
                            type="text"
                            value={frameForm.colorHex}
                            onChange={(e) =>
                              setFrameForm({
                                ...frameForm,
                                colorHex: e.target.value,
                              })
                            }
                            className="flex-1 px-3 py-2.5 rounded-xl bg-cream-50 border border-cream-200 font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 font-semibold text-stone-800 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={frameForm.isAvailable !== false}
                        onChange={(e) =>
                          setFrameForm({
                            ...frameForm,
                            isAvailable: e.target.checked,
                          })
                        }
                        className="rounded border-stone-300 text-terracotta-500"
                      />
                      <span>Disponible para selección en tienda</span>
                    </label>

                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-cream-200">
                      <button
                        type="button"
                        onClick={() => setShowFrameModal(false)}
                        className="px-4 py-2.5 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 font-semibold"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingCuadros}
                        className="px-5 py-2.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white font-semibold shadow-soft flex items-center gap-1.5"
                      >
                        {isSavingCuadros && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>Guardar Marco</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* MODAL: CREAR / EDITAR MEDIDA Y PRECIO 300 DPI */}
            {showSizeModal && (
              <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white border border-cream-200 rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-hover space-y-5">
                  <div className="flex items-center justify-between pb-3 border-b border-cream-200">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-terracotta-600 block">
                        Formatos de Imprenta 300 DPI
                      </span>
                      <h3 className="font-serif text-2xl font-semibold text-stone-900">
                        {editingSizeId
                          ? "Editar Medida y Precio"
                          : "Nueva Medida de Cuadro"}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowSizeModal(false)}
                      className="w-8 h-8 rounded-full bg-cream-100 hover:bg-cream-200 flex items-center justify-center text-stone-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form
                    onSubmit={handleSaveSizeForm}
                    className="space-y-4 text-xs"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1">
                        <label className="font-semibold text-stone-800 block">
                          Nombre del Tamaño (Tier)
                        </label>
                        <input
                          type="text"
                          required
                          value={sizeForm.tier}
                          onChange={(e) =>
                            setSizeForm({ ...sizeForm, tier: e.target.value })
                          }
                          placeholder="Ej. Grande (L)"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-semibold text-stone-800 block">
                          Precio de Venta / Base (S/)
                        </label>
                        <input
                          type="number"
                          min={1}
                          required
                          value={sizeForm.pricePen}
                          onChange={(e) =>
                            setSizeForm({
                              ...sizeForm,
                              pricePen: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 font-bold text-stone-900"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-semibold text-stone-800 block">
                          Precio Antes / Comparativo (S/)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={sizeForm.compareAtPricePen || ""}
                          onChange={(e) =>
                            setSizeForm({
                              ...sizeForm,
                              compareAtPricePen: e.target.value
                                ? Number(e.target.value)
                                : undefined,
                            })
                          }
                          placeholder="Ej. 190.00"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 text-stone-700"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-semibold text-stone-800 block">
                          Dimensiones en cm
                        </label>
                        <input
                          type="text"
                          required
                          value={sizeForm.cmDimensions}
                          onChange={(e) =>
                            setSizeForm({
                              ...sizeForm,
                              cmDimensions: e.target.value,
                              label: e.target.value,
                            })
                          }
                          placeholder="Ej. 40 × 50 cm"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-semibold text-stone-800 block">
                          Equivalente en Pulgadas
                        </label>
                        <input
                          type="text"
                          required
                          value={sizeForm.inchDimensions}
                          onChange={(e) =>
                            setSizeForm({
                              ...sizeForm,
                              inchDimensions: e.target.value,
                            })
                          }
                          placeholder='Ej. 16 × 20"'
                          className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-semibold text-stone-800 block">
                          Ancho en Píxeles (300 DPI)
                        </label>
                        <input
                          type="number"
                          required
                          value={sizeForm.baseWidthPx}
                          onChange={(e) =>
                            setSizeForm({
                              ...sizeForm,
                              baseWidthPx: Number(e.target.value) || 3543,
                            })
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-semibold text-stone-800 block">
                          Alto en Píxeles (300 DPI)
                        </label>
                        <input
                          type="number"
                          required
                          value={sizeForm.baseHeightPx}
                          onChange={(e) =>
                            setSizeForm({
                              ...sizeForm,
                              baseHeightPx: Number(e.target.value) || 4724,
                            })
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 font-mono"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="font-semibold text-stone-800 block">
                        Uso recomendado en el hogar
                      </label>
                      <input
                        type="text"
                        required
                        value={sizeForm.recommendedUse}
                        onChange={(e) =>
                          setSizeForm({
                            ...sizeForm,
                            recommendedUse: e.target.value,
                          })
                        }
                        placeholder="Ej. Salas, dormitorios y comedores"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200"
                      />
                    </div>

                    {/* Descuento promocional sincronizado para esta medida (no sobrescribe el precio base) */}
                    {(() => {
                      const ownEnabled = Boolean(sizeForm.sizeDiscount?.enabled);
                      const ownType =
                        sizeForm.sizeDiscount?.type === "fixed"
                          ? "fixed"
                          : "percentage";
                      const ownVal = sizeForm.sizeDiscount?.value ?? 10;
                      const previewResolved = resolveSizePricing(
                        sizeForm,
                        wallArtConfig.pricingDiscount,
                      );
                      return (
                        <div className="p-3.5 rounded-2xl bg-cream-50/90 border border-cream-200 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-2 font-bold text-stone-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={ownEnabled}
                                onChange={(e) =>
                                  setSizeForm({
                                    ...sizeForm,
                                    sizeDiscount: e.target.checked
                                      ? {
                                          enabled: true,
                                          type: ownType,
                                          value: ownVal > 0 ? ownVal : 10,
                                          label:
                                            sizeForm.sizeDiscount?.label || null,
                                        }
                                      : null,
                                  })
                                }
                                className="rounded border-stone-300 text-[#1A3C34]"
                              />
                              <span>Descuento propio para esta medida</span>
                            </label>

                            {previewResolved.isPromoApplied && (
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200 text-[10px] font-bold">
                                {previewResolved.discountSource === "size"
                                  ? `Propio ${previewResolved.promoBadgeLabel}`
                                  : `Campaña general ${previewResolved.promoBadgeLabel}`}{" "}
                                → S/ {previewResolved.finalPricePen.toFixed(2)}
                              </span>
                            )}
                          </div>

                          {!ownEnabled &&
                            previewResolved.discountSource === "product" && (
                              <p className="text-[11px] text-emerald-800">
                                Esta medida hereda automáticamente el descuento
                                general del producto ({previewResolved.promoBadgeLabel}
                                ). Activa el casillero superior solo si deseas
                                asignarle un descuento diferente.
                              </p>
                            )}

                          {ownEnabled && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                              <div className="space-y-1">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                                  Tipo
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSizeForm({
                                        ...sizeForm,
                                        sizeDiscount: {
                                          enabled: true,
                                          type: "percentage",
                                          value: Math.min(90, ownVal || 10),
                                          label:
                                            sizeForm.sizeDiscount?.label || null,
                                        },
                                      })
                                    }
                                    className={`py-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                                      ownType === "percentage"
                                        ? "bg-[#1A3C34] text-white border-[#1A3C34]"
                                        : "bg-white text-stone-700 border-cream-300"
                                    }`}
                                  >
                                    %
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSizeForm({
                                        ...sizeForm,
                                        sizeDiscount: {
                                          enabled: true,
                                          type: "fixed",
                                          value: ownVal || 20,
                                          label:
                                            sizeForm.sizeDiscount?.label || null,
                                        },
                                      })
                                    }
                                    className={`py-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                                      ownType === "fixed"
                                        ? "bg-[#1A3C34] text-white border-[#1A3C34]"
                                        : "bg-white text-stone-700 border-cream-300"
                                    }`}
                                  >
                                    S/ Fijo
                                  </button>
                                </div>
                              </div>

                              <div className="space-y-1">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                                  {ownType === "percentage"
                                    ? "Porcentaje (1-90%)"
                                    : "Descuento (S/)"}
                                </span>
                                <input
                                  type="number"
                                  min={1}
                                  max={ownType === "percentage" ? 90 : undefined}
                                  step="0.5"
                                  value={ownVal}
                                  onChange={(e) =>
                                    setSizeForm({
                                      ...sizeForm,
                                      sizeDiscount: {
                                        enabled: true,
                                        type: ownType,
                                        value: Number(e.target.value) || 0,
                                        label:
                                          sizeForm.sizeDiscount?.label || null,
                                      },
                                    })
                                  }
                                  className="w-full px-3 py-2 rounded-xl bg-white border border-cream-300 text-xs font-bold text-stone-900"
                                />
                              </div>

                              <div className="space-y-1">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                                  Etiqueta (opcional)
                                </span>
                                <input
                                  type="text"
                                  maxLength={60}
                                  value={sizeForm.sizeDiscount?.label || ""}
                                  onChange={(e) =>
                                    setSizeForm({
                                      ...sizeForm,
                                      sizeDiscount: {
                                        enabled: true,
                                        type: ownType,
                                        value: ownVal,
                                        label: e.target.value,
                                      },
                                    })
                                  }
                                  placeholder="Ej. Oferta"
                                  className="w-full px-3 py-2 rounded-xl bg-white border border-cream-300 text-xs text-stone-900"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    <label className="inline-flex items-center gap-2 font-semibold text-stone-800 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={sizeForm.isAvailable !== false}
                        onChange={(e) =>
                          setSizeForm({
                            ...sizeForm,
                            isAvailable: e.target.checked,
                          })
                        }
                        className="rounded border-stone-300 text-terracotta-500"
                      />
                      <span>Medida disponible en tienda</span>
                    </label>

                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-cream-200">
                      <button
                        type="button"
                        onClick={() => setShowSizeModal(false)}
                        className="px-4 py-2.5 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 font-semibold"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingCuadros}
                        className="px-5 py-2.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white font-semibold shadow-soft flex items-center gap-1.5"
                      >
                        {isSavingCuadros && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>Guardar Medida</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
          )
        ) : activeTab.startsWith("family:") ? (
          loadingModule === "products" && !loadedModules.products ? (
            <div className="bg-white border border-cream-200 rounded-3xl p-12 text-center space-y-2 shadow-soft">
              <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto" />
              <p className="text-xs text-stone-500">Cargando categoría...</p>
            </div>
          ) : (
            <AdminOptionGroupsPanel
              products={products}
              lockedFamily={activeTab.slice("family:".length)}
              showToast={showToast}
            />
          )
        ) : activeTab === "coupons" ? (
          <div className="space-y-5">
            {/* Selector de sub-módulo: Cupones de Descuento vs Descuentos Promocionales */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCouponsSubTab("coupons")}
                className={`px-4 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer border ${
                  couponsSubTab === "coupons"
                    ? "bg-[#1A3C34] text-white border-[#1A3C34] shadow-soft"
                    : "bg-white text-stone-700 border-cream-200 hover:bg-cream-100"
                }`}
              >
                <span>Cupones de Descuento</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] ${
                    couponsSubTab === "coupons"
                      ? "bg-white/20 text-white"
                      : "bg-cream-100 text-stone-600"
                  }`}
                >
                  {coupons.filter((c) => c.isActive).length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCouponsSubTab("discounts")}
                className={`px-4 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer border ${
                  couponsSubTab === "discounts"
                    ? "bg-[#1A3C34] text-white border-[#1A3C34] shadow-soft"
                    : "bg-white text-stone-700 border-cream-200 hover:bg-cream-100"
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Descuentos Promocionales</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] ${
                    couponsSubTab === "discounts"
                      ? "bg-white/20 text-white"
                      : "bg-emerald-50 text-emerald-800"
                  }`}
                >
                  {
                    products.filter((p) =>
                      isPricingDiscountActive(
                        p.customization_config?.pricingDiscount,
                      ),
                    ).length
                  }{" "}
                  activos
                </span>
              </button>
            </div>

            {couponsSubTab === "discounts" ? (
              <AdminPromotionalDiscountsPanel
                products={products}
                isLoadingProducts={
                  loadingModule === "products" && !loadedModules.products
                }
                onProductsUpdated={(nextProducts) => setProducts(nextProducts)}
                showToast={showToast}
              />
            ) : loadingModule === "coupons" && !loadedModules.coupons ? (
              <div className="bg-white border border-cream-200 rounded-3xl p-12 text-center space-y-2 shadow-soft">
                <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto" />
                <p className="text-xs text-stone-500">
                  Cargando cupones y reportes...
                </p>
              </div>
            ) : (
              <AdminCouponsTab
                coupons={coupons}
                orders={orders}
                onCouponsChange={(next) => {
                  setCoupons(next);
                  setSidebarCounts((prev) => ({
                    ...prev,
                    coupons: next.filter((c) => c.isActive).length,
                  }));
                }}
                showToast={showToast}
              />
            )}
          </div>
        ) : activeTab === "subscribers" ? (
          loadingModule === "subscribers" && !loadedModules.subscribers ? (
            <div className="bg-white border border-cream-200 rounded-3xl p-12 text-center space-y-2 shadow-soft">
              <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto" />
              <p className="text-xs text-stone-500">Cargando suscriptores...</p>
            </div>
          ) : (
          <AdminSubscribersTab
            subscribers={subscribers}
            onRefresh={() => void loadSubscribersModule(true)}
            isRefreshing={loadingModule === "subscribers"}
            showToast={showToast}
          />
          )
        ) : activeTab === "integrations" && isSuperAdmin ? (
          <AdminIntegrationsPanel
            providerStats={aiHealthData?.providerStats}
            qualityAnalytics={aiHealthData?.qualityAnalytics}
            onRefreshHealth={loadAiHealth}
            showToast={showToast}
          />
        ) : activeTab === "settings" ? (
          /* ================================================================= */
          /* TAB 3: CONFIGURACIÓN OPERATIVA DE APOLENA                         */
          /* ================================================================= */
          <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-cream-200 rounded-3xl p-6 sm:p-8 shadow-soft space-y-4">
              <div className="flex items-center gap-2 text-terracotta-600 text-xs font-semibold uppercase tracking-wider">
                <Frame className="w-4 h-4" />
                <span>Arquitectura Extensible de Productos</span>
              </div>
              <h2 className="font-serif text-2xl font-semibold text-stone-900">
                Catálogo y Personalizaciones
              </h2>
              {loadingModule === "products" && !loadedModules.products ? (
                <div className="py-6 text-center space-y-2">
                  <Loader2 className="w-5 h-5 animate-spin text-primary mx-auto" />
                  <p className="text-xs text-stone-500">Cargando resumen de catálogo...</p>
                </div>
              ) : (
              products.map((prod) => (
                <div
                  key={prod.id}
                  className="p-4 rounded-2xl bg-cream-50 border border-cream-200 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <strong className="text-sm text-stone-900">
                      {prod.title}
                    </strong>
                    <span className="px-2.5 py-0.5 rounded-full bg-sage-100 text-sage-800 font-medium">
                      {prod.status}
                    </span>
                  </div>
                  <p className="text-stone-600">{prod.description}</p>
                  <div className="space-y-2 pt-2 border-t border-cream-200">
                    <p className="font-semibold text-stone-800">
                      Personajes IA (
                      {prod.customization_config?.characters?.length || 0}) ·
                      Marcos ({prod.customization_config?.frames?.length || 0})
                      · Medidas ({prod.customization_config?.sizes?.length || 0}
                      )
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("cuadros")}
                      className="px-4 py-2 rounded-full bg-stone-900 hover:bg-stone-800 text-white font-semibold text-xs inline-flex items-center gap-1.5"
                    >
                      <Pencil className="w-3 h-3 text-terracotta-400" />
                      <span>
                        Gestionar Personajes, Marcos y Medidas de Cuadros
                      </span>
                    </button>
                  </div>
                </div>
              )))}
            </div>

            {settings && (
              <form
                onSubmit={handleSaveSettings}
                className="bg-white border border-cream-200 rounded-3xl p-6 sm:p-8 shadow-soft space-y-4 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-terracotta-600 block">
                      Parámetros Operativos
                    </span>
                    <h2 className="font-serif text-2xl font-semibold text-stone-900">
                      Cuentas Yape / Plin / Banco y Tarifas
                    </h2>
                  </div>
                  {!isSuperAdmin && (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                      <Lock className="w-3 h-3" />
                      <span>Solo lectura (Super Admin edita)</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Número Yape
                    </label>
                    <input
                      type="text"
                      disabled={!isSuperAdmin}
                      value={settings.PAYMENT_METHODS_CONFIG.yape.phone}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          PAYMENT_METHODS_CONFIG: {
                            ...settings.PAYMENT_METHODS_CONFIG,
                            yape: {
                              ...settings.PAYMENT_METHODS_CONFIG.yape,
                              phone: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 disabled:opacity-60"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Número Plin
                    </label>
                    <input
                      type="text"
                      disabled={!isSuperAdmin}
                      value={settings.PAYMENT_METHODS_CONFIG.plin.phone}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          PAYMENT_METHODS_CONFIG: {
                            ...settings.PAYMENT_METHODS_CONFIG,
                            plin: {
                              ...settings.PAYMENT_METHODS_CONFIG.plin,
                              phone: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 disabled:opacity-60"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Banco / Moneda
                    </label>
                    <input
                      type="text"
                      disabled={!isSuperAdmin}
                      placeholder="Ej. BCP Soles"
                      value={
                        settings.PAYMENT_METHODS_CONFIG.bank_transfer
                          ?.bank_name || ""
                      }
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          PAYMENT_METHODS_CONFIG: {
                            ...settings.PAYMENT_METHODS_CONFIG,
                            bank_transfer: {
                              ...settings.PAYMENT_METHODS_CONFIG.bank_transfer,
                              bank_name: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 disabled:opacity-60"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Número de Cuenta Bancaria
                    </label>
                    <input
                      type="text"
                      disabled={!isSuperAdmin}
                      placeholder="Ej. 191-98451234-0-42"
                      value={
                        settings.PAYMENT_METHODS_CONFIG.bank_transfer
                          ?.account_number || ""
                      }
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          PAYMENT_METHODS_CONFIG: {
                            ...settings.PAYMENT_METHODS_CONFIG,
                            bank_transfer: {
                              ...settings.PAYMENT_METHODS_CONFIG.bank_transfer,
                              account_number: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 font-mono disabled:opacity-60"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Cuenta Interbancaria (CCI)
                    </label>
                    <input
                      type="text"
                      disabled={!isSuperAdmin}
                      placeholder="Ej. 002-191009845123404251"
                      value={
                        settings.PAYMENT_METHODS_CONFIG.bank_transfer?.cci || ""
                      }
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          PAYMENT_METHODS_CONFIG: {
                            ...settings.PAYMENT_METHODS_CONFIG,
                            bank_transfer: {
                              ...settings.PAYMENT_METHODS_CONFIG.bank_transfer,
                              cci: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 font-mono disabled:opacity-60"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Nombre Completo del Titular
                    </label>
                    <input
                      type="text"
                      disabled={!isSuperAdmin}
                      placeholder="Ej. APOLENA STUDIO SAC"
                      value={
                        settings.PAYMENT_METHODS_CONFIG.bank_transfer
                          ?.holder_name || ""
                      }
                      onChange={(e) => {
                        const newHolder = e.target.value;
                        setSettings({
                          ...settings,
                          PAYMENT_METHODS_CONFIG: {
                            ...settings.PAYMENT_METHODS_CONFIG,
                            bank_transfer: {
                              ...settings.PAYMENT_METHODS_CONFIG.bank_transfer,
                              holder_name: newHolder,
                            },
                            yape: {
                              ...settings.PAYMENT_METHODS_CONFIG.yape,
                              holder_name: newHolder,
                            },
                            plin: {
                              ...settings.PAYMENT_METHODS_CONFIG.plin,
                              holder_name: newHolder,
                            },
                          },
                        });
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 font-medium disabled:opacity-60"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Delivery Lima (S/)
                    </label>
                    <input
                      type="number"
                      disabled={!isSuperAdmin}
                      value={
                        settings.SHIPPING_RATES_CONFIG.lima_metropolitana_pen
                      }
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          SHIPPING_RATES_CONFIG: {
                            ...settings.SHIPPING_RATES_CONFIG,
                            lima_metropolitana_pen: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 disabled:opacity-60"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-stone-800 block">
                      Delivery Provincias (S/)
                    </label>
                    <input
                      type="number"
                      disabled={!isSuperAdmin}
                      value={settings.SHIPPING_RATES_CONFIG.provincias_pen}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          SHIPPING_RATES_CONFIG: {
                            ...settings.SHIPPING_RATES_CONFIG,
                            provincias_pen: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 disabled:opacity-60"
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2 pt-1">
                    <label className="font-semibold text-stone-800 block">
                      Correos receptores de notificaciones y órdenes (separados por coma)
                    </label>
                    <input
                      type="text"
                      disabled={!isSuperAdmin}
                      placeholder="Ej. apolenaperu@gmail.com, ventas@apolena.shop, soporte@apolena.shop"
                      value={adminEmailsInput}
                      onChange={(e) => setAdminEmailsInput(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 font-medium disabled:opacity-60"
                    />
                    {(() => {
                      const tokens = adminEmailsInput
                        .split(/[,;\n]+/)
                        .map((t) => t.trim().toLowerCase())
                        .filter(Boolean);
                      const validRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                      const uniqueTokens = Array.from(new Set(tokens));
                      if (uniqueTokens.length === 0) return null;
                      return (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {uniqueTokens.map((em, idx) => {
                            const ok = validRe.test(em);
                            return (
                              <span
                                key={em}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                  ok
                                    ? idx === 0
                                      ? "bg-emerald-50 text-primary border-emerald-200"
                                      : "bg-cream-100 text-stone-700 border-cream-300"
                                    : "bg-red-50 text-red-700 border-red-200"
                                }`}
                              >
                                {em}
                                {ok && idx === 0 ? " (Principal)" : ok ? " (CC)" : " (Inválido)"}
                              </span>
                            );
                          })}
                        </div>
                      );
                    })()}
                    <p className="text-[11px] text-stone-500">
                      Todos los correos reciben alertas de nuevas órdenes, consultas de contacto, libro de reclamaciones y alertas IA (el primero como destinatario principal y los demás en copia CC).
                    </p>
                  </div>

                  <div className="space-y-1 sm:col-span-2 pt-1">
                    <label className="font-semibold text-stone-800 block">
                      Correo del Proveedor / Fabricador (por defecto)
                    </label>
                    <input
                      type="email"
                      disabled={!isSuperAdmin}
                      placeholder="Ej. mariano260996@gmail.com"
                      value={supplierEmailInput}
                      onChange={(e) => setSupplierEmailInput(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 font-medium disabled:opacity-60"
                    />
                    <p className="text-[11px] text-stone-500">
                      Se pre-llenará automáticamente al enviar una orden de
                      fabricación al taller una vez confirmado el pago 100%.
                    </p>
                  </div>

                  {/* Operación y Expansión: Países activos + Retención de retratos no comprados */}
                  <div className="sm:col-span-2 pt-4 mt-2 border-t border-cream-200 space-y-3">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-primary block">
                        Operación y Expansión Internacional
                      </span>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        Controla en vivo qué países tienen acceso libre a la tienda (el resto ve la lista de espera) y cuántos días conservar retratos no comprados.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold text-stone-800 block">
                        Países activos para venta y envío (195 países del mundo disponibles)
                      </label>
                      <WorldCountryMultiSelect
                        disabled={!isSuperAdmin}
                        value={
                          settings.OPERATIONS_CONFIG?.active_countries || ["PE"]
                        }
                        onChange={(nextCountries) =>
                          setSettings({
                            ...settings,
                            OPERATIONS_CONFIG: {
                              active_countries: nextCountries,
                              unpurchased_job_retention_days:
                                settings.OPERATIONS_CONFIG
                                  ?.unpurchased_job_retention_days ?? 7,
                            },
                          })
                        }
                      />
                    </div>

                    <div className="max-w-xs space-y-1">
                      <label className="font-semibold text-stone-800 block">
                        Retención de retratos sin compra (días)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={90}
                        disabled={!isSuperAdmin}
                        value={
                          settings.OPERATIONS_CONFIG
                            ?.unpurchased_job_retention_days ?? 7
                        }
                        onChange={(e) => {
                          const parsed = Math.max(
                            1,
                            Math.min(90, Number(e.target.value) || 7),
                          );
                          setSettings({
                            ...settings,
                            OPERATIONS_CONFIG: {
                              active_countries:
                                settings.OPERATIONS_CONFIG?.active_countries ||
                                ["PE"],
                              unpurchased_job_retention_days: parsed,
                            },
                          });
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-cream-50 border border-cream-200 font-mono disabled:opacity-60"
                      />
                      <p className="text-[11px] text-stone-500">
                        El cron de limpieza purga retratos abandonados sin orden después de este plazo.
                      </p>
                    </div>
                  </div>
                </div>

                {isSuperAdmin ? (
                  <button
                    type="submit"
                    className="w-full py-3.5 px-6 rounded-full bg-stone-900 hover:bg-stone-800 text-white font-semibold shadow-soft transition-all"
                  >
                    Guardar Cambios en platform_settings
                  </button>
                ) : (
                  <p className="text-[11px] text-stone-500 text-center pt-2">
                    La modificación de cuentas bancarias y tarifas globales está
                    reservada exclusivamente para el rol{" "}
                    <strong>super_admin</strong>.
                  </p>
                )}
              </form>
            )}
          </div>
          </div>
        ) : (
          /* ================================================================= */
          /* TAB 4: COLA DE CORREOS TRANSACCIONALES (email_queue)              */
          /* ================================================================= */
          <div className="space-y-6">
          <div className="bg-white border border-cream-200 rounded-3xl p-6 sm:p-8 shadow-soft space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-cream-200">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-serif text-2xl font-semibold text-stone-900">
                    Historial de Notificaciones en <code>email_queue</code>
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                      isResendConfigured
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-amber-50 text-amber-800 border-amber-200"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isResendConfigured ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                      }`}
                    />
                    {isResendConfigured
                      ? "Resend API Conectado"
                      : "Modo Simulación (Sin RESEND_API_KEY)"}
                  </span>
                </div>
                <p className="text-xs text-stone-500">
                  Registro auditable paginado en servidor ({emailCounts.total} correos totales).
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isLoadingEmails}
                  onClick={() => void loadEmailsPage()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-cream-50 hover:bg-cream-100 border border-cream-200 text-stone-700 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isLoadingEmails ? "animate-spin" : ""}`}
                  />
                  <span>Actualizar</span>
                </button>
                <button
                  type="button"
                  disabled={isRetryingEmails}
                  onClick={() => handleRetryPendingEmails()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-semibold shadow-soft transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      isRetryingEmails ? "animate-spin" : ""
                    }`}
                  />
                  <span>
                    {isRetryingEmails
                      ? "Procesando envíos..."
                      : "Procesar / Despachar Pendientes"}
                  </span>
                </button>
              </div>
            </div>

            {/* Barra rápida de búsqueda y filtros en servidor para Notificaciones */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={emailSearch}
                  onChange={(e) => {
                    setEmailSearch(e.target.value);
                    setEmailPage(1);
                  }}
                  placeholder="Buscar por destinatario, asunto o plantilla..."
                  className="w-full pl-10 pr-9 py-2 rounded-2xl bg-cream-50 border border-cream-200 text-xs text-stone-900 focus:outline-none focus:border-primary"
                />
                {emailSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmailSearch("");
                      setEmailPage(1);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {[
                  { id: "all", label: `Todos (${emailCounts.total})` },
                  { id: "sent", label: `Enviados (${emailCounts.sent})` },
                  { id: "pending", label: `Pendientes (${emailCounts.pending})` },
                  { id: "failed", label: `Fallidos (${emailCounts.failed})` },
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setEmailStatusFilter(st.id as typeof emailStatusFilter);
                      setEmailPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-full font-semibold transition-colors cursor-pointer ${
                      emailStatusFilter === st.id
                        ? "bg-primary text-white"
                        : "bg-cream-50 hover:bg-cream-100 text-stone-700 border border-cream-200"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}

                {emailTemplates.length > 0 && (
                  <select
                    aria-label="Filtrar por plantilla"
                    value={emailTemplateFilter}
                    onChange={(e) => {
                      setEmailTemplateFilter(e.target.value);
                      setEmailPage(1);
                    }}
                    className="px-3 py-1.5 rounded-full bg-white border border-cream-200 text-xs font-medium text-stone-700 focus:outline-none focus:border-primary"
                  >
                    <option value="all">Todas las plantillas</option>
                    {emailTemplates.map((tpl) => (
                      <option key={tpl} value={tpl}>
                        {tpl}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {!isResendConfigured && (
              <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3 text-xs text-amber-900 leading-relaxed shadow-2xs">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-amber-950">
                    Los correos se encuentran en cola porque falta configurar la API Key de Resend
                  </p>
                  <p className="text-amber-800">
                    Actualmente el sistema está en <strong>Modo Simulación</strong> para no interrumpir el flujo del usuario. Para activar el envío real hacia las bandejas de entrada:
                  </p>
                  <ol className="list-decimal pl-4 space-y-0.5 text-amber-850 mt-1">
                    <li>
                      Crea tu cuenta gratuita en <a href="https://resend.com" target="_blank" rel="noopener noreferrer" className="font-semibold underline">resend.com</a> y genera una API Key.
                    </li>
                    <li>
                      Configura <code>RESEND_API_KEY=&quot;re_...&quot;</code> en tu archivo <code>.env.local</code> (o en Vercel Environment Variables).
                    </li>
                    <li>
                      Configura <code>RESEND_FROM_EMAIL</code> con tu correo verificado (o <code>onboarding@resend.dev</code> en modo prueba).
                    </li>
                    <li>
                      Haz clic en <strong>&ldquo;Procesar / Despachar Pendientes&rdquo;</strong> arriba para enviar todos los correos acumulados.
                    </li>
                  </ol>
                </div>
              </div>
            )}

            {isLoadingEmails && emailQueue.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <Loader2 className="w-5 h-5 animate-spin text-primary mx-auto" />
                <p className="text-xs text-stone-500">Cargando notificaciones...</p>
              </div>
            ) : emailQueue.length === 0 ? (
              <p className="text-xs text-stone-500 py-10 text-center">
                {emailSearch ||
                emailStatusFilter !== "all" ||
                emailTemplateFilter !== "all"
                  ? "No hay notificaciones que coincidan con estos filtros."
                  : "Aún no hay correos encolados. Crea una orden para ver las notificaciones automáticas."}
              </p>
            ) : (
              <div className={`space-y-3 transition-opacity ${isLoadingEmails ? "opacity-60" : ""}`}>
                {emailQueue.map((mail) => (
                  <div
                    key={mail.id}
                    className="p-4 sm:p-5 rounded-2xl bg-[#F6F8F7] border border-cream-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-colors hover:border-terracotta-200"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-semibold text-[10px] uppercase border ${
                            mail.status === "sent"
                              ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                              : mail.status === "failed"
                              ? "bg-rose-100 text-rose-800 border-rose-300"
                              : "bg-amber-100 text-amber-800 border-amber-300"
                          }`}
                        >
                          {mail.status === "sent"
                            ? "Enviado con éxito"
                            : mail.status === "failed"
                            ? "Fallido"
                            : "Pendiente de Envío"}
                        </span>
                        <span className="font-mono text-stone-500 bg-white px-2 py-0.5 rounded-md border border-cream-200 text-[10px]">
                          {mail.template === "abandoned_portrait_recovery"
                            ? "Recuperación de Retrato (abandoned_portrait_recovery)"
                            : mail.template}
                        </span>
                        {mail.attempts > 0 && (
                          <span className="text-[10px] text-stone-400">
                            (Intentos: {mail.attempts}/{mail.max_attempts})
                          </span>
                        )}
                      </div>
                      <p className="font-semibold text-stone-900 text-sm">
                        {mail.subject}
                      </p>
                      <p className="text-stone-600">
                        Para: <strong className="text-stone-800">{mail.to_email}</strong>
                        {mail.cc && mail.cc.length > 0 && ` (CC: ${mail.cc.join(", ")})`}
                      </p>
                      {mail.last_error && (
                        <p className="text-[11px] text-amber-800 bg-amber-50/70 p-2 rounded-lg border border-amber-200 font-mono">
                          <strong>Detalle:</strong> {mail.last_error}
                        </p>
                      )}
                    </div>
                    <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono text-stone-400">
                        {new Date(mail.created_at).toLocaleString("es-PE")}
                      </span>
                      {mail.status !== "sent" && (
                        <button
                          type="button"
                          disabled={retryingEmailId === mail.id || isRetryingEmails}
                          onClick={() => handleRetryPendingEmails(mail.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white hover:bg-stone-50 border border-stone-200 text-[11px] font-semibold text-stone-700 shadow-2xs transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${
                              retryingEmailId === mail.id ? "animate-spin" : ""
                            }`}
                          />
                          <span>
                            {retryingEmailId === mail.id ? "Enviando..." : "Reintentar"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                <PaginationBar
                  page={emailPagination.page}
                  totalPages={emailPagination.totalPages}
                  totalItems={emailPagination.total}
                  pageSize={emailPagination.limit}
                  onPageChange={(nextPage) => setEmailPage(nextPage)}
                  itemLabel="notificaciones"
                  isLoading={isLoadingEmails}
                />
              </div>
            )}
          </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* MODAL DE EXPEDIENTE COMPLETO DE LA ORDEN                          */}
        {/* ================================================================= */}
        {selectedOrder && (
          <div
            className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
            onClick={() => setSelectedOrderId(null)}
          >
            <div
              className="bg-white border border-cream-200 rounded-3xl max-w-6xl w-full p-5 sm:p-8 lg:p-10 shadow-hover space-y-6 my-auto max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-cream-200">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base sm:text-lg font-serif font-bold text-stone-900">
                      Orden {selectedOrder.order_code}
                    </span>
                    <OrderProductBadge order={selectedOrder} />
                    <button
                      type="button"
                      onClick={(e) =>
                        copyTracking(selectedOrder.tracking_id, e)
                      }
                      className="text-xs font-mono px-3 py-1 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-800 border border-cream-200 inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>Tracking: {selectedOrder.tracking_id}</span>
                      {copiedTrackingId === selectedOrder.tracking_id ? (
                        <Check className="w-3.5 h-3.5 text-sage-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-stone-500" />
                      )}
                    </button>
                    <Link
                      href={`/track/${selectedOrder.tracking_id}`}
                      target="_blank"
                      className="text-xs font-semibold px-3 py-1 rounded-full bg-cream-50 hover:bg-cream-100 text-terracotta-600 border border-cream-200 inline-flex items-center gap-1"
                    >
                      <span>Vista Pública</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                  <p className="text-xs text-stone-500">
                    Registrada el{" "}
                    {new Date(selectedOrder.created_at).toLocaleString(
                      "es-PE",
                      {
                        dateStyle: "medium",
                        timeStyle: "short",
                      },
                    )}{" "}
                    · Cliente:{" "}
                    <strong className="text-stone-800">
                      {selectedOrder.shipping?.name}
                    </strong>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedOrderId(null)}
                  className="w-9 h-9 rounded-full bg-cream-100 hover:bg-cream-200 text-stone-700 flex items-center justify-center self-end sm:self-auto flex-shrink-0 cursor-pointer"
                  aria-label="Cerrar detalle de orden"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Control Guiado Paso a Paso (1 único siguiente paso claro) */}
              {(() => {
                const isCancelled = isOrderCancelledOrRefunded(selectedOrder);
                const isPaid = selectedOrder.payment_status === "paid_full";
                const orderItems = getAllOrderItems(selectedOrder);
                const hubProgress =
                  getOrderConsolidationProgress(selectedOrder);
                const firstPendingHubItem = orderItems.find(
                  (it) => it.status !== "ready_at_hub",
                );

                let nextStepLabel = "";
                let nextStepHint = "";
                let actionNode: React.ReactNode = null;

                if (isCancelled) {
                  nextStepLabel =
                    selectedOrder.payment_status === "refunded"
                      ? "Orden Cancelada y Reembolsada"
                      : "Orden Cancelada";
                  nextStepHint =
                    "Esta orden fue anulada y no requiere acciones logísticas.";
                } else if (
                  selectedOrder.status === "delivered" ||
                  selectedOrder.status === "completed"
                ) {
                  nextStepLabel = "Flujo completado · Orden entregada";
                  nextStepHint =
                    "El pedido fue entregado al cliente con pago 100% verificado.";
                } else if (selectedOrder.status === "pending" && !isPaid) {
                  nextStepLabel = "Paso 1 de 4 · Verificar pago del cliente";
                  nextStepHint =
                    "Confirma el comprobante de pago abajo antes de enviar a fabricación.";
                  actionNode = (
                    <button
                      type="button"
                      disabled={updatingOrderId === selectedOrder.id}
                      onClick={() =>
                        handleOrderLifecycleAction(
                          selectedOrder.id,
                          "verify_advance_50",
                        )
                      }
                      className="px-4 py-2 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#D99B26]" />
                      <span>Verificar pago 100%</span>
                    </button>
                  );
                } else if (selectedOrder.status === "pending" && isPaid) {
                  nextStepLabel =
                    "Paso 2 de 4 · Enviar orden a fabricación (Taller)";
                  nextStepHint =
                    "Pago verificado. Envía la ficha técnica y archivo HD al taller para pasar a En Fabricación.";
                  actionNode = (
                    <button
                      type="button"
                      onClick={() => {
                        setSupplierModalItem(
                          orderItems.length === 1 ? orderItems[0] : null,
                        );
                        setSupplierModalOrder(selectedOrder);
                      }}
                      className="px-4 py-2 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                    >
                      <Hammer className="w-3.5 h-3.5 text-[#D99B26]" />
                      <span>Enviar a Taller (Fabricación)</span>
                    </button>
                  );
                } else if (
                  selectedOrder.status === "manufacturing" &&
                  !hubProgress.allReadyAtHub
                ) {
                  nextStepLabel = `Paso 3 de 4 · Confirmar recepción en oficina (${hubProgress.readyAtHubCount}/${hubProgress.totalItems})`;
                  nextStepHint =
                    "Cuando el taller entregue el pedido en oficina Apolena, márcalo como recibido para habilitar el despacho.";
                  actionNode =
                    orderItems.length === 1 && firstPendingHubItem ? (
                      <button
                        type="button"
                        disabled={updatingItemId === firstPendingHubItem.id}
                        onClick={() =>
                          handleUpdateItemStatus(
                            selectedOrder.id,
                            firstPendingHubItem.id,
                            "ready_at_hub",
                          )
                        }
                        className="px-4 py-2 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#D99B26]" />
                        <span>Marcar recibido en oficina</span>
                      </button>
                    ) : (
                      <span className="px-3.5 py-2 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                        Marca cada ítem recibido abajo (
                        {hubProgress.readyAtHubCount}/{hubProgress.totalItems})
                      </span>
                    );
                } else if (
                  selectedOrder.status === "manufacturing" &&
                  hubProgress.allReadyAtHub
                ) {
                  nextStepLabel =
                    "Paso 3 de 4 · Registrar Courier y despachar";
                  nextStepHint =
                    "Todos los productos están en oficina. Completa los datos de envío para pasar a En Camino.";
                  actionNode = (
                    <button
                      type="button"
                      onClick={() => setEditingTrackingOrder(selectedOrder)}
                      className="px-4 py-2 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5 text-[#D99B26]" />
                      <span>Registrar Courier y Despachar</span>
                    </button>
                  );
                } else if (selectedOrder.status === "in_transit") {
                  nextStepLabel = "Paso 4 de 4 · Confirmar entrega al cliente";
                  nextStepHint =
                    "El pedido está en camino. Cuando el cliente lo reciba, confirma la entrega para cerrar la orden.";
                  actionNode = (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingTrackingOrder(selectedOrder)}
                        className="px-3.5 py-2 rounded-full bg-white hover:bg-cream-100 text-stone-700 border border-cream-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Truck className="w-3.5 h-3.5 text-primary" />
                        <span>Editar Courier</span>
                      </button>
                      <button
                        type="button"
                        disabled={updatingOrderId === selectedOrder.id}
                        onClick={() =>
                          handleOrderLifecycleAction(
                            selectedOrder.id,
                            "set_step_delivered",
                          )
                        }
                        className="px-4 py-2 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <PackageCheck className="w-3.5 h-3.5 text-[#D99B26]" />
                        <span>Confirmar Entrega</span>
                      </button>
                    </div>
                  );
                }

                return (
                  <div className="p-4 sm:p-5 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-primary block">
                          {nextStepLabel}
                        </span>
                        <p className="text-xs text-stone-600">{nextStepHint}</p>
                      </div>
                      {actionNode && (
                        <div className="shrink-0">{actionNode}</div>
                      )}
                    </div>

                    {/* Full Visual Stepper inside Modal */}
                    <OrderTrackingStepper
                      status={selectedOrder.status}
                      paymentStatus={selectedOrder.payment_status}
                      createdAt={selectedOrder.created_at}
                      paymentVerifiedAt={
                        selectedOrder.paymentTransactions?.find(
                          (t) => t.verified_at,
                        )?.verified_at || null
                      }
                      manufacturingStartedAt={
                        selectedOrder.manufacturing_started_at
                      }
                      shippedAt={selectedOrder.shipped_at}
                      deliveredAt={selectedOrder.delivered_at}
                      completedAt={selectedOrder.completed_at}
                      productFulfillmentMode={resolveOrderFulfillmentMode(
                        selectedOrder,
                      )}
                    />
                  </div>
                );
              })()}

              {/* Complete Details Grid: Unified Order Layout (1 or N items) */}
              {(() => {
                const allModalItems = getAllOrderItems(selectedOrder);
                const modalItem = allModalItems[0];

                return (
                  <div className="space-y-5 text-xs">
                    {/* Nivel Orden (1 sola vez): Cliente/GPS + Finanzas 100% + Courier Consolidado */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                      <OrderCustomerShippingCard
                        order={selectedOrder}
                        copiedKey={copiedDedicationId}
                        onCopyText={copyDedication}
                      />
                      <OrderFinanceBillingCard
                        order={selectedOrder}
                        item={modalItem}
                        isUpdating={updatingOrderId === selectedOrder.id}
                        onVerifyAdvance={(id) =>
                          handleOrderLifecycleAction(id, "verify_advance_50")
                        }
                        onAddManualPayment={async (orderId, payload) => {
                          setUpdatingOrderId(orderId);
                          try {
                            const res = await fetch(
                              `/api/admin/orders/${orderId}`,
                              {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  action: "add_manual_payment",
                                  ...payload,
                                }),
                              },
                            );
                            const json = await res.json().catch(() => ({}));
                            if (!res.ok) {
                              throw new Error(
                                json?.error ||
                                  "No se pudo registrar el pago adicional.",
                              );
                            }
                            if (json.order) {
                              setOrders((prev) =>
                                prev.map((o) =>
                                  o.id === json.order.id ? json.order : o,
                                ),
                              );
                            }
                          } finally {
                            setUpdatingOrderId(null);
                          }
                        }}
                        onPreviewImage={setVoucherPreviewModal}
                      />
                      <OrderCourierCard
                        order={selectedOrder}
                        onEditTracking={setEditingTrackingOrder}
                      />
                    </div>

                    {/* Nivel Producto Individual: Taller + Recepción en Oficina Apolena */}
                    <OrderMultiItemPanel
                      order={selectedOrder}
                      downloadingMasterOrderId={downloadingMasterOrderId}
                      copiedDedicationId={copiedDedicationId}
                      updatingItemId={updatingItemId}
                      onDownloadMasterWithBleed={handleDownloadMasterWithBleed}
                      onCopyDedication={copyDedication}
                      onPreviewImage={setVoucherPreviewModal}
                      onOpenSupplierModalForItem={(ord, targetIt) => {
                        setSupplierModalOrder(ord);
                        setSupplierModalItem(targetIt);
                      }}
                      onUpdateItemStatus={handleUpdateItemStatus}
                      onShowcaseChanged={({
                        characterSlug,
                        themeName,
                        isFeatured,
                        syncedVariantUrls,
                        variantsLimitReached,
                      }) => {
                        const slugLower = characterSlug.trim().toLowerCase();
                        if (Array.isArray(syncedVariantUrls)) {
                          setProducts((prev) =>
                            prev.map((prod) => {
                              const chars = prod.customization_config?.characters;
                              if (!Array.isArray(chars)) return prod;
                              let changed = false;
                              const nextChars = chars.map((ch) => {
                                if (ch.id.trim().toLowerCase() !== slugLower) {
                                  return ch;
                                }
                                changed = true;
                                return {
                                  ...ch,
                                  lifestylePreviewUrl:
                                    syncedVariantUrls[0] || "",
                                  variantPreviewUrls: syncedVariantUrls,
                                };
                              });
                              if (!changed) return prod;
                              return {
                                ...prod,
                                customization_config: {
                                  ...prod.customization_config,
                                  characters: nextChars,
                                },
                              };
                            }),
                          );
                        }
                        const label = themeName || characterSlug;
                        if (variantsLimitReached) {
                          showToast(
                            "error",
                            `Límite de ${MAX_CHARACTER_VARIANTS} variantes alcanzado en "${label}". Quita una variante primero para adjuntar esta foto.`,
                          );
                        } else if (isFeatured) {
                          const total = syncedVariantUrls?.length;
                          showToast(
                            "success",
                            total
                              ? `Retrato adjuntado como última variante (#${total}) de "${label}".`
                              : `Retrato adjuntado a las variantes de "${label}".`,
                          );
                        } else {
                          showToast(
                            "success",
                            `Retrato retirado de las variantes de "${label}".`,
                          );
                        }
                      }}
                    />
                  </div>
                );
              })()}
            </div>
          </div>
        )}
        {/* Modal Lightbox para inspeccionar el Voucher / Comprobante de Pago */}
        {voucherPreviewModal && (
          <div
            className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
            onClick={() => setVoucherPreviewModal(null)}
            role="dialog"
            aria-modal="true"
            aria-label={voucherPreviewModal.title}
          >
            <div
              className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden border border-cream-200 flex flex-col max-h-[90vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-cream-200 flex items-center justify-between gap-3 bg-cream-50">
                <div className="min-w-0">
                  <h3 className="font-serif text-base font-bold text-stone-900 truncate">
                    {voucherPreviewModal.title}
                  </h3>
                  {voucherPreviewModal.subtitle && (
                    <p className="text-xs text-stone-500 truncate mt-0.5">
                      {voucherPreviewModal.subtitle}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={voucherPreviewModal.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-cream-100 border border-cream-300 text-stone-700 text-xs font-semibold transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setVoucherPreviewModal(null)}
                    aria-label="Cerrar vista de voucher"
                    className="w-8 h-8 rounded-full bg-white hover:bg-cream-200 border border-cream-300 text-stone-700 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-4 sm:p-6 bg-stone-950/95 flex items-center justify-center overflow-auto flex-1">
                <div className="relative inline-block max-w-full">
                  <img
                    src={voucherPreviewModal.url}
                    alt={voucherPreviewModal.title}
                    className="max-h-[72vh] w-auto max-w-full object-contain rounded-xl shadow-lg block"
                  />
                  {voucherPreviewModal.petInscriptionName && (
                    <span
                      className="font-brush pointer-events-none select-none absolute bottom-4 right-9 sm:bottom-6 sm:right-12 -rotate-[6.5deg] text-2xl sm:text-4xl tracking-wide leading-none"
                      style={getPetInscriptionCssStyle(
                        voucherPreviewModal.petInscriptionColor,
                      )}
                    >
                      {voucherPreviewModal.petInscriptionName}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Envío de Orden de Fabricación al Proveedor */}
        <SendToSupplierModal
          order={supplierModalOrder}
          targetItem={supplierModalItem}
          defaultSupplierEmail={supplierEmailInput}
          onClose={() => {
            setSupplierModalOrder(null);
            setSupplierModalItem(null);
          }}
          onSentSuccess={(msg) => {
            showToast("success", msg);
            void loadOrdersOnly();
          }}
        />

        {/* Modal de confirmación genérico para acciones del Admin */}
        <ConfirmModal
          open={confirmModalData.open}
          onOpenChange={(open) =>
            setConfirmModalData((prev) => ({ ...prev, open }))
          }
          title={confirmModalData.title}
          description={confirmModalData.description}
          variant={confirmModalData.variant}
          onConfirm={confirmModalData.action}
        />
        {/* Modal de edición de expediente de orden */}
        <EditOrderModal
          order={editingOrder}
          open={!!editingOrder}
          onClose={() => setEditingOrder(null)}
          onOrderUpdated={handleOrderUpdated}
        />
        {/* Modal de edición de Tracking ID y Courier */}
        <EditTrackingModal
          order={editingTrackingOrder}
          open={!!editingTrackingOrder}
          onClose={() => setEditingTrackingOrder(null)}
          onOrderUpdated={(updated) => {
            handleOrderUpdated(updated);
            showToast(
              "success",
              `Tracking y Courier de la orden ${updated.order_code} actualizados correctamente.`,
            );
          }}
        />
        {/* Modal de confirmación para eliminar orden y registros relacionados */}
        {deletingOrder && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-200"
            onClick={() => {
              if (!isDeletingOrder) setDeletingOrder(null);
            }}
            role="dialog"
            aria-modal="true"
          >
            <div
              className="relative w-full max-w-md rounded-3xl bg-white border border-red-200 shadow-2xl p-6 space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-serif text-lg font-bold text-stone-900">
                    Eliminar orden {deletingOrder.order_code}
                  </h3>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    Esta acción eliminará permanentemente la orden (
                    <strong>{deletingOrder.tracking_id}</strong>), sus paquetes,
                    envíos, pagos, comprobantes, reseñas, correos en cola,
                    trabajos de generación y archivos multimedia asociados. No
                    se puede deshacer.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-cream-200 p-3.5 text-xs space-y-1 text-stone-700">
                <div className="flex justify-between">
                  <span className="text-stone-500">Cliente:</span>
                  <span className="font-semibold">
                    {deletingOrder.shipping?.name || "Sin nombre"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Total:</span>
                  <span className="font-bold text-stone-900">
                    S/ {Number(deletingOrder.total_amount).toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isDeletingOrder}
                  onClick={() => setDeletingOrder(null)}
                  className="px-4 py-2.5 rounded-full bg-white hover:bg-cream-100 border border-cream-200 text-stone-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isDeletingOrder}
                  onClick={handleConfirmDeleteOrder}
                  className="px-5 py-2.5 rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer"
                >
                  {isDeletingOrder ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Eliminando...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Sí, eliminar orden</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
        </main>
      </div>
    </div>
  );
}
