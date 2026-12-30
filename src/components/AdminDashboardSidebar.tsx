"use client";

import React from "react";
import Link from "next/link";
import {
  Hammer,
  ShoppingCart,
  Frame,
  Users,
  Settings,
  Ticket,
  Mail,
  MailOpen,
  ExternalLink,
  Sparkles,
  Plug,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Crown,
  ShieldCheck,
  Package,
  LayoutGrid,
  Tag,
} from "lucide-react";
import { getProductFamilyMeta } from "@/lib/product-registry";

export type AdminDashboardTab =
  | "orders"
  | "abandoned"
  | "cuadros"
  | "categories"
  | "collections"
  | "cuadros_duo"
  | "fotolienzo"
  | "retrato_lapiz"
  | "users"
  | "settings"
  | "integrations"
  | "coupons"
  | "subscribers"
  | "emails"
  | `family:${string}`;

export interface SidebarCatalogFamilyItem {
  category: string;
  label: string;
  shortLabel: string;
  count: number;
}

export interface AdminSidebarBadges {
  orders: number;
  pendingOrders: number;
  abandonedCarts: number;
  cuadros: number;
  cuadrosDuo: number;
  fotolienzo: number;
  retratoLapiz: number;
  users: number;
  activeCoupons: number;
  subscribers: number;
  emails: number;
}

interface AdminDashboardSidebarProps {
  activeTab: AdminDashboardTab;
  onSelectTab: (tab: AdminDashboardTab) => void;
  badges: AdminSidebarBadges;
  /** Familias de productos distintas a cuadros (ej. tazas, almohadas, polos) enlistadas automáticamente debajo de Cuadros */
  extraCatalogFamilies?: SidebarCatalogFamilyItem[];
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenMobile: () => void;
  isSuperAdmin: boolean;
  userEmail: string;
}

