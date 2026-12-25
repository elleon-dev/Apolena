"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname } from "next/navigation";
import {
  Menu,
  X,
  PackageCheck,
  User,
  ShieldCheck,
  LogOut,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Truck,
  Sparkles,
  ArrowRight,
  ShoppingBag,
  Search,
  Star,
} from "lucide-react";
import { useCart } from "@/components/CartProvider";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";
import type { AIProviderId } from "@/lib/types";
import {
  type SessionUserInfo,
  getCachedSessionUser,
  getHydrationSafeSessionUser,
  hasAuthSessionHint,
  isSessionHydratedOnClient,
  refreshSessionUser,
  setCachedSessionUser,
  subscribeSessionUser,
} from "@/lib/client-session";
import { clearSavedCreations } from "@/lib/studio-drafts";
import {
  type HeaderCatalogSnapshot,
  POPULAR_SEARCH_TERMS,
  buildPredictiveSearch,
  fetchHeaderCatalogSnapshot,
  getInitialHeaderCatalogSnapshot,
} from "@/lib/header-catalog";

export interface HeaderProps {
  currentStep?: 1 | 2 | 3;
  onReset?: () => void;
  selectedProvider?: AIProviderId;
  onOpenSettings?: () => void;
  hasActiveKey?: boolean;
  promoBannerText?: string | null;
}

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

interface ServiceMenuItem {
  id: string;
  title: string;
  shortSubtitle: string;
  description: string;
  imageSrc: string;
  imageAlt: string;
  imageObjectPosition?: string;
  href: string;
  badge: string;
  isNew?: boolean;
}

const SERVICE_MENU_ITEMS: ServiceMenuItem[] = [
  {
    id: "estilos-personalizados",
    title: "Estilos Personalizados",
    shortSubtitle: "30+ personajes icónicos en lienzo",
    description:
      "Convertimos a tu mascota en un personaje icónico sobre lienzo canvas.",
    imageSrc: "/images/quienes-somos/perro-policia.jpg",
    imageAlt:
      "Cuadro canvas 3D de perrito en estilo policía junto a la mascota real",
    imageObjectPosition: "object-[center_20%]",
    href: "/products/cuadros-personalizados",
    badge: "Más elegido",
  },
  {
    id: "cuadros-duo",
    title: "Cuadros Dúo (2 Mascotas)",
    shortSubtitle: "2 mascotas juntas en un solo cuadro",
    description:
      "Inmortaliza a tus 2 mascotas juntas en un retrato icónico eligiendo su lado.",
    imageSrc: "/images/services/cuadros-duo.webp",
    imageAlt:
      "Cuadro personalizado dúo de dos mascotas juntas estilo dinastía inca",
    imageObjectPosition: "object-center",
    href: "/products/cuadros-duo",
    badge: "2 Mascotas",
    isNew: true,
  },
  {
    id: "retrato-a-lapiz",
    title: "Retrato a Lápiz",
    shortSubtitle: "Grafito fino + nombre y dedicatoria",
    description:
      "Dibujo hiperrealista a grafito fiel a tu foto con nombre y dedicatoria.",
    imageSrc: "/images/services/retrato-a-lapiz.webp",
    imageAlt:
      "Retrato a lápiz personalizado de mascota en marco negro con nombre y dedicatoria",
    imageObjectPosition: "object-center",
    href: "/products/retrato-a-lapiz",
    badge: "Nuevo",
    isNew: true,
  },
  {
    id: "fotolienzo",
    title: "Fotolienzo",
    shortSubtitle: "Tu foto original en canvas 300 DPI",
    description:
      "Imprimimos tu fotografía favorita de tu mascota directamente en canvas.",
    imageSrc: "/images/fotolienzo/fotolienzo-home.webp",
    imageAlt:
      "Fotolienzo enmarcado de dueño abrazando a su mascota listo para decorar",
    imageObjectPosition: "object-[center_35%]",
    href: "/products/fotolienzo",
    badge: "Disponible",
  },
];

type DesktopMegaTab = "styles" | "bestsellers" | null;
type MobileDrawerView = "root" | "styles" | "bestsellers";

