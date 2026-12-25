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
  Truck,
  Sparkles,
  ArrowRight,
  ShoppingBag,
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
  description: string;
  imageSrc: string;
  imageAlt: string;
  imageObjectPosition?: string;
  href: string | null;
  badge: string;
  footerLabel: string;
  isComingSoon?: boolean;
}

const SERVICE_MENU_ITEMS: ServiceMenuItem[] = [
  {
    id: "estilos-personalizados",
    title: "Estilos personalizados",
    description:
      "Convertimos a tu mascota en un personaje icónico sobre lienzo canvas.",
    imageSrc: "/images/quienes-somos/perro-policia.jpg",
    imageAlt:
      "Cuadro canvas 3D de perrito en estilo policía junto a la mascota real",
    imageObjectPosition: "object-[center_20%]",
    href: "/products/cuadros-personalizados",
    badge: "Disponible",
    footerLabel: "Ver vista previa gratis · Explorar estilos",
  },
  {
    id: "fotolienzo",
    title: "Fotolienzo",
    description:
      "Imprimimos tu fotografía favorita de tu mascota directamente en canvas.",
    imageSrc: "/images/fotolienzo/fotolienzo-home.webp",
    imageAlt:
      "Fotolienzo enmarcado de dueño abrazando a su mascota listo para decorar",
    imageObjectPosition: "object-[center_35%]",
    href: "/products/fotolienzo",
    badge: "Disponible",
    footerLabel: "Tu foto original · Subir mi foto",
    isComingSoon: false,
  },
  {
    id: "retrato-a-lapiz",
    title: "Retrato a Lápiz",
    description:
      "Dibujo hiperrealista a grafito fiel a tu foto con nombre y dedicatoria.",
    imageSrc: "/images/services/retrato-a-lapiz.webp",
    imageAlt:
      "Retrato a lápiz personalizado de mascota en marco negro con nombre y dedicatoria",
    imageObjectPosition: "object-center",
    href: "/products/retrato-a-lapiz",
    badge: "Nuevo",
    footerLabel: "Grafito Fine Art · Probar gratis",
    isComingSoon: false,
  },
];

const NAV_ITEMS = [
  { label: "Tracking", href: "/track" },
  { label: "Quiénes Somos", href: "/quienes-somos" },
  { label: "Contacto", href: "/contacto" },
];

const MOBILE_NAV_ITEMS = [
  { label: "Tracking", href: "/track" },
  { label: "Quiénes Somos", href: "/quienes-somos" },
  { label: "Contacto", href: "/contacto" },
];