interface NavItem {
  id: AdminDashboardTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  highlightDot?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export const ADMIN_TAB_META: Record<
  Exclude<AdminDashboardTab, `family:${string}`>,
  { title: string; subtitle: string }
> = {
  orders: {
    title: "Gestión de Órdenes",
    subtitle:
      "Valida pagos, despacha al proveedor y controla el tracking en tiempo real.",
  },
  abandoned: {
    title: "Carritos y Embudo",
    subtitle:
      "Visualiza quién creó diseños o inició un carrito, en qué etapa se quedó y recupera ventas abandonadas.",
  },
  cuadros: {
    title: "Cuadros",
    subtitle:
      "Administra diseños de Retratos Artísticos, Fotolienzo, medidas 300 DPI, marcos y acabados.",
  },
  categories: {
    title: "Categorías y Subcategorías",
    subtitle:
      "Gestiona las categorías principales y subcategorías globales para todos tus productos.",
  },
  collections: {
    title: "Colecciones",
    subtitle:
      "Administra las colecciones temáticas globales, sus portadas y visibilidad en tienda.",
  },
  cuadros_duo: {
    title: "Cuadros Dúo (2 Mascotas)",
    subtitle:
      "Administra estilos dúo de 2 mascotas, medidas 300 DPI, marcos y promociones independientes.",
  },
  fotolienzo: {
    title: "Fotolienzo Personalizado",
    subtitle:
      "Gestiona medidas 300 DPI, marcos y acabados independientes para Fotolienzo.",
  },
  retrato_lapiz: {
    title: "Retrato a Lápiz",
    subtitle:
      "Gestiona medidas 300 DPI, marcos y promociones independientes para Retrato a Lápiz.",
  },
  users: {
    title: "Usuarios y Roles",
    subtitle:
      "Controla permisos de acceso y consulta el directorio de clientes registrados.",
  },
  settings: {
    title: "Configuración Apolena",
    subtitle:
      "Ajusta datos bancarios, WhatsApp, correos de notificación y tarifas operativas.",
  },
  integrations: {
    title: "Integraciones y APIs",
    subtitle:
      "Gestiona claves cifradas de OpenAI, Gemini, Resend, Meta CAPI y futuras conexiones.",
  },
  coupons: {
    title: "Cupones y Descuentos Promocionales",
    subtitle:
      "Administra códigos de cupón, afiliados y campañas promocionales para cuadros y futuros productos.",
  },
  subscribers: {
    title: "Suscriptores y Lista de Espera",
    subtitle:
      "Consulta correos del newsletter en Perú y demanda internacional por país.",
  },
  emails: {
    title: "Notificaciones y Cola de Correos",
    subtitle:
      "Supervisa correos transaccionales enviados a clientes y administradores.",
  },
};

export function getAdminTabMeta(tab: AdminDashboardTab): {
  title: string;
  subtitle: string;
} {
  if (tab.startsWith("family:")) {
    const familyId = tab.slice("family:".length);
    const meta = getProductFamilyMeta(familyId);
    return {
      title: meta.label,
      subtitle: meta.description,
    };
  }
  return (
    ADMIN_TAB_META[tab as Exclude<AdminDashboardTab, `family:${string}`>] ||
    ADMIN_TAB_META.cuadros
  );
}

export function AdminDashboardSidebar({
  activeTab,
  onSelectTab,
  badges,
  extraCatalogFamilies = [],
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onOpenMobile,
  isSuperAdmin,
  userEmail,
}: AdminDashboardSidebarProps) {
  const navGroups: NavGroup[] = [
    {
      title: "Operación",
      items: [
        {
          id: "orders",
          label: "Gestión de Órdenes",
          shortLabel: "Órdenes",
          icon: Hammer,
          badge: badges.orders,
          highlightDot: badges.pendingOrders > 0,
        },
        {
          id: "abandoned",
          label: "Carritos y Embudo",
          shortLabel: "Carritos",
          icon: ShoppingCart,
          badge: badges.abandonedCarts,
          highlightDot: badges.abandonedCarts > 0,
        },
        {
          id: "emails",
          label: "Notificaciones",
          shortLabel: "Correos",
          icon: Mail,
          badge: badges.emails,
        },
      ],
    },
    {
      title: "Catálogo de Productos",
      items: [
        {
          id: "cuadros",
          label: "Cuadros",
          shortLabel: "Cuadros",
          icon: Frame,
          badge: badges.cuadros,
        },
        {
          id: "categories",
          label: "Categorías",
          shortLabel: "Categorías",
          icon: LayoutGrid,
        },
        {
          id: "collections",
          label: "Colecciones",
          shortLabel: "Colecciones",
          icon: Tag,
        },
        ...extraCatalogFamilies.map((fam) => ({
          id: `family:${fam.category}` as AdminDashboardTab,
          label: fam.label,
          shortLabel: fam.shortLabel,
          icon: Package,
          badge: fam.count,
        })),
      ],
    },
    {
      title: "Clientes y Marketing",
      items: [
        {
          id: "coupons",
          label: "Cupones y Promos",
          shortLabel: "Promos",
          icon: Ticket,
          badge: badges.activeCoupons,
        },
        {
          id: "subscribers",
          label: "Suscriptores",
          shortLabel: "Suscriptores",
          icon: MailOpen,
          badge: badges.subscribers,
        },
        {
          id: "users",
          label: "Usuarios y Roles",
          shortLabel: "Usuarios",
          icon: Users,
          badge: badges.users,
        },
      ],
    },
    {
      title: "Sistema",
      items: [
        ...(isSuperAdmin
          ? [
              {
                id: "integrations" as AdminDashboardTab,
                label: "Integraciones & APIs",
                shortLabel: "APIs",
                icon: Plug,
              },
            ]
          : []),
        {
          id: "settings" as AdminDashboardTab,
          label: "Configuración Apolena",
          shortLabel: "Config",
          icon: Settings,
        },
      ],
    },
  ];

  const handleSelect = (tab: AdminDashboardTab) => {
    onSelectTab(tab);
    onCloseMobile();
  };

  const renderNavList = (isCompact: boolean) => (
    <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
      {navGroups.map((group) => (
        <div key={group.title} className="space-y-1">
          {!isCompact ? (
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-stone-400">
              {group.title}
            </p>
          ) : (
            <div className="h-px bg-cream-200 mx-2 my-2" />
          )}

          {group.items.map((item) => {
            const Icon = item.icon;
            const isCatalogItemActive =
              item.id === "cuadros" &&
              (activeTab === "cuadros" ||
                activeTab === "cuadros_duo" ||
                activeTab === "fotolienzo" ||
                activeTab === "retrato_lapiz");
            const isActive = activeTab === item.id || isCatalogItemActive;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={isCompact ? item.label : undefined}
                className={`w-full flex items-center ${
                  isCompact ? "justify-center px-2" : "justify-between px-3"
                } py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer relative group ${
                  isActive
                    ? "bg-[#1A3C34] text-white shadow-xs"
                    : "text-stone-600 hover:bg-cream-100 hover:text-stone-900"
                }`}
              >
                <span
                  className={`flex items-center ${
                    isCompact ? "justify-center" : "gap-2.5 min-w-0"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive
                        ? "text-[#F5C451]"
                        : "text-stone-400 group-hover:text-stone-700"
                    }`}
                  />
                  {!isCompact && (
                    <span className="truncate">{item.label}</span>
                  )}
                </span>

                {!isCompact && item.badge !== undefined && (
                  <span
                    className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 flex items-center gap-1 ${
                      isActive
                        ? "bg-white/15 text-white"
                        : "bg-cream-100 text-stone-700 border border-cream-200"
                    }`}
                  >
                    {item.highlightDot && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block"
                        aria-hidden="true"
                      />
                    )}
                    <span>{item.badge}</span>
                  </span>
                )}

                {isCompact && item.highlightDot && (
                  <span
                    className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );

  const renderFooter = (isCompact: boolean, showCollapseBtn: boolean) => (
    <div className="border-t border-cream-200 p-3 space-y-1.5 bg-cream-50/50">
      <Link
        href="/orders"
        title={isCompact ? "Mis Órdenes" : undefined}
        className={`w-full flex items-center ${
          isCompact ? "justify-center px-2" : "gap-2.5 px-3"
        } py-2 rounded-xl text-xs font-semibold text-stone-600 hover:bg-white hover:text-stone-900 border border-transparent hover:border-cream-200 transition-all`}
      >
        <ExternalLink className="w-3.5 h-3.5 text-terracotta-500 shrink-0" />
        {!isCompact && <span>Mis Órdenes</span>}
      </Link>
      <Link
        href="/productos"
        title={isCompact ? "Ver tienda" : undefined}
        className={`w-full flex items-center ${
          isCompact ? "justify-center px-2" : "gap-2.5 px-3"
        } py-2 rounded-xl text-xs font-semibold text-stone-600 hover:bg-white hover:text-stone-900 border border-transparent hover:border-cream-200 transition-all`}
      >
        <Sparkles className="w-3.5 h-3.5 text-terracotta-500 shrink-0" />
        {!isCompact && <span>Ver tienda</span>}
      </Link>

      {showCollapseBtn && (
        <button
          type="button"
          onClick={onToggleCollapse}
          title={isCompact ? "Expandir menú lateral" : "Contraer menú lateral"}
          className={`w-full flex items-center ${
            isCompact ? "justify-center px-2" : "gap-2.5 px-3"
          } py-2 rounded-xl text-[11px] font-semibold text-stone-500 hover:bg-cream-100 hover:text-stone-800 transition-all cursor-pointer`}
        >
          {isCompact ? (
            <PanelLeftOpen className="w-4 h-4 shrink-0" />
          ) : (
            <>
              <PanelLeftClose className="w-4 h-4 shrink-0" />
              <span>Contraer menú</span>
            </>
          )}
        </button>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-white border-r border-cream-200 sticky top-[74px] h-[calc(100vh-74px)] transition-[width] duration-200 ${
          collapsed ? "w-[74px]" : "w-64"
        }`}
      >
        {/* Role Header */}
        <div
          className={`px-3.5 py-4 border-b border-cream-200 flex items-center ${
            collapsed ? "justify-center" : "gap-2.5"
          }`}
        >
          <span
            className="w-8 h-8 rounded-xl bg-terracotta-500 text-white flex items-center justify-center shrink-0 shadow-xs"
            title={isSuperAdmin ? "Super Admin" : "Admin"}
          >
            {isSuperAdmin ? (
              <Crown className="w-4 h-4" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
          </span>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-xs font-bold text-stone-900 leading-tight truncate">
                {isSuperAdmin ? "Super Admin" : "Administrador"}
              </p>
              <p className="text-[11px] text-stone-400 font-mono truncate">
                {userEmail}
              </p>
            </div>
          )}
        </div>

        {renderNavList(collapsed)}
        {renderFooter(collapsed, true)}
      </aside>

      {/* Mobile Compact Bar (shown < lg) */}
      <div className="lg:hidden sticky top-[74px] z-30 bg-white/95 backdrop-blur border-b border-cream-200 px-4 py-2.5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-cream-100 hover:bg-cream-200/70 text-stone-800 text-xs font-bold border border-cream-200 cursor-pointer"
        >
          <Menu className="w-4 h-4 text-[#1A3C34]" />
          <span>Menú Admin</span>
        </button>
        <span className="text-xs font-bold text-stone-900 truncate">
          {getAdminTabMeta(activeTab).title}
        </span>
        {badges.pendingOrders > 0 ? (
          <button
            type="button"
            onClick={() => onSelectTab("orders")}
            className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0 cursor-pointer"
          >
            {badges.pendingOrders} pend.
          </button>
        ) : (
          <span className="w-6 shrink-0" />
        )}
      </div>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-stone-900/45 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col border-r border-cream-200 animate-in slide-in-from-left duration-200">
            <div className="px-4 py-4 border-b border-cream-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-terracotta-500 text-white flex items-center justify-center shrink-0">
                  {isSuperAdmin ? (
                    <Crown className="w-4 h-4" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-stone-900 truncate">
                    Panel Apolena
                  </p>
                  <p className="text-[11px] text-stone-400 font-mono truncate">
                    {userEmail}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Cerrar menú"
                className="p-1.5 rounded-lg text-stone-500 hover:bg-cream-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {renderNavList(false)}
            {renderFooter(false, false)}
          </aside>
        </div>
      )}
    </>
  );
}