export function Header({ promoBannerText }: HeaderProps = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const { itemCount: cartItemCount, openDrawer: openCartDrawer } = useCart();
  const isHomePage = pathname === "/";

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [mobileView, setMobileView] = useState<MobileDrawerView>("root");
  const [activeMegaTab, setActiveMegaTab] = useState<DesktopMegaTab>(null);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  // Buscador en vivo (desktop y mobile)
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [catalog, setCatalog] = useState<HeaderCatalogSnapshot>(() =>
    getInitialHeaderCatalogSnapshot(),
  );

  // Sesión hidratada sin flash ni hydration mismatch (SSR y primer render cliente siempre idénticos)
  const [sessionUser, setSessionUser] = useState<SessionUserInfo | null>(() =>
    getHydrationSafeSessionUser(),
  );
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(false);
  const [avatarError, setAvatarError] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const megaMenuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchHeaderCatalogSnapshot().then((snap) => setCatalog(snap));
  }, []);

  useEffect(() => {
    setAvatarError(false);
  }, [sessionUser?.avatar_url]);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeSessionUser((nextUser) => {
      if (active) setSessionUser(nextUser);
    });

    const cached = getCachedSessionUser();
    if (cached !== undefined) {
      setSessionUser(cached);
    }

    const shouldVerify =
      !isSessionHydratedOnClient() &&
      (hasAuthSessionHint() || cached !== undefined);

    if (shouldVerify) {
      setIsCheckingAuth(cached === undefined);
      refreshSessionUser()
        .then((user) => {
          if (active) setSessionUser(user);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setIsCheckingAuth(false);
        });
    } else {
      setIsCheckingAuth(false);
    }

    return () => {
      active = false;
      unsubscribe();
    };
  }, [pathname]);

  // Cerrar menús al cambiar de ruta
  useEffect(() => {
    setActiveMegaTab(null);
    setIsSearchFocused(false);
    setIsDrawerOpen(false);
    setMobileView("root");
  }, [pathname]);

  // Cerrar dropdowns al hacer clic fuera o presionar Escape
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
      if (
        megaMenuRef.current &&
        !megaMenuRef.current.contains(event.target as Node)
      ) {
        setActiveMegaTab(null);
      }
      if (
        searchRef.current &&
        !searchRef.current.contains(event.target as Node)
      ) {
        setIsSearchFocused(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsUserMenuOpen(false);
        setActiveMegaTab(null);
        setIsSearchFocused(false);
        setIsDrawerOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Bloquear scroll del body cuando el drawer móvil está abierto
  useEffect(() => {
    if (!isDrawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isDrawerOpen]);

  const closeDrawer = () => {
    setIsDrawerOpen(false);
    setMobileView("root");
  };

  const toggleDrawer = () => {
    setIsDrawerOpen((prev) => {
      if (prev) setMobileView("root");
      return !prev;
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setIsSearchFocused(false);
    closeDrawer();
    router.push(q ? `/products?q=${encodeURIComponent(q)}` : "/products");
  };

  const handleLogout = async () => {
    try {
      setCachedSessionUser(null);
      clearSavedCreations();
      const supabaseSignOut = import("@/lib/supabase-browser")
        .then(({ supabaseBrowser }) => supabaseBrowser?.auth.signOut())
        .catch(() => null);
      await Promise.allSettled([
        fetch("/api/auth/logout", { method: "POST" }),
        supabaseSignOut,
      ]);
      setSessionUser(null);
      setIsUserMenuOpen(false);
      closeDrawer();
      router.push("/");
      router.refresh();
    } catch {
      window.location.href = "/";
    }
  };

  const isAdmin =
    sessionUser?.role === "admin" || sessionUser?.role === "super_admin";
  const firstName = sessionUser?.name
    ? sessionUser.name.replace(/\s*\(.*?\)\s*/g, "").split(" ")[0]
    : sessionUser?.email?.split("@")[0] || "Mi Cuenta";
  const initials = getInitials(sessionUser?.name, sessionUser?.email);

  const predictiveSearch = buildPredictiveSearch(searchQuery, catalog);
  const hasSearchQuery = searchQuery.trim().length > 0;

  return (
    <header className="sticky top-0 z-50 transition-all shadow-xs bg-[#FFFBF2]">
      {/* Filete dorado sutil */}
      {ENABLE_HOLIDAY_THEME && (
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-[#174B3D] via-[#e2c287] to-[#174B3D]"
        />
      )}

      {/* 1. Barra Superior de Anuncio */}
      <div className="bg-[#0e362b] text-white py-1.5 sm:py-2 px-3 sm:px-4 text-center border-b border-[#c6a26c]/25">
        <div className="max-w-7xl mx-auto flex items-center justify-center gap-x-4 text-[10px] sm:text-xs font-bold tracking-[0.07em] uppercase">
          {promoBannerText ? (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Sparkles className="w-3.5 h-3.5 text-[#f0d59c] shrink-0" />
              <span>{promoBannerText}</span>
            </span>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Truck className="w-3.5 h-3.5 text-[#c6a26c] shrink-0" />
                <span>Delivery incluido en Lima Metropolitana</span>
              </span>
              <span className="hidden md:inline text-[#c6a26c]/60">·</span>
              <span className="hidden md:inline-flex items-center gap-1.5 whitespace-nowrap text-white/90">
                <Sparkles className="w-3.5 h-3.5 text-[#f0d59c] shrink-0" />
                <span>Vista previa gratis antes de pagar</span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* 2. FILA PRINCIPAL (Logo · Buscador Inteligente · Reseñas · Cuenta · Carrito) */}
      <div className="bg-[#FFFBF2] text-[#174B3D] border-b border-[#E8DEC8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 lg:h-[68px] gap-3 lg:gap-6">
            {/* Logotipo Oficial Apolena */}
            <Link
              href="/"
              className="flex items-center gap-3 group py-1 shrink-0"
            >
              <div className="relative w-36 h-9 sm:w-44 sm:h-11 transition-transform duration-300 group-hover:scale-[1.03]">
                <Image
                  src="/logo-green.png"
                  alt="Apolena — Retratos Personalizados de Mascotas"
                  fill
                  sizes="(min-width: 640px) 176px, 144px"
                  className="object-contain object-left"
                  priority
                />
              </div>
            </Link>

            {/* Buscador Central Desktop (Estilo Crown & Paw) */}
            <div
              ref={searchRef}
              className="hidden lg:block relative flex-1 max-w-xl"
            >
              <form onSubmit={handleSearchSubmit} className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                <input
                  type="text"
                  inputMode="search"
                  value={searchQuery}
                  onFocus={() => {
                    setIsSearchFocused(true);
                    setActiveMegaTab(null);
                    setIsUserMenuOpen(false);
                  }}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setIsSearchFocused(true);
                    setActiveMegaTab(null);
                  }}
                  placeholder='Busca estilos o productos; prueba "navidad", "policía", "lápiz"...'
                  aria-label="Buscar estilos o productos en Apolena"
                  className="w-full h-10 pl-10 pr-9 rounded-full bg-[#FAF4E8] hover:bg-[#F6EEDD] focus:bg-white border border-[#E5D7C0] focus:border-[#174B3D] text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full text-stone-400 hover:text-stone-700 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              {/* Panel Predictivo de 2 Columnas (Estilo Crown & Paw) */}
              {isSearchFocused && !activeMegaTab && (
                <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2.5 w-[740px] max-w-[92vw] bg-white rounded-3xl shadow-[0_28px_64px_rgba(23,75,61,0.18)] border border-[#E6D7BE] overflow-hidden z-[60] animate-in fade-in slide-in-from-top-1 duration-150">
                  {hasSearchQuery && predictiveSearch.items.length === 0 ? (
                    /* Estado vacío útil con búsquedas populares clicables + CTA */
                    <div className="p-6 sm:p-7 space-y-4">
                      <p className="text-sm text-stone-700">
                        No encontramos resultados para{" "}
                        <strong className="text-stone-950">
                          {searchQuery.trim()}
                        </strong>
                        .
                      </p>
                      <div className="space-y-2.5">
                        <p className="text-xs text-stone-500 font-medium">
                          Prueba con alguna de estas búsquedas populares:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {POPULAR_SEARCH_TERMS.map((term) => (
                            <button
                              key={term}
                              type="button"
                              onClick={() => setSearchQuery(term)}
                              className="px-3.5 py-1.5 rounded-lg bg-[#FAF5EB] hover:bg-[#F2E6D2] border border-[#E8DEC8] text-xs font-semibold text-stone-700 hover:text-[#174B3D] transition-colors cursor-pointer"
                            >
                              {term}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="pt-1">
                        <Link
                          href="/products"
                          onClick={() => {
                            setIsSearchFocused(false);
                            setSearchQuery("");
                          }}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] text-white text-xs font-bold uppercase tracking-wider shadow-xs transition-colors"
                        >
                          <span>Ver todos los productos</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#f0d59c]" />
                        </Link>
                      </div>
                    </div>
                  ) : (
                    /* Resultados en 2 columnas: Sugerencias/Categorías/Páginas (izq.) + Grid visual con precios (der.) */
                    <div className="grid grid-cols-12">
                      {/* Columna izquierda */}
                      <div className="col-span-4 bg-[#FFFDF9] border-r border-[#F0E6D6] p-5 space-y-5">
                        {/* Sugerencias populares */}
                        <div className="space-y-2">
                          <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-stone-400">
                            {hasSearchQuery
                              ? "Sugerencias"
                              : "Búsquedas populares"}
                          </span>
                          <div className="space-y-1">
                            {predictiveSearch.suggestions.map((sug) => (
                              <button
                                key={sug}
                                type="button"
                                onClick={() => setSearchQuery(sug)}
                                className="w-full flex items-center gap-2 py-1 text-left text-xs font-medium text-stone-700 hover:text-[#174B3D] transition-colors cursor-pointer"
                              >
                                <Search className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                                <span className="truncate">{sug}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Categorías */}
                        <div className="space-y-2 pt-3 border-t border-[#F0E6D6]">
                          <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-stone-400">
                            Categorías
                          </span>
                          <div className="space-y-1.5">
                            {predictiveSearch.categories.map((cat) => (
                              <Link
                                key={cat.id}
                                href={cat.href}
                                onClick={() => {
                                  setIsSearchFocused(false);
                                  setSearchQuery("");
                                }}
                                className="block text-xs font-semibold text-stone-700 hover:text-[#174B3D] truncate transition-colors"
                              >
                                {cat.label}
                              </Link>
                            ))}
                          </div>
                        </div>

                        {/* Páginas útiles */}
                        <div className="space-y-2 pt-3 border-t border-[#F0E6D6]">
                          <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-stone-400">
                            Accesos rápidos
                          </span>
                          <div className="space-y-1.5">
                            {predictiveSearch.pages.map((pg) => (
                              <Link
                                key={pg.href}
                                href={pg.href}
                                onClick={() => setIsSearchFocused(false)}
                                className="flex items-center gap-1.5 text-[11.5px] font-medium text-stone-600 hover:text-[#174B3D] transition-colors"
                              >
                                <ArrowRight className="w-3 h-3 text-[#c6a26c] shrink-0" />
                                <span className="truncate">{pg.label}</span>
                              </Link>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Columna derecha: Grid visual de productos y estilos */}
                      <div className="col-span-8 p-5 flex flex-col justify-between space-y-4">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-stone-400">
                              {hasSearchQuery
                                ? `Productos y estilos (${predictiveSearch.items.length})`
                                : "Productos destacados"}
                            </span>
                            <Link
                              href={
                                hasSearchQuery
                                  ? `/products?q=${encodeURIComponent(searchQuery.trim())}`
                                  : "/products"
                              }
                              onClick={() => setIsSearchFocused(false)}
                              className="text-[11px] font-bold text-[#9B1C24] hover:underline inline-flex items-center gap-1"
                            >
                              <span>Ver todo</span>
                              <ArrowRight className="w-3 h-3" />
                            </Link>
                          </div>

                          <div className="grid grid-cols-3 gap-3.5">
                            {predictiveSearch.items.slice(0, 3).map((item) => (
                              <Link
                                key={item.id}
                                href={item.href}
                                onClick={() => {
                                  setIsSearchFocused(false);
                                  setSearchQuery("");
                                }}
                                className="group space-y-2 text-left"
                              >
                                <div className="relative aspect-[4/5] rounded-2xl overflow-hidden bg-[#FAF4E8] border border-[#EDE3D2] group-hover:border-[#c6a26c] transition-all">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={item.imageSrc}
                                    alt={item.title}
                                    className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                                  />
                                  {item.badge && (
                                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#174B3D]/90 text-[#f4dcab] text-[9px] font-extrabold uppercase">
                                      {item.badge}
                                    </span>
                                  )}
                                </div>
                                <div className="space-y-0.5 leading-snug">
                                  <p className="text-xs font-bold text-stone-900 group-hover:text-[#174B3D] line-clamp-1">
                                    {item.title}
                                  </p>
                                  <p className="text-[10.5px] text-stone-500 line-clamp-2">
                                    {item.subtitle}
                                  </p>
                                  {typeof item.pricePen === "number" && (
                                    <div className="pt-0.5 flex items-baseline gap-1.5">
                                      <span className="text-xs font-extrabold text-[#174B3D] tabular-nums">
                                        Desde S/ {item.pricePen}
                                      </span>
                                      {item.compareAtPen && (
                                        <span className="text-[10px] text-stone-400 line-through tabular-nums">
                                          S/ {item.compareAtPen}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </Link>
                            ))}
                          </div>
                        </div>

                        {predictiveSearch.items.length > 3 && (
                          <div className="pt-3 border-t border-[#F0E6D6] flex items-center justify-between gap-2">
                            <span className="text-[11px] text-stone-500">
                              +{predictiveSearch.items.length - 3} estilos más
                              coinciden con tu búsqueda
                            </span>
                            <Link
                              href={`/products?q=${encodeURIComponent(searchQuery.trim())}`}
                              onClick={() => setIsSearchFocused(false)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FAF5EB] hover:bg-[#F2E6D2] border border-[#E6D7BE] text-[11px] font-bold text-[#174B3D]"
                            >
                              <span>Ver todos los resultados</span>
                              <ArrowRight className="w-3 h-3" />
                            </Link>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Acciones Derecha Desktop */}
            <div className="hidden lg:flex items-center gap-3.5 shrink-0">
              <Link
                href={isHomePage ? "#resenas" : "/#resenas"}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#174B3D] hover:text-[#94713F] transition-colors whitespace-nowrap"
              >
                <Star className="w-3.5 h-3.5 fill-[#c6a26c] text-[#c6a26c]" />
                <span>5.0 reseñas</span>
              </Link>

              {/* AVATAR DEL USUARIO (INALTERABLE según instrucción explícita) */}
              {sessionUser ? (
                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setIsUserMenuOpen((prev) => !prev);
                      setIsSearchFocused(false);
                      setActiveMegaTab(null);
                    }}
                    className="flex items-center gap-2.5 bg-[#123B30] hover:bg-[#0E2F26] border border-[#c6a26c] pl-1.5 pr-3.5 py-1.5 rounded-full shadow-sm transition-all cursor-pointer"
                    aria-label="Menú de usuario"
                  >
                    <div className="relative w-8 h-8 rounded-full overflow-hidden border-2 border-[#c6a26c] bg-[#c6a26c] text-[#174B3D] flex items-center justify-center font-extrabold text-xs shrink-0">
                      {sessionUser.avatar_url && !avatarError ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={sessionUser.avatar_url}
                          alt=""
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarError(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{initials}</span>
                      )}
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#174B3D]" />
                    </div>
                    <div className="flex flex-col items-start text-left max-w-[110px]">
                      <span className="text-xs font-bold text-white leading-tight truncate w-full">
                        {firstName}
                      </span>
                      <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#c6a26c] leading-none mt-0.5">
                        {sessionUser.role === "super_admin"
                          ? "SUPER ADMIN"
                          : sessionUser.role === "admin"
                            ? "ADMIN"
                            : "EN LÍNEA"}
                      </span>
                    </div>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#c6a26c] transition-transform ${
                        isUserMenuOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {isUserMenuOpen && (
                    <div className="absolute right-0 mt-2.5 w-64 bg-[#FFFBF2] text-[#141414] rounded-2xl shadow-xl border border-[#c6a26c]/40 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                      <div className="px-4 py-3 border-b border-[#E8DEC8] flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-[#c6a26c] bg-[#174B3D] text-white flex items-center justify-center font-bold text-sm shrink-0">
                          {sessionUser.avatar_url && !avatarError ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={sessionUser.avatar_url}
                              alt=""
                              referrerPolicy="no-referrer"
                              onError={() => setAvatarError(true)}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span>{initials}</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-[#174B3D] truncate">
                            {sessionUser.name || firstName}
                          </p>
                          <p className="text-xs text-stone-500 truncate">
                            {sessionUser.email}
                          </p>
                        </div>
                      </div>

                      <div className="py-1.5">
                        <Link
                          href="/profile"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-[#FAF0E4] hover:text-[#174B3D] transition-colors"
                        >
                          <User className="w-4 h-4 text-[#c6a26c]" />
                          <span>Mi Perfil</span>
                        </Link>
                        <Link
                          href="/orders"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-[#FAF0E4] hover:text-[#174B3D] transition-colors"
                        >
                          <PackageCheck className="w-4 h-4 text-[#c6a26c]" />
                          <span>Mis Órdenes y Seguimiento</span>
                        </Link>
                        {isAdmin && (
                          <Link
                            href="/dashboard"
                            onClick={() => setIsUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-bold text-[#174B3D] bg-[#174B3D]/5 hover:bg-[#174B3D]/10 transition-colors"
                          >
                            <ShieldCheck className="w-4 h-4 text-[#174B3D]" />
                            <span>Dashboard Administrador</span>
                          </Link>
                        )}
                      </div>

                      <div className="pt-1 border-t border-[#E8DEC8]">
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 transition-colors text-left cursor-pointer"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>Cerrar Sesión</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : isCheckingAuth ? (
                <div className="w-24 h-9 rounded-full bg-[#EFE7D8] animate-pulse" />
              ) : (
                <Link
                  href="/auth/login"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#D9C7AE] bg-white hover:bg-[#FAF0E4] text-xs font-bold text-[#174B3D] transition-colors whitespace-nowrap"
                >
                  <User className="w-3.5 h-3.5 text-[#94713F]" />
                  <span>Cuenta</span>
                </Link>
              )}

              {/* Botón Carrito Desktop */}
              <button
                type="button"
                onClick={openCartDrawer}
                aria-label="Abrir carrito"
                className="relative w-10 h-10 rounded-full bg-white hover:bg-[#FAF0E4] border border-[#D9C7AE] text-[#174B3D] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <ShoppingBag className="w-4 h-4" />
                {cartItemCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#9B1C24] text-white text-[10px] font-extrabold flex items-center justify-center shadow-xs">
                    {cartItemCount}
                  </span>
                )}
              </button>
            </div>

            {/* Acciones Derecha Mobile */}
            <div className="flex lg:hidden items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openCartDrawer}
                aria-label="Abrir carrito"
                className="relative w-9 h-9 rounded-full bg-white border border-[#D9C7AE] text-[#174B3D] flex items-center justify-center"
              >
                <ShoppingBag className="w-4 h-4" />
                {cartItemCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#9B1C24] text-white text-[9.5px] font-extrabold flex items-center justify-center">
                    {cartItemCount}
                  </span>
                )}
              </button>

              {sessionUser ? (
                <Link
                  href={isAdmin ? "/dashboard" : "/orders"}
                  aria-label="Mi cuenta"
                  className="w-9 h-9 rounded-full overflow-hidden border-2 border-[#c6a26c] bg-[#174B3D] text-white flex items-center justify-center text-xs font-bold"
                >
                  {sessionUser.avatar_url && !avatarError ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={sessionUser.avatar_url}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{initials}</span>
                  )}
                </Link>
              ) : (
                <Link
                  href="/auth/login"
                  aria-label="Ingresar"
                  className="w-9 h-9 rounded-full bg-white border border-[#D9C7AE] text-[#174B3D] flex items-center justify-center"
                >
                  <User className="w-4 h-4" />
                </Link>
              )}

              <button
                type="button"
                onClick={toggleDrawer}
                aria-label={isDrawerOpen ? "Cerrar menú" : "Abrir menú"}
                className="p-2 rounded-xl text-[#174B3D] hover:bg-[#FAF0E4] transition-colors cursor-pointer"
              >
                {isDrawerOpen ? (
                  <X className="w-6 h-6" />
                ) : (
                  <Menu className="w-6 h-6" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. FILA SECUNDARIA DESKTOP: Categorías Directas en 1 sola línea + Mega-Menú 4 columnas (Estilo Crown & Paw) */}
      <div
        ref={megaMenuRef}
        onMouseLeave={() => setActiveMegaTab(null)}
        className="hidden lg:block relative bg-white border-b border-[#E8DEC8]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-12 gap-4">
            <nav
              aria-label="Categorías de productos"
              className="flex items-center gap-5 xl:gap-7 min-w-0"
            >
              {/* Los más vendidos */}
              <button
                type="button"
                onMouseEnter={() => {
                  setIsSearchFocused(false);
                  setIsUserMenuOpen(false);
                  setActiveMegaTab("bestsellers");
                }}
                onClick={() => {
                  setIsSearchFocused(false);
                  setIsUserMenuOpen(false);
                  setActiveMegaTab((prev) =>
                    prev === "bestsellers" ? null : "bestsellers",
                  );
                }}
                className={`relative h-12 inline-flex items-center whitespace-nowrap shrink-0 text-[13px] font-bold transition-colors cursor-pointer ${
                  activeMegaTab === "bestsellers"
                    ? "text-[#9B1C24]"
                    : "text-[#9B1C24] hover:text-[#7A141B]"
                }`}
              >
                <span>Los más vendidos</span>
                {activeMegaTab === "bestsellers" && (
                  <span className="absolute bottom-0 inset-x-0 h-[2.5px] bg-[#9B1C24] rounded-full" />
                )}
              </button>

              {/* Retratos de mascotas (Mega-menú principal) */}
              <button
                type="button"
                onMouseEnter={() => {
                  setIsSearchFocused(false);
                  setIsUserMenuOpen(false);
                  setActiveMegaTab("styles");
                }}
                onClick={() => {
                  setIsSearchFocused(false);
                  setIsUserMenuOpen(false);
                  setActiveMegaTab((prev) =>
                    prev === "styles" ? null : "styles",
                  );
                }}
                className={`relative h-12 inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-[13px] font-semibold transition-colors cursor-pointer ${
                  activeMegaTab === "styles" ||
                  pathname.startsWith("/products/cuadros-personalizados")
                    ? "text-[#174B3D] font-bold"
                    : "text-stone-700 hover:text-[#174B3D]"
                }`}
              >
                <span>Retratos de mascotas</span>
                {(activeMegaTab === "styles" ||
                  pathname.startsWith("/products/cuadros-personalizados")) && (
                  <span className="absolute bottom-0 inset-x-0 h-[2.5px] bg-[#9B1C24] rounded-full" />
                )}
              </button>

              {/* Cuadros Dúo (2 Mascotas) */}
              <Link
                href="/products/cuadros-duo"
                onMouseEnter={() => setActiveMegaTab(null)}
                className={`relative h-12 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-[13px] font-semibold transition-colors ${
                  pathname.startsWith("/products/cuadros-duo")
                    ? "text-[#174B3D] font-bold"
                    : "text-stone-700 hover:text-[#174B3D]"
                }`}
              >
                <span>Cuadros Dúo</span>
                <span
                  aria-label="Nuevo"
                  className="w-1.5 h-1.5 rounded-full bg-[#9B1C24] shrink-0"
                />
                {pathname.startsWith("/products/cuadros-duo") && (
                  <span className="absolute bottom-0 inset-x-0 h-[2.5px] bg-[#9B1C24] rounded-full" />
                )}
              </Link>

              {/* Retrato a Lápiz */}
              <Link
                href="/products/retrato-a-lapiz"
                onMouseEnter={() => setActiveMegaTab(null)}
                className={`relative h-12 inline-flex items-center whitespace-nowrap shrink-0 text-[13px] font-semibold transition-colors ${
                  pathname.startsWith("/products/retrato-a-lapiz")
                    ? "text-[#174B3D] font-bold"
                    : "text-stone-700 hover:text-[#174B3D]"
                }`}
              >
                <span>Retrato a Lápiz</span>
                {pathname.startsWith("/products/retrato-a-lapiz") && (
                  <span className="absolute bottom-0 inset-x-0 h-[2.5px] bg-[#9B1C24] rounded-full" />
                )}
              </Link>

              {/* Fotolienzo */}
              <Link
                href="/products/fotolienzo"
                onMouseEnter={() => setActiveMegaTab(null)}
                className={`relative h-12 inline-flex items-center whitespace-nowrap shrink-0 text-[13px] font-semibold transition-colors ${
                  pathname.startsWith("/products/fotolienzo")
                    ? "text-[#174B3D] font-bold"
                    : "text-stone-700 hover:text-[#174B3D]"
                }`}
              >
                <span>Fotolienzo</span>
                {pathname.startsWith("/products/fotolienzo") && (
                  <span className="absolute bottom-0 inset-x-0 h-[2.5px] bg-[#9B1C24] rounded-full" />
                )}
              </Link>

              {/* Catálogo completo */}
              <Link
                href="/products"
                onMouseEnter={() => setActiveMegaTab(null)}
                className={`relative h-12 inline-flex items-center whitespace-nowrap shrink-0 text-[13px] font-semibold transition-colors ${
                  pathname === "/products"
                    ? "text-[#174B3D] font-bold"
                    : "text-stone-700 hover:text-[#174B3D]"
                }`}
              >
                <span>Todos los productos</span>
                {pathname === "/products" && (
                  <span className="absolute bottom-0 inset-x-0 h-[2.5px] bg-[#9B1C24] rounded-full" />
                )}
              </Link>

              {/* Tracking */}
              <Link
                href="/track"
                onMouseEnter={() => setActiveMegaTab(null)}
                className="h-12 inline-flex items-center whitespace-nowrap shrink-0 text-[13px] font-semibold text-stone-600 hover:text-[#174B3D] transition-colors"
              >
                Tracking
              </Link>

              {/* Quiénes Somos */}
              <Link
                href="/quienes-somos"
                onMouseEnter={() => setActiveMegaTab(null)}
                className="hidden xl:inline-flex h-12 items-center whitespace-nowrap shrink-0 text-[13px] font-semibold text-stone-600 hover:text-[#174B3D] transition-colors"
              >
                Quiénes Somos
              </Link>
            </nav>

            {/* CTA Principal Derecha */}
            <Link
              href="/products/cuadros-personalizados"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#174B3D] hover:bg-[#0E2F26] text-white text-xs font-bold shadow-xs transition-all whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#f0d59c]" />
              <span>Crear mi retrato</span>
            </Link>
          </div>
        </div>

        {/* MEGA-MENÚ ANCHO COMPLETO 4 COLUMNAS (ESTILO CROWN & PAW) */}
        {activeMegaTab && (
          <div className="absolute left-0 right-0 top-full bg-white border-b border-[#E6D7BE] shadow-[0_28px_60px_rgba(23,75,61,0.16)] z-50 animate-in fade-in slide-in-from-top-1 duration-150">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
              {activeMegaTab === "styles" ? (
                <div className="grid grid-cols-12 gap-6 items-start">
                  {/* Columna 1 (5 cols): Comprar por Estilo */}
                  <div className="col-span-5 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-stone-500">
                        Comprar por estilo
                      </span>
                      <Link
                        href="/products"
                        onClick={() => setActiveMegaTab(null)}
                        className="text-xs font-bold text-[#9B1C24] hover:underline inline-flex items-center gap-1"
                      >
                        <span>Ver todos los retratos</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                    <div className="grid grid-cols-4 gap-3">
                      {catalog.categories.slice(0, 8).map((cat) => (
                        <Link
                          key={cat.id}
                          href={cat.href}
                          onClick={() => setActiveMegaTab(null)}
                          className="group space-y-1.5 text-left"
                        >
                          <div className="relative aspect-square rounded-xl overflow-hidden bg-[#FAF4E8] border border-[#EDE3D2] group-hover:border-[#c6a26c] transition-all">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={cat.imageSrc}
                              alt={cat.label}
                              className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                            />
                          </div>
                          <p className="text-[11px] font-semibold text-stone-800 group-hover:text-[#174B3D] leading-snug line-clamp-2">
                            {cat.label}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </div>

                  {/* Columna 2 (3 cols): Comprar por Formato */}
                  <div className="col-span-3 space-y-3.5 border-l border-[#F0E6D6] pl-5">
                    <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-stone-500">
                      Comprar por formato
                    </span>
                    <div className="space-y-2.5">
                      {SERVICE_MENU_ITEMS.map((service) => (
                        <Link
                          key={service.id}
                          href={service.href}
                          onClick={() => setActiveMegaTab(null)}
                          className="group flex items-center gap-3 p-1.5 -mx-1.5 rounded-xl hover:bg-[#FAF5EB] transition-colors"
                        >
                          <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-[#F2E9D9] border border-[#E8DEC8] shrink-0">
                            <Image
                              src={service.imageSrc}
                              alt={service.imageAlt}
                              fill
                              sizes="48px"
                              className={`object-cover ${service.imageObjectPosition || "object-center"}`}
                            />
                          </div>
                          <div className="min-w-0 leading-tight">
                            <span className="text-xs font-bold text-[#174B3D] group-hover:text-[#9B1C24] block truncate">
                              {service.title}
                            </span>
                            <span className="text-[11px] text-stone-500 block mt-0.5 line-clamp-2">
                              {service.shortSubtitle}
                            </span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>

                  {/* Columna 3 (2 cols): ¿Cuántas mascotas? (Estilo Crown & Paw) */}
                  <div className="col-span-2 space-y-3 border-l border-[#F0E6D6] pl-5">
                    <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-stone-500">
                      ¿Cuántas mascotas?
                    </span>
                    <div className="space-y-2">
                      <Link
                        href="/products/cuadros-personalizados"
                        onClick={() => setActiveMegaTab(null)}
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-[#E6D7BE] hover:border-[#174B3D] hover:bg-[#FAF5EB] text-xs font-semibold text-stone-800 hover:text-[#174B3D] transition-all"
                      >
                        <span>Una mascota</span>
                        <span className="flex items-center gap-0.5" aria-hidden="true">
                          <span className="w-1.5 h-1.5 rounded-full bg-stone-500" />
                        </span>
                      </Link>

                      <Link
                        href="/products/cuadros-duo"
                        onClick={() => setActiveMegaTab(null)}
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-[#174B3D]/35 bg-[#174B3D]/[0.04] hover:border-[#174B3D] hover:bg-[#174B3D]/10 text-xs font-bold text-[#174B3D] transition-all"
                      >
                        <span>Dos mascotas</span>
                        <span className="flex items-center gap-0.5" aria-hidden="true">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#174B3D]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#174B3D]" />
                        </span>
                      </Link>

                      <Link
                        href="/products/retrato-a-lapiz"
                        onClick={() => setActiveMegaTab(null)}
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-[#E6D7BE] hover:border-[#174B3D] hover:bg-[#FAF5EB] text-xs font-semibold text-stone-800 hover:text-[#174B3D] transition-all"
                      >
                        <span>1 o más a lápiz</span>
                        <span className="flex items-center gap-0.5" aria-hidden="true">
                          <span className="w-1.5 h-1.5 rounded-full bg-stone-500" />
                          <span className="w-1.5 h-1.5 rounded-full bg-stone-500" />
                          <span className="w-1.5 h-1.5 rounded-full bg-stone-500" />
                        </span>
                      </Link>
                    </div>

                    <Link
                      href="/products/fotolienzo"
                      onClick={() => setActiveMegaTab(null)}
                      className="inline-flex items-center gap-1 pt-1 text-[11px] font-semibold text-[#9B1C24] hover:underline leading-snug"
                    >
                      <span>¿Foto con humanos? Ver Fotolienzo →</span>
                    </Link>
                  </div>

                  {/* Columna 4 (2 cols): Tarjeta Destacada Editorial (Nuevo Cuadros Dúo) */}
                  <div className="col-span-2">
                    <Link
                      href="/products/cuadros-duo"
                      onClick={() => setActiveMegaTab(null)}
                      className="group block h-full rounded-2xl bg-[#174B3D] hover:bg-[#123B30] text-white p-4 space-y-3.5 transition-colors shadow-md"
                    >
                      <div className="space-y-2">
                        <span className="inline-flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-[#f0d59c]">
                          <Sparkles className="w-3 h-3" />
                          <span>Nuevo · 2 Mascotas</span>
                        </span>
                        <h3 className="font-serif text-lg font-bold leading-snug">
                          Cuadros Dúo
                        </h3>
                        <p className="text-[11.5px] text-white/80 leading-relaxed">
                          Dos mascotas juntas en una sola obra épica. Elige qué mascota va a cada lado.
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#f0d59c] underline underline-offset-4 group-hover:gap-1.5 transition-all">
                        <span>Crear Cuadro Dúo</span>
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    </Link>
                  </div>
                </div>
              ) : (
                /* Tab: Los más vendidos */
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-stone-500">
                      Los más pedidos de Apolena
                    </span>
                    <Link
                      href="/products"
                      onClick={() => setActiveMegaTab(null)}
                      className="text-xs font-bold text-[#9B1C24] hover:underline inline-flex items-center gap-1"
                    >
                      <span>Ver catálogo completo</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                  <div className="grid grid-cols-6 gap-4">
                    {catalog.bestSellers.slice(0, 6).map((item) => (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={() => setActiveMegaTab(null)}
                        className="group space-y-2"
                      >
                        <div className="relative aspect-[4/5] rounded-2xl overflow-hidden bg-[#FAF4E8] border border-[#EDE3D2] group-hover:border-[#c6a26c] transition-all">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.imageSrc}
                            alt={item.title}
                            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                          />
                          {item.badge && (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#9B1C24] text-white text-[9px] font-extrabold uppercase">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <div className="leading-tight">
                          <p className="text-xs font-bold text-stone-900 group-hover:text-[#174B3D] truncate">
                            {item.title}
                          </p>
                          <p className="text-[10.5px] text-stone-500 truncate mt-0.5">
                            {item.subtitle}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Pie de enlaces de confianza del Mega-Menú */}
            <div className="border-t border-[#F0E6D6] bg-[#FFFBF2]">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-end gap-6 text-[11px] font-semibold text-[#9B1C24]">
                <Link
                  href="/#como-funciona"
                  onClick={() => setActiveMegaTab(null)}
                  className="hover:underline underline-offset-4"
                >
                  Cómo funciona
                </Link>
                <Link
                  href="/track"
                  onClick={() => setActiveMegaTab(null)}
                  className="hover:underline underline-offset-4"
                >
                  Rastrear mi pedido
                </Link>
                <Link
                  href="/contacto"
                  onClick={() => setActiveMegaTab(null)}
                  className="hover:underline underline-offset-4"
                >
                  Ayuda y contacto
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* 4. MENÚ MOBILE TIPO DRAWER DRILL-DOWN (ESTILO CROWN & PAW)        */}
      {/* ================================================================= */}
      {isDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-xs transition-opacity"
            onClick={closeDrawer}
          />

          <div
            className="fixed inset-y-0 left-0 w-[88vw] max-w-[360px] bg-white text-[#141414] shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-left duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecera del Drawer según vista actual */}
            <div className="px-4 h-14 border-b border-[#EFE6D6] flex items-center justify-between shrink-0 bg-white">
              {mobileView === "root" ? (
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Cerrar menú"
                  className="w-9 h-9 rounded-full hover:bg-cream-100 text-stone-700 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMobileView("root")}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#174B3D] px-2 py-1.5 rounded-lg hover:bg-[#FAF5EB] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Menú</span>
                </button>
              )}

              <span className="text-sm font-bold text-[#174B3D]">
                {mobileView === "root"
                  ? "Menú"
                  : mobileView === "styles"
                    ? "Estilos y Retratos"
                    : "Los más vendidos"}
              </span>

              <div className="w-9" />
            </div>

            {/* Contenido scrollable del Drawer */}
            <div className="flex-1 overflow-y-auto">
              {/* VISTA 1: MENÚ PRINCIPAL */}
              {mobileView === "root" && (
                <div className="p-4 space-y-4">
                  {/* Buscador móvil en vivo */}
                  <form onSubmit={handleSearchSubmit} className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                    <input
                      type="text"
                      inputMode="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Busca estilos o productos..."
                      className="w-full h-10 pl-10 pr-9 rounded-full bg-[#FAF5EB] border border-[#E5D7C0] focus:border-[#174B3D] focus:bg-white text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        aria-label="Limpiar"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </form>

                  {/* Resultados de búsqueda instantáneos dentro del drawer */}
                  {hasSearchQuery ? (
                    predictiveSearch.items.length > 0 ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                          {predictiveSearch.items.slice(0, 4).map((res) => (
                            <Link
                              key={res.id}
                              href={res.href}
                              onClick={closeDrawer}
                              className="space-y-1.5"
                            >
                              <div className="relative aspect-[4/5] rounded-2xl overflow-hidden bg-[#FAF4E8] border border-[#EDE3D2]">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={res.imageSrc}
                                  alt={res.title}
                                  className="w-full h-full object-cover object-top"
                                />
                              </div>
                              <div className="leading-tight">
                                <p className="text-xs font-bold text-[#174B3D] truncate">
                                  {res.title}
                                </p>
                                {typeof res.pricePen === "number" && (
                                  <p className="text-[11px] font-extrabold text-stone-800 mt-0.5 tabular-nums">
                                    Desde S/ {res.pricePen}
                                  </p>
                                )}
                              </div>
                            </Link>
                          ))}
                        </div>
                        <Link
                          href={`/products?q=${encodeURIComponent(searchQuery.trim())}`}
                          onClick={closeDrawer}
                          className="w-full py-2.5 rounded-full bg-[#174B3D] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <span>Ver todos los resultados</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#f0d59c]" />
                        </Link>
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl bg-[#FFFDF9] border border-[#EDE3D2] space-y-3">
                        <p className="text-xs text-stone-600">
                          No encontramos resultados para{" "}
                          <strong className="text-stone-900">
                            {searchQuery.trim()}
                          </strong>
                          . Prueba con:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {POPULAR_SEARCH_TERMS.map((term) => (
                            <button
                              key={term}
                              type="button"
                              onClick={() => setSearchQuery(term)}
                              className="px-2.5 py-1 rounded-lg bg-[#FAF5EB] border border-[#E8DEC8] text-[11px] font-semibold text-[#174B3D] cursor-pointer"
                            >
                              {term}
                            </button>
                          ))}
                        </div>
                        <Link
                          href="/products"
                          onClick={closeDrawer}
                          className="w-full py-2.5 rounded-full bg-[#174B3D] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <span>Ver todos los productos</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#f0d59c]" />
                        </Link>
                      </div>
                    )
                  ) : (
                    /* Lista visual con miniaturas (idéntica a Crown & Paw mobile) */
                    <div className="divide-y divide-[#F1E8D8]">
                      <button
                        type="button"
                        onClick={() => setMobileView("bestsellers")}
                        className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/images/quienes-somos/perro-policia.jpg"
                            alt="Los más vendidos"
                            className="w-11 h-11 rounded-xl object-cover border border-[#E8DEC8] shrink-0"
                          />
                          <span className="text-sm font-bold text-[#9B1C24] truncate">
                            Los más vendidos
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setMobileView("styles")}
                        className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/images/services/estilos-personalizados.jpg"
                            alt="Estilos y Retratos"
                            className="w-11 h-11 rounded-xl object-cover border border-[#E8DEC8] shrink-0"
                          />
                          <span className="text-sm font-bold text-stone-900 truncate">
                            Estilos y Retratos
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
                      </button>

                      <Link
                        href="/products/cuadros-duo"
                        onClick={closeDrawer}
                        className="w-full py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/images/services/cuadros-duo.webp"
                            alt="Cuadros Dúo (2 Mascotas)"
                            className="w-11 h-11 rounded-xl object-cover border border-[#E8DEC8] shrink-0"
                          />
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-bold text-stone-900 truncate">
                              Cuadros Dúo
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#174B3D] text-[#f4dcab] text-[9px] font-extrabold uppercase shrink-0">
                              2 Mascotas
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
                      </Link>

                      <Link
                        href="/products/retrato-a-lapiz"
                        onClick={closeDrawer}
                        className="w-full py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/images/services/retrato-a-lapiz.webp"
                            alt="Retrato a Lápiz"
                            className="w-11 h-11 rounded-xl object-cover border border-[#E8DEC8] shrink-0"
                          />
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-bold text-stone-900 truncate">
                              Retrato a Lápiz
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#9B1C24] text-white text-[9px] font-extrabold uppercase shrink-0">
                              Nuevo
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
                      </Link>

                      <Link
                        href="/products/fotolienzo"
                        onClick={closeDrawer}
                        className="w-full py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/images/fotolienzo/fotolienzo-home.webp"
                            alt="Fotolienzo"
                            className="w-11 h-11 rounded-xl object-cover border border-[#E8DEC8] shrink-0"
                          />
                          <span className="text-sm font-bold text-stone-900 truncate">
                            Fotolienzo
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
                      </Link>

                      <Link
                        href="/products"
                        onClick={closeDrawer}
                        className="w-full py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-xl bg-[#FAF4E8] border border-[#E8DEC8] text-[#174B3D] flex items-center justify-center shrink-0">
                            <Sparkles className="w-4 h-4 text-[#c6a26c]" />
                          </div>
                          <span className="text-sm font-bold text-[#174B3D] truncate">
                            Todos los productos
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
                      </Link>
                    </div>
                  )}

                  {/* Enlaces de confianza inferiores (estilo Crown & Paw) */}
                  <div className="pt-4 border-t border-[#EFE6D6] space-y-2.5 text-xs font-semibold text-[#9B1C24]">
                    <Link
                      href={isHomePage ? "#resenas" : "/#resenas"}
                      onClick={closeDrawer}
                      className="flex items-center gap-1.5 hover:underline underline-offset-4"
                    >
                      <Star className="w-3.5 h-3.5 fill-[#9B1C24] text-[#9B1C24]" />
                      <span>5.0 en Google · +100 clientes felices</span>
                    </Link>
                    <Link
                      href="/track"
                      onClick={closeDrawer}
                      className="block hover:underline underline-offset-4"
                    >
                      Rastrear mi pedido
                    </Link>
                    <Link
                      href="/quienes-somos"
                      onClick={closeDrawer}
                      className="block hover:underline underline-offset-4"
                    >
                      Quiénes Somos
                    </Link>
                    <Link
                      href="/contacto"
                      onClick={closeDrawer}
                      className="block hover:underline underline-offset-4"
                    >
                      Ayuda y contacto
                    </Link>
                  </div>

                  {/* Sección Cuenta / Admin en Drawer */}
                  <div className="pt-4 border-t border-[#EFE6D6] space-y-2">
                    {sessionUser ? (
                      <>
                        <div className="p-3 rounded-2xl bg-[#123B30] border border-[#c6a26c] flex items-center gap-2.5 text-white">
                          <div className="w-9 h-9 rounded-full overflow-hidden border border-[#c6a26c] bg-[#c6a26c] text-[#174B3D] flex items-center justify-center font-bold text-xs shrink-0">
                            {sessionUser.avatar_url && !avatarError ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={sessionUser.avatar_url}
                                alt=""
                                referrerPolicy="no-referrer"
                                onError={() => setAvatarError(true)}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span>{initials}</span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold truncate">
                              {sessionUser.name || firstName}
                            </p>
                            <p className="text-[10px] text-white/70 truncate">
                              {sessionUser.email}
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <Link
                            href="/profile"
                            onClick={closeDrawer}
                            className="py-2.5 px-3 rounded-xl bg-[#FAF5EB] border border-[#E5D7C0] text-[#174B3D] text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <User className="w-3.5 h-3.5 text-[#94713F]" />
                            <span>Mi Perfil</span>
                          </Link>
                          <Link
                            href="/orders"
                            onClick={closeDrawer}
                            className="py-2.5 px-3 rounded-xl bg-[#FAF5EB] border border-[#E5D7C0] text-[#174B3D] text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <PackageCheck className="w-3.5 h-3.5 text-[#94713F]" />
                            <span>Mis Órdenes</span>
                          </Link>
                        </div>
                        {isAdmin && (
                          <Link
                            href="/dashboard"
                            onClick={closeDrawer}
                            className="w-full py-2.5 px-3 rounded-xl bg-[#174B3D]/10 text-[#174B3D] text-xs font-bold flex items-center justify-center gap-1.5 border border-[#174B3D]/20"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Dashboard Administrador</span>
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="w-full py-2.5 px-3 rounded-xl bg-red-50 text-red-700 text-xs font-bold flex items-center justify-center gap-1.5 border border-red-200 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Cerrar Sesión</span>
                        </button>
                      </>
                    ) : (
                      <Link
                        href="/auth/login"
                        onClick={closeDrawer}
                        className="w-full py-3 px-4 rounded-full bg-white border border-[#D9C7AE] text-[#174B3D] text-xs font-bold flex items-center justify-center gap-2"
                      >
                        <User className="w-4 h-4 text-[#94713F]" />
                        <span>Ingresar a mi cuenta</span>
                      </Link>
                    )}
                  </div>
                </div>
              )}

              {/* VISTA 2: SUB-MENÚ ESTILOS Y RETRATOS (Grid 2 columnas como Crown & Paw) */}
              {mobileView === "styles" && (
                <div className="p-4 space-y-5 animate-in slide-in-from-right-4 duration-150">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-stone-500">
                        Comprar por estilo
                      </span>
                      <Link
                        href="/products"
                        onClick={closeDrawer}
                        className="text-xs font-bold text-[#9B1C24] inline-flex items-center gap-1"
                      >
                        <span>Ver todos</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {catalog.categories.slice(0, 8).map((cat) => (
                        <Link
                          key={cat.id}
                          href={cat.href}
                          onClick={closeDrawer}
                          className="space-y-1.5"
                        >
                          <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#FAF4E8] border border-[#EDE3D2]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={cat.imageSrc}
                              alt={cat.label}
                              className="w-full h-full object-cover object-top"
                            />
                          </div>
                          <p className="text-xs font-semibold text-stone-800 leading-snug">
                            {cat.label}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#EFE6D6] space-y-3">
                    <span className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-stone-500">
                      Comprar por formato
                    </span>
                    <div className="space-y-2.5">
                      {SERVICE_MENU_ITEMS.map((service) => (
                        <Link
                          key={service.id}
                          href={service.href}
                          onClick={closeDrawer}
                          className="flex items-center gap-3 p-1.5 rounded-xl hover:bg-[#FAF5EB]"
                        >
                          <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-[#F2E9D9] border border-[#E8DEC8] shrink-0">
                            <Image
                              src={service.imageSrc}
                              alt={service.imageAlt}
                              fill
                              sizes="48px"
                              className={`object-cover ${service.imageObjectPosition || "object-center"}`}
                            />
                          </div>
                          <div className="min-w-0 leading-tight">
                            <p className="text-xs font-bold text-[#174B3D] truncate">
                              {service.title}
                            </p>
                            <p className="text-[11px] text-stone-500 truncate mt-0.5">
                              {service.shortSubtitle}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* VISTA 3: SUB-MENÚ LOS MÁS VENDIDOS (Grid 2 columnas vertical) */}
              {mobileView === "bestsellers" && (
                <div className="p-4 space-y-3 animate-in slide-in-from-right-4 duration-150">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-stone-500">
                      Los más pedidos
                    </span>
                    <Link
                      href="/products"
                      onClick={closeDrawer}
                      className="text-xs font-bold text-[#9B1C24] inline-flex items-center gap-1"
                    >
                      <span>Ver todos</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                  <div className="grid grid-cols-2 gap-3.5">
                    {catalog.bestSellers.slice(0, 6).map((item) => (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={closeDrawer}
                        className="space-y-1.5"
                      >
                        <div className="relative aspect-[4/5] rounded-2xl overflow-hidden bg-[#FAF4E8] border border-[#EDE3D2]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.imageSrc}
                            alt={item.title}
                            className="w-full h-full object-cover object-top"
                          />
                          {item.badge && (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-[#9B1C24] text-white text-[9px] font-extrabold uppercase">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <div className="leading-tight">
                          <p className="text-xs font-bold text-stone-900 truncate">
                            {item.title}
                          </p>
                          <p className="text-[10.5px] text-stone-500 truncate mt-0.5">
                            {item.subtitle}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

export default Header;