export function Header({ promoBannerText = null }: HeaderProps = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const { itemCount: cartItemCount, openDrawer: openCartDrawer } = useCart();
  const isHomePage = pathname === "/";
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isServicesOpen, setIsServicesOpen] = useState(false);
  const [isMobileServicesOpen, setIsMobileServicesOpen] = useState(true);
  const [sessionUser, setSessionUser] = useState<SessionUserInfo | null>(() =>
    getHydrationSafeSessionUser(),
  );
  const [authLoaded, setAuthLoaded] = useState<boolean>(() =>
    isSessionHydratedOnClient(),
  );
  const [avatarError, setAvatarError] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const servicesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let mounted = true;
    const cached = getCachedSessionUser();
    if (cached) {
      setSessionUser(cached);
      setAuthLoaded(true);
    }

    const unsubscribe = subscribeSessionUser((nextUser) => {
      if (!mounted) return;
      setAvatarError(false);
      setSessionUser(nextUser);
      setAuthLoaded(true);
    });

    // Visitantes anónimos sin caché local ni cookie-hint omiten GET /api/auth/me (0 llamadas extra en Home)
    if (!cached && !hasAuthSessionHint()) {
      setAuthLoaded(true);
    } else {
      refreshSessionUser()
        .then((user) => {
          if (!mounted) return;
          setSessionUser(user);
          setAuthLoaded(true);
        })
        .catch(() => {
          if (mounted) {
            setAuthLoaded(true);
          }
        });
    }

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
      if (
        servicesRef.current &&
        !servicesRef.current.contains(event.target as Node)
      ) {
        setIsServicesOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsUserMenuOpen(false);
        setIsServicesOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const toggleDrawer = () => {
    setIsDrawerOpen(!isDrawerOpen);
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
      setIsDrawerOpen(false);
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

  return (
    <header className="sticky top-0 z-50 transition-all shadow-xs">
      {/* Filete dorado festivo ultra sutil (Campaña Navidad & Año Nuevo) */}
      {ENABLE_HOLIDAY_THEME && (
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-[#174B3D] via-[#e2c287] to-[#174B3D]"
        />
      )}

      {/* 1. Barra Superior de Anuncio: 1 línea compacta en mobile (solo visible en Home) */}
      {isHomePage && (
        <div className="bg-[#0e362b] text-white py-1.5 sm:py-2 px-3 sm:px-4 text-center border-b border-[#c6a26c]/25">
          <div className="max-w-7xl mx-auto flex items-center justify-center gap-x-2.5 text-[10px] sm:text-xs font-bold tracking-[0.08em] sm:tracking-[0.11em] uppercase">
            {promoBannerText ? (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Sparkles className="w-3.5 h-3.5 text-[#f0d59c] shrink-0" />
                <span>{promoBannerText}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Truck className="w-3.5 h-3.5 text-[#c6a26c] shrink-0" />
                <span>Delivery incluido en Lima Metropolitana</span>
              </span>
            )}
          </div>
        </div>
      )}

      {/* 2. Barra Principal de Navegación (Fondo Marfil Cálido #FFFBF2) */}
      <div className="bg-[#FFFBF2] text-[#174B3D] border-b border-[#E8DEC8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 sm:h-20 gap-4">
            {/* Logotipo Oficial Apolena */}
            <Link
              href="/"
              className="flex items-center gap-3 group py-1 shrink-0"
            >
              <div className="relative w-36 h-9 sm:w-48 sm:h-12 transition-transform duration-300 group-hover:scale-105">
                <Image
                  src="/logo-green.png"
                  alt="Apolena — Retratos Personalizados de Mascotas"
                  fill
                  sizes="(min-width: 640px) 192px, 160px"
                  className="object-contain object-left"
                  priority
                />
              </div>
            </Link>

            {/* Navegación Central Desktop */}
            <nav
              aria-label="Navegación principal"
              className="hidden lg:flex items-center justify-center gap-8"
            >
              {/* Dropdown de Servicios */}
              <div
                className="relative"
                ref={servicesRef}
                onMouseEnter={() => setIsServicesOpen(true)}
                onMouseLeave={() => setIsServicesOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setIsServicesOpen((prev) => !prev)}
                  aria-expanded={isServicesOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 text-base font-semibold text-[#174B3D] hover:text-[#c6a26c] transition-colors py-2 cursor-pointer"
                >
                  <span>Productos</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      isServicesOpen ? "rotate-180 text-[#c6a26c]" : ""
                    }`}
                  />
                </button>

                {isServicesOpen && (
                  <div className="absolute left-1/2 -translate-x-1/2 top-full pt-2.5 z-50">
                    <div
                      role="menu"
                      className="relative w-[780px] bg-[#FFFBF2] text-[#141414] rounded-3xl shadow-[0_24px_60px_rgba(23,75,61,0.18)] border border-[#c6a26c]/50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150"
                    >
                      {/* Cabecera Editorial del Mega-Menú */}
                      <div className="flex items-center justify-between px-5 py-3 bg-gradient-to-r from-[#174B3D] via-[#123B30] to-[#174B3D] border-b border-[#c6a26c]/40">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#f0d59c]">
                          <Sparkles className="w-3.5 h-3.5 text-[#e6c88e]" />
                          <span>Nuestros Productos · Lienzo Fine Art</span>
                        </span>
                        <span className="text-[11px] font-semibold text-white/80">
                          Delivery incluido
                        </span>
                      </div>

                      {/* Grid Visual 3 Columnas */}
                      <div className="grid grid-cols-3 gap-3.5 p-4">
                        {SERVICE_MENU_ITEMS.map((service) => {
                          const cardContent = (
                            <>
                              <div className="relative w-full aspect-[4/3] overflow-hidden bg-[#EFE6D5]">
                                <Image
                                  src={service.imageSrc}
                                  alt={service.imageAlt}
                                  fill
                                  sizes="270px"
                                  className={`object-cover ${service.imageObjectPosition || "object-center"} transition-transform duration-500 ${
                                    service.isComingSoon
                                      ? "opacity-90 group-hover:scale-[1.03]"
                                      : "group-hover:scale-105"
                                  }`}
                                />
                                <div
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent"
                                />
                                <span
                                  className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider backdrop-blur-md shadow-xs ${
                                    service.isComingSoon
                                      ? "bg-[#FFFBF2]/90 text-[#8A6733] border border-[#c6a26c]/60"
                                      : "bg-[#174B3D]/90 text-[#f4dcab] border border-[#e6c88e]/60"
                                  }`}
                                >
                                  {service.badge}
                                </span>
                              </div>

                              <div className="flex flex-col flex-1 justify-between p-3.5 space-y-2.5">
                                <div className="space-y-1">
                                  <h3 className="font-serif text-[17px] font-bold text-[#174B3D] group-hover:text-[#0E2F26] leading-tight">
                                    {service.title}
                                  </h3>
                                  <p className="text-xs text-stone-600 leading-relaxed">
                                    {service.description}
                                  </p>
                                </div>

                                <div className="pt-2 border-t border-[#EFE5D5] flex items-center justify-between gap-2">
                                  <span
                                    className={`text-[11px] font-bold ${
                                      service.isComingSoon
                                        ? "text-[#8A6733]"
                                        : "text-[#174B3D] group-hover:text-[#9B1C24] transition-colors"
                                    }`}
                                  >
                                    {service.footerLabel}
                                  </span>
                                  {!service.isComingSoon && (
                                    <span className="w-6 h-6 rounded-full bg-[#174B3D]/10 group-hover:bg-[#174B3D] text-[#174B3D] group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                                    </span>
                                  )}
                                </div>
                              </div>
                            </>
                          );

                          if (service.href) {
                            return (
                              <Link
                                key={service.id}
                                href={service.href}
                                role="menuitem"
                                onClick={() => setIsServicesOpen(false)}
                                className="group flex flex-col rounded-2xl overflow-hidden bg-white border border-[#E6DAC6] hover:border-[#c6a26c] shadow-sm hover:shadow-[0_12px_28px_rgba(23,75,61,0.14)] hover:-translate-y-0.5 transition-all duration-200"
                              >
                                {cardContent}
                              </Link>
                            );
                          }

                          return (
                            <div
                              key={service.id}
                              role="menuitem"
                              aria-disabled="true"
                              className="group flex flex-col rounded-2xl overflow-hidden bg-white/80 border border-dashed border-[#D9C7AE] cursor-default"
                            >
                              {cardContent}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className="text-base font-semibold text-[#174B3D] hover:text-[#c6a26c] transition-colors"
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            {/* Acciones Derecha Desktop */}
            <div className="hidden lg:flex items-center gap-3.5 shrink-0">
              {/* AVATAR DEL USUARIO (INALTERABLE según instrucción explícita) */}
              {sessionUser ? (
                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setIsUserMenuOpen((prev) => !prev)}
                    className="flex items-center gap-2.5 bg-[#123B30] hover:bg-[#0E2F26] border border-[#c6a26c] pl-1.5 pr-3.5 py-1.5 rounded-full shadow-sm transition-all"
                    aria-label="Menú de usuario"
                  >
                    <div className="relative w-9 h-9 rounded-full overflow-hidden border-2 border-[#c6a26c] bg-[#c6a26c] text-[#174B3D] flex items-center justify-center font-extrabold text-xs shrink-0">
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
                    <div className="flex flex-col items-start text-left max-w-[120px]">
                      <span className="text-xs font-bold text-white leading-tight truncate w-full">
                        {firstName}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#c6a26c] leading-none mt-0.5">
                        {sessionUser.role === "super_admin"
                          ? "SUPER ADMIN"
                          : sessionUser.role === "admin"
                            ? "ADMIN"
                            : "EN LÍNEA"}
                      </span>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-[#c6a26c] transition-transform ${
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

                      <div className="py-1.5 px-2 flex flex-col gap-1">
                        <Link
                          href="/profile"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-[#141414] hover:bg-[#c6a26c]/15 hover:text-[#174B3D] transition-colors"
                        >
                          <User className="w-4 h-4 text-[#174B3D]" />
                          Mi Perfil
                        </Link>

                        <Link
                          href="/orders"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-[#141414] hover:bg-[#c6a26c]/15 hover:text-[#174B3D] transition-colors"
                        >
                          <PackageCheck className="w-4 h-4 text-[#174B3D]" />
                          Mis Órdenes y Estado
                        </Link>

                        {isAdmin && (
                          <Link
                            href="/dashboard"
                            onClick={() => setIsUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-[#174B3D] bg-[#174B3D]/10 hover:bg-[#174B3D]/15 transition-colors"
                          >
                            <ShieldCheck className="w-4 h-4 text-[#174B3D]" />
                            Dashboard Administrador
                          </Link>
                        )}
                      </div>

                      <div className="border-t border-[#E8DEC8] mt-1 pt-1.5 px-2">
                        <button
                          type="button"
                          onClick={handleLogout}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-red-700 hover:bg-red-50 transition-colors"
                        >
                          <LogOut className="w-4 h-4" />
                          Cerrar Sesión
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  href="/auth/login"
                  title="Iniciar Sesión"
                  aria-label="Iniciar Sesión"
                  className={`flex items-center gap-2 border border-[#174B3D] text-[#174B3D] hover:bg-[#174B3D] hover:text-white px-4 py-2 rounded-full font-bold text-xs uppercase tracking-wider transition-all ${
                    !authLoaded ? "opacity-90" : ""
                  }`}
                >
                  <User className="w-4 h-4" />
                  <span>Ingresar</span>
                </Link>
              )}

              {/* Botón Carrito (Desktop) */}
              <button
                type="button"
                onClick={openCartDrawer}
                aria-label={`Abrir carrito (${cartItemCount} productos)`}
                className="relative w-10 h-10 rounded-full border border-[#D9C7AE] bg-white hover:bg-[#FAF0E4] text-[#174B3D] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <ShoppingBag className="w-4 h-4" />
                {cartItemCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#174B3D] text-[#f0d59c] border border-[#FFFBF2] text-[10px] font-extrabold flex items-center justify-center shadow-xs">
                    {cartItemCount > 99 ? "99+" : cartItemCount}
                  </span>
                )}
              </button>

              {/* Botón CTA Crear mi retrato */}
              <Link
                href="/products/cuadros-personalizados"
                className={`inline-flex items-center gap-1.5 bg-[#174B3D] hover:bg-[#0E2F26] text-white px-5 sm:px-6 py-2.5 rounded-full font-semibold text-sm tracking-normal transition-all active:scale-95 whitespace-nowrap ${
                  ENABLE_HOLIDAY_THEME
                    ? "border border-[#c6a26c]/75 shadow-[0_4px_14px_rgba(198,162,108,0.28)] hover:shadow-[0_6px_18px_rgba(198,162,108,0.42)]"
                    : "shadow-sm hover:shadow-md"
                }`}
              >
                {ENABLE_HOLIDAY_THEME && (
                  <Sparkles className="w-3.5 h-3.5 text-[#e6c88e] shrink-0" />
                )}
                <span>Crear mi retrato</span>
              </Link>
            </div>

            {/* Acciones Mobile / Tablet */}
            <div className="lg:hidden flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openCartDrawer}
                aria-label={`Abrir carrito (${cartItemCount} productos)`}
                className="relative w-9 h-9 rounded-full border border-[#D9C7AE] bg-white text-[#174B3D] flex items-center justify-center cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                {cartItemCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#174B3D] text-[#f0d59c] border border-[#FFFBF2] text-[9px] font-extrabold flex items-center justify-center">
                    {cartItemCount > 99 ? "99+" : cartItemCount}
                  </span>
                )}
              </button>
              {sessionUser ? (
                <button
                  type="button"
                  onClick={toggleDrawer}
                  className="relative w-9 h-9 rounded-full overflow-hidden border-2 border-[#c6a26c] bg-[#123B30] text-white flex items-center justify-center font-bold text-xs shadow-xs"
                  aria-label="Menú de usuario"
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
                </button>
              ) : (
                <Link
                  href="/auth/login"
                  aria-label="Iniciar Sesión"
                  className="w-9 h-9 rounded-full border border-[#174B3D] text-[#174B3D] flex items-center justify-center"
                >
                  <User className="w-4 h-4" />
                </Link>
              )}

              <button
                onClick={toggleDrawer}
                className="p-2 rounded-xl text-[#174B3D] hover:bg-stone-100 transition-colors"
                aria-label="Abrir menú"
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

      {/* Menú Mobile tipo Drawer Lateral */}
      {isDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
            onClick={toggleDrawer}
          />

          <div
            className="fixed inset-y-0 right-0 w-full max-w-xs bg-[#FFFBF2] text-[#141414] p-6 shadow-2xl flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-300 border-l border-[#E8DEC8]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-6">
              {/* Header Drawer */}
              <div className="flex items-center justify-between pb-4 border-b border-[#E8DEC8]">
                <Link href="/" onClick={toggleDrawer} className="flex items-center gap-2">
                  <div className="relative w-36 h-10 shrink-0">
                    <Image
                      src="/logo-green.png"
                      alt="Apolena"
                      fill
                      className="object-contain object-left"
                      priority
                    />
                  </div>
                </Link>
                <button
                  onClick={toggleDrawer}
                  className="p-2 rounded-xl border border-[#D9C7AE] text-[#174B3D] hover:bg-[#FAF0E4] transition-colors"
                  aria-label="Cerrar menú"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Card de Usuario en Drawer Lateral */}
              {sessionUser && (
                <div className="p-4 rounded-2xl bg-[#123B30] border border-[#c6a26c] shadow-sm flex items-center gap-3 text-white">
                  <div className="relative w-11 h-11 rounded-full overflow-hidden border-2 border-[#c6a26c] bg-[#c6a26c] text-[#174B3D] flex items-center justify-center font-bold text-sm shrink-0">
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
                    <p className="text-sm font-bold text-white truncate">
                      {sessionUser.name || firstName}{" "}
                      <span className="text-[10px] text-[#c6a26c] font-semibold block uppercase">
                        {sessionUser.role === "super_admin"
                          ? "SUPER ADMIN"
                          : sessionUser.role === "admin"
                            ? "ADMIN"
                            : "USUARIO"}
                      </span>
                    </p>
                    <p className="text-xs text-[#FFFBF2]/70 truncate">
                      {sessionUser.email}
                    </p>
                  </div>
                </div>
              )}

              {/* Lista de Links Navegación */}
              <nav className="flex flex-col gap-1 pt-1">
                {/* Sección Desplegable de Servicios en Móvil */}
                <div className="mb-1">
                  <button
                    type="button"
                    onClick={() => setIsMobileServicesOpen((prev) => !prev)}
                    aria-expanded={isMobileServicesOpen}
                    className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl font-bold text-base text-[#174B3D] hover:bg-[#FAF0E4] transition-colors cursor-pointer"
                  >
                    <span>Productos</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#c6a26c] transition-transform duration-200 ${
                        isMobileServicesOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {isMobileServicesOpen && (
                    <div className="mt-2 px-1 space-y-2.5">
                      {SERVICE_MENU_ITEMS.map((service) => {
                        const mobileCard = (
                          <>
                            <div className="relative w-full aspect-[4/3] overflow-hidden bg-[#EFE6D5]">
                              <Image
                                src={service.imageSrc}
                                alt={service.imageAlt}
                                fill
                                sizes="260px"
                                className={`object-cover ${service.imageObjectPosition || "object-center"}`}
                              />
                              <span
                                className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider backdrop-blur-md ${
                                  service.isComingSoon
                                    ? "bg-[#FFFBF2]/90 text-[#8A6733] border border-[#c6a26c]/60"
                                    : "bg-[#174B3D]/90 text-[#f4dcab] border border-[#e6c88e]/60"
                                }`}
                              >
                                {service.badge}
                              </span>
                            </div>
                            <div className="p-3 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-serif text-sm font-bold text-[#174B3D] leading-tight">
                                  {service.title}
                                </span>
                                {!service.isComingSoon && (
                                  <ArrowRight className="w-3.5 h-3.5 text-[#174B3D]" />
                                )}
                              </div>
                              <p className="text-[11px] text-stone-600 leading-snug">
                                {service.description}
                              </p>
                            </div>
                          </>
                        );

                        if (service.href) {
                          return (
                            <Link
                              key={service.id}
                              href={service.href}
                              onClick={toggleDrawer}
                              className="block rounded-2xl overflow-hidden bg-white border border-[#E8DEC8] hover:border-[#c6a26c] shadow-xs transition-all"
                            >
                              {mobileCard}
                            </Link>
                          );
                        }

                        return (
                          <div
                            key={service.id}
                            aria-disabled="true"
                            className="block rounded-2xl overflow-hidden bg-white/70 border border-dashed border-[#D9C7AE]"
                          >
                            {mobileCard}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {MOBILE_NAV_ITEMS.map((item) => (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={toggleDrawer}
                    className="px-4 py-2.5 rounded-xl font-bold text-base text-[#174B3D] hover:bg-[#FAF0E4] transition-colors"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            </div>

            {/* CTAs del Drawer Móvil */}
            <div className="space-y-3 pt-6 border-t border-[#E8DEC8]">
              <Link
                href="/products/cuadros-personalizados"
                onClick={toggleDrawer}
                className={`w-full flex items-center justify-center gap-2 bg-[#174B3D] hover:bg-[#0E2F26] text-white py-3.5 rounded-full font-bold text-sm tracking-normal transition-all ${
                  ENABLE_HOLIDAY_THEME
                    ? "border border-[#c6a26c]/75 shadow-[0_4px_14px_rgba(198,162,108,0.28)]"
                    : "shadow-md"
                }`}
              >
                {ENABLE_HOLIDAY_THEME && (
                  <Sparkles className="w-4 h-4 text-[#e6c88e] shrink-0" />
                )}
                <span>Crear mi retrato</span>
              </Link>

              {sessionUser ? (
                <>
                  <Link
                    href="/profile"
                    onClick={toggleDrawer}
                    className="w-full flex items-center justify-center gap-2 bg-white hover:bg-stone-50 text-[#174B3D] py-3 rounded-xl font-bold text-sm border border-[#D9C7AE] transition-all"
                  >
                    <User className="w-4 h-4 text-[#c6a26c]" />
                    MI PERFIL
                  </Link>

                  <Link
                    href="/orders"
                    onClick={toggleDrawer}
                    className="w-full flex items-center justify-center gap-2 bg-white hover:bg-stone-50 text-[#174B3D] py-3 rounded-xl font-bold text-sm border border-[#D9C7AE] transition-all"
                  >
                    <PackageCheck className="w-4 h-4 text-[#c6a26c]" />
                    MIS ÓRDENES Y ESTADO
                  </Link>

                  {isAdmin && (
                    <Link
                      href="/dashboard"
                      onClick={toggleDrawer}
                      className="w-full flex items-center justify-center gap-2 bg-[#174B3D]/10 hover:bg-[#174B3D]/15 text-[#174B3D] py-3 rounded-xl font-bold text-sm border border-[#174B3D]/20 transition-all"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#174B3D]" />
                      DASHBOARD ADMINISTRADOR
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center justify-center gap-2 bg-red-50 hover:bg-red-100 text-red-700 py-3 rounded-xl font-bold text-sm border border-red-200 transition-all"
                  >
                    <LogOut className="w-4 h-4" />
                    CERRAR SESIÓN
                  </button>
                </>
              ) : (
                <Link
                  href="/auth/login"
                  onClick={toggleDrawer}
                  className="w-full flex items-center justify-center gap-2 bg-white hover:bg-stone-50 text-[#174B3D] py-3 rounded-xl font-bold text-sm border border-[#D9C7AE] transition-all"
                >
                  <User className="w-4 h-4 text-[#c6a26c]" />
                  INGRESAR A MI CUENTA
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

export default Header;
