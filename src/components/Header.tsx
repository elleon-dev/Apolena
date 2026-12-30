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
  ShoppingBag,
  ArrowRight,
} from "lucide-react";
import { useCart } from "@/components/CartProvider";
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
  fetchHeaderCatalogSnapshot,
  getInitialHeaderCatalogSnapshot,
} from "@/lib/header-catalog";
import { PORTRAIT_AUDIENCE_NAV_ITEMS } from "@/lib/studio-templates";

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

export function Header(_props: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const { itemCount: cartItemCount } = useCart();

  const [sessionUser, setSessionUser] = useState<SessionUserInfo | null>(() =>
    getHydrationSafeSessionUser(),
  );
  // Siempre inicia en false para garantizar 100% paridad SSR/hidratación;
  // la cookie `apolena_auth_hint` se evalúa únicamente dentro de useEffect.
  const [isCheckingAuth, setIsCheckingAuth] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerView, setDrawerView] = useState<"root" | "pets" | "collections">(
    "root",
  );

  const [catalog, setCatalog] = useState<HeaderCatalogSnapshot>(() =>
    getInitialHeaderCatalogSnapshot(),
  );
  const hasLoadedCatalogRef = useRef(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsubscribe = subscribeSessionUser((user) => {
      setSessionUser(user);
      setIsCheckingAuth(false);
    });
    if (!isSessionHydratedOnClient()) {
      const cached = getCachedSessionUser();
      if (cached) {
        setSessionUser(cached);
      } else if (hasAuthSessionHint()) {
        setIsCheckingAuth(true);
      }
      void refreshSessionUser();
    }
    return unsubscribe;
  }, []);

  useEffect(() => {
    setAvatarError(false);
  }, [sessionUser?.avatar_url]);

  useEffect(() => {
    if (!isDrawerOpen || hasLoadedCatalogRef.current) return;
    hasLoadedCatalogRef.current = true;
    void fetchHeaderCatalogSnapshot().then((snapshot) => {
      setCatalog(snapshot);
    });
  }, [isDrawerOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(e.target as Node)
      ) {
        setIsUserMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsUserMenuOpen(false);
        setIsDrawerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  useEffect(() => {
    setIsUserMenuOpen(false);
    setIsDrawerOpen(false);
    setDrawerView("root");
  }, [pathname]);

  useEffect(() => {
    if (!isDrawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isDrawerOpen]);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    clearSavedCreations();
    setCachedSessionUser(null);
    setIsUserMenuOpen(false);
    setIsDrawerOpen(false);
    router.push("/");
    router.refresh();
  };

  const isAdmin =
    sessionUser?.role === "admin" || sessionUser?.role === "super_admin";
  const firstName =
    (sessionUser?.name || "").trim().split(/\s+/)[0] ||
    (sessionUser?.email || "").split("@")[0] ||
    "Usuario";
  const initials = getInitials(sessionUser?.name, sessionUser?.email);

  return (
    <header className="sticky top-0 z-50 bg-white text-[#111816] border-b border-[#E6ECE9]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-3 items-center h-[76px] lg:h-[84px]">
          {/* IZQUIERDA: Navegación esencial (Desktop) / Menú (Móvil) */}
          <div className="flex items-center">
            {/* Botón hamburguesa en móvil a la izquierda para equilibrar el logo centrado */}
            <button
              type="button"
              onClick={() => {
                setDrawerView("root");
                setIsDrawerOpen(true);
              }}
              aria-label="Abrir menú"
              className="lg:hidden p-2 -ml-2 rounded-xl text-[#111816] hover:bg-[#F6F8F7] transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav
              aria-label="Navegación principal"
              className="hidden lg:flex items-center gap-5 xl:gap-6"
            >
              <Link
                href="/productos/mas-vendidos"
                className={`text-[13.5px] whitespace-nowrap transition-colors ${
                  pathname === "/productos/mas-vendidos"
                    ? "text-primary font-bold"
                    : "text-[#111816] font-medium hover:text-primary"
                }`}
              >
                Los más vendidos
              </Link>

              <Link
                href="/productos/perros"
                className={`text-[13.5px] whitespace-nowrap transition-colors ${
                  pathname.startsWith("/productos/perros")
                    ? "text-primary font-bold"
                    : "text-[#111816] font-medium hover:text-primary"
                }`}
              >
                Perros
              </Link>

              <Link
                href="/productos/gatos"
                className={`text-[13.5px] whitespace-nowrap transition-colors ${
                  pathname.startsWith("/productos/gatos")
                    ? "text-primary font-bold"
                    : "text-[#111816] font-medium hover:text-primary"
                }`}
              >
                Gatos
              </Link>

              <Link
                href="/productos/hombre-y-mascota"
                className={`text-[13.5px] whitespace-nowrap transition-colors ${
                  pathname.startsWith("/productos/hombre-y-mascota") ||
                  pathname.startsWith("/productos/mujer-y-mascota") ||
                  pathname.startsWith("/productos/pareja-y-mascota") ||
                  pathname.startsWith("/productos/multiples-mascotas")
                    ? "text-primary font-bold"
                    : "text-[#111816] font-medium hover:text-primary"
                }`}
              >
                Mascotas y dueños
              </Link>

              <Link
                href="/productos/fotolienzo"
                className={`text-[13.5px] whitespace-nowrap transition-colors ${
                  pathname.startsWith("/productos/fotolienzo") ||
                  pathname.startsWith("/products/fotolienzo")
                    ? "text-primary font-bold"
                    : "text-[#111816] font-medium hover:text-primary"
                }`}
              >
                Fotolienzo
              </Link>
            </nav>
          </div>

          {/* CENTRO: Imagotipo Oficial Apolena (square-primary.png) */}
          <div className="flex justify-center">
            <Link
              href="/"
              className="inline-flex items-center justify-center group"
              aria-label="Apolena — Inicio"
            >
              <div className="relative w-[76px] h-[76px] sm:w-[92px] sm:h-[92px] -my-2 transition-transform duration-200 group-hover:scale-[1.03]">
                <Image
                  src="/logos/square-primary.png"
                  alt="Apolena — Retratos Personalizados de Mascotas"
                  fill
                  sizes="96px"
                  className="object-contain object-center scale-110"
                  priority
                />
              </div>
            </Link>
          </div>

          {/* DERECHA: Avatar (intacto) + Carrito + Menú hamburguesa */}
          <div className="flex items-center justify-end gap-2 sm:gap-2.5">
            {/* Avatar / Cuenta Desktop */}
            <div className="hidden lg:block">
              {sessionUser ? (
                <div className="relative" ref={userMenuRef}>
                  <button
                    type="button"
                    onClick={() => setIsUserMenuOpen((prev) => !prev)}
                    className="flex items-center gap-1.5 bg-[#111816] hover:bg-stone-800 border border-[#111816] pl-1 pr-2.5 py-1 rounded-full shadow-2xs transition-all cursor-pointer"
                    aria-label="Menú de usuario"
                  >
                    <div className="relative w-6 h-6 rounded-full overflow-hidden border border-white/25 bg-stone-700 text-white flex items-center justify-center font-bold text-[10px] shrink-0">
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
                    <span className="text-[11.5px] font-semibold text-white leading-none max-w-[82px] truncate">
                      {firstName}
                    </span>
                    <ChevronDown
                      className={`w-3 h-3 text-white/70 transition-transform ${
                        isUserMenuOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {isUserMenuOpen && (
                    <div className="absolute right-0 mt-2 w-60 bg-white text-[#111816] rounded-2xl shadow-[0_16px_40px_-12px_rgba(17,24,22,0.18)] border border-[#E6ECE9] p-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                      <div className="px-3 py-2.5 flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-full overflow-hidden ring-1 ring-[#E6ECE9] bg-[#111816] text-white flex items-center justify-center font-semibold text-xs shrink-0">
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
                          <p className="text-[13px] font-semibold text-[#111816] truncate leading-tight">
                            {sessionUser.name || firstName}
                          </p>
                          <p className="text-[11px] text-stone-500 truncate mt-0.5">
                            {sessionUser.email}
                          </p>
                        </div>
                      </div>

                      <div className="my-1 border-t border-[#E6ECE9]" />

                      <div className="space-y-0.5">
                        <Link
                          href="/profile"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-[#111816] hover:bg-[#F6F8F7] transition-colors"
                        >
                          <User className="w-4 h-4 text-stone-400" />
                          <span>Mi perfil</span>
                        </Link>
                        <Link
                          href="/orders"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-[#111816] hover:bg-[#F6F8F7] transition-colors"
                        >
                          <PackageCheck className="w-4 h-4 text-stone-400" />
                          <span>Mis órdenes</span>
                        </Link>
                        {isAdmin && (
                          <Link
                            href="/dashboard"
                            onClick={() => setIsUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-semibold text-primary bg-[#EEF6F3]/70 hover:bg-[#EEF6F3] transition-colors"
                          >
                            <ShieldCheck className="w-4 h-4 text-primary" />
                            <span>Panel administrador</span>
                          </Link>
                        )}
                      </div>

                      <div className="my-1 border-t border-[#E6ECE9]" />

                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-rose-600 hover:bg-rose-50 transition-colors text-left cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Cerrar sesión</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : isCheckingAuth ? (
                <div className="w-9 h-9 rounded-full bg-[#F6F8F7] animate-pulse" />
              ) : (
                <Link
                  href="/auth/login"
                  aria-label="Iniciar sesión"
                  className="w-9 h-9 rounded-full hover:bg-[#F6F8F7] text-[#111816] inline-flex items-center justify-center transition-colors"
                >
                  <User className="w-[19px] h-[19px]" />
                </Link>
              )}
            </div>

            {/* Avatar / Cuenta Móvil */}
            <div className="lg:hidden">
              {sessionUser ? (
                <Link
                  href={isAdmin ? "/dashboard" : "/orders"}
                  aria-label="Mi cuenta"
                  className="w-8 h-8 rounded-full overflow-hidden ring-1 ring-[#E6ECE9] bg-[#111816] text-white flex items-center justify-center text-[11px] font-bold"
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
                  className="w-9 h-9 rounded-full hover:bg-[#F6F8F7] text-[#111816] inline-flex items-center justify-center"
                >
                  <User className="w-[18px] h-[18px]" />
                </Link>
              )}
            </div>

            {/* Carrito → /cart */}
            <Link
              href="/cart"
              aria-label="Ver carrito"
              className="relative w-9 h-9 rounded-full hover:bg-[#F6F8F7] text-[#111816] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-[19px] h-[19px]" />
              {cartItemCount > 0 && (
                <span className="absolute top-0 right-0 min-w-[17px] h-[17px] px-1 rounded-full bg-[#111816] text-white text-[10px] font-extrabold flex items-center justify-center">
                  {cartItemCount}
                </span>
              )}
            </Link>

            {/* Menú hamburguesa Desktop (estilo Frame & Tail) */}
            <button
              type="button"
              onClick={() => {
                setDrawerView("root");
                setIsDrawerOpen(true);
              }}
              aria-label="Abrir menú completo"
              className="hidden lg:inline-flex w-9 h-9 rounded-full hover:bg-[#F6F8F7] text-[#111816] items-center justify-center transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* PANEL DESLIZABLE EDITORIAL (Móvil + Desktop) */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de navegación"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs transition-opacity"
            onClick={() => setIsDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[86vw] max-w-[360px] bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
            {/* Cabecera del drawer */}
            <div className="px-6 h-16 border-b border-[#E6ECE9] flex items-center justify-between shrink-0">
              {drawerView === "pets" ? (
                <button
                  type="button"
                  onClick={() => setDrawerView("root")}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#111816] hover:text-primary cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Comprar por mascota</span>
                </button>
              ) : drawerView === "collections" ? (
                <button
                  type="button"
                  onClick={() => setDrawerView("root")}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#111816] hover:text-primary cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Colecciones</span>
                </button>
              ) : (
                <Link
                  href="/"
                  onClick={() => setIsDrawerOpen(false)}
                  className="font-serif text-[18px] font-bold tracking-[0.16em] text-[#111816]"
                >
                  APOLENA
                </Link>
              )}

              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                aria-label="Cerrar menú"
                className="w-9 h-9 -mr-1.5 rounded-full hover:bg-[#F6F8F7] text-[#111816] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Contenido principal del drawer */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {drawerView === "root" ? (
                <div className="space-y-7">
                  {/* CTA Principal */}
                  <Link
                    href="/productos"
                    onClick={() => setIsDrawerOpen(false)}
                    className="w-full py-3.5 px-5 rounded-full bg-[#111816] hover:bg-primary text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>Crear mi retrato</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  {/* Sección TIENDA */}
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7E8B86] pb-2.5 border-b border-[#E6ECE9]">
                      Tienda
                    </p>
                    <div className="pt-2 space-y-0.5">
                      <Link
                        href="/productos/mas-vendidos"
                        onClick={() => setIsDrawerOpen(false)}
                        className="group flex items-center justify-between py-3 text-[#111816] hover:text-primary transition-colors"
                      >
                        <span className="font-serif italic text-[24px] font-bold leading-none">
                          Los más vendidos
                        </span>
                        <ArrowRight className="w-4 h-4 text-[#52605B] group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                      </Link>

                      <button
                        type="button"
                        onClick={() => setDrawerView("pets")}
                        className="group w-full flex items-center justify-between py-2.5 text-[#111816] hover:text-primary transition-colors cursor-pointer text-left"
                      >
                        <span className="font-serif italic text-[19px] font-semibold leading-snug">
                          Comprar por mascota
                        </span>
                        <ArrowRight className="w-4 h-4 text-[#52605B] group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDrawerView("collections")}
                        className="group w-full flex items-center justify-between py-2.5 text-[#111816] hover:text-primary transition-colors cursor-pointer text-left"
                      >
                        <span className="font-serif italic text-[19px] font-semibold leading-snug">
                          Colecciones
                        </span>
                        <ArrowRight className="w-4 h-4 text-[#52605B] group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                      </button>

                      <Link
                        href="/productos/fotolienzo"
                        onClick={() => setIsDrawerOpen(false)}
                        className="group flex items-center justify-between py-2.5 text-[#111816] hover:text-primary transition-colors"
                      >
                        <span className="font-serif italic text-[19px] font-semibold leading-snug">
                          Fotolienzo
                        </span>
                        <ArrowRight className="w-4 h-4 text-[#52605B] group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                      </Link>
                    </div>
                  </div>

                  {/* Sección TU CUENTA */}
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7E8B86] pb-2.5 border-b border-[#E6ECE9]">
                      Tu cuenta
                    </p>
                    <div className="pt-1.5 space-y-0.5">
                      {sessionUser ? (
                        <>
                          <Link
                            href="/profile"
                            onClick={() => setIsDrawerOpen(false)}
                            className="group flex items-center justify-between py-2.5 text-[15px] font-semibold text-[#111816] hover:text-primary transition-colors"
                          >
                            <span>Mi cuenta</span>
                            <ArrowRight className="w-4 h-4 text-[#52605B] group-hover:text-primary transition-colors shrink-0" />
                          </Link>

                          <Link
                            href="/orders"
                            onClick={() => setIsDrawerOpen(false)}
                            className="group flex items-center justify-between py-2.5 text-[15px] font-semibold text-[#111816] hover:text-primary transition-colors"
                          >
                            <span>Mis pedidos</span>
                            <ArrowRight className="w-4 h-4 text-[#52605B] group-hover:text-primary transition-colors shrink-0" />
                          </Link>

                          {isAdmin && (
                            <Link
                              href="/dashboard"
                              onClick={() => setIsDrawerOpen(false)}
                              className="group flex items-center justify-between py-2.5 text-[15px] font-semibold text-primary transition-colors"
                            >
                              <span>Panel administrador</span>
                              <ArrowRight className="w-4 h-4 text-primary shrink-0" />
                            </Link>
                          )}
                        </>
                      ) : (
                        <Link
                          href="/auth/login"
                          onClick={() => setIsDrawerOpen(false)}
                          className="group flex items-center justify-between py-2.5 text-[15px] font-semibold text-[#111816] hover:text-primary transition-colors"
                        >
                          <span>Iniciar sesión</span>
                          <ArrowRight className="w-4 h-4 text-[#52605B] group-hover:text-primary transition-colors shrink-0" />
                        </Link>
                      )}

                      <Link
                        href="/track"
                        onClick={() => setIsDrawerOpen(false)}
                        className="group flex items-center justify-between py-2.5 text-[15px] font-semibold text-[#111816] hover:text-primary transition-colors"
                      >
                        <span>¿Dónde está mi pedido?</span>
                        <ArrowRight className="w-4 h-4 text-[#52605B] group-hover:text-primary transition-colors shrink-0" />
                      </Link>

                      <Link
                        href="/contacto"
                        onClick={() => setIsDrawerOpen(false)}
                        className="group flex items-center justify-between py-2.5 text-[15px] font-semibold text-[#111816] hover:text-primary transition-colors"
                      >
                        <span>Soporte</span>
                        <ArrowRight className="w-4 h-4 text-[#52605B] group-hover:text-primary transition-colors shrink-0" />
                      </Link>
                    </div>
                  </div>

                  {/* País / Región + Cerrar sesión */}
                  <div className="pt-4 border-t border-[#E6ECE9] space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#52605B]">País / Región</span>
                      <span className="font-medium text-[#111816] inline-flex items-center gap-1.5">
                        <span>Perú</span>
                        <span aria-hidden="true">🇵🇪</span>
                      </span>
                    </div>

                    {sessionUser && (
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center justify-between pt-2 text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
                      >
                        <span>Cerrar sesión</span>
                        <LogOut className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ) : drawerView === "pets" ? (
                /* Sub-vista Comprar por mascota */
                <div className="space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7E8B86] pb-2 border-b border-[#E6ECE9]">
                    ¿Quién sale en tu cuadro?
                  </p>
                  <div className="space-y-1">
                    {PORTRAIT_AUDIENCE_NAV_ITEMS.map((item) => (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={() => setIsDrawerOpen(false)}
                        className="group flex items-center justify-between gap-3 py-2"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="relative w-11 h-11 rounded-full overflow-hidden bg-[#F6F8F7] border border-[#E6ECE9] shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.imageSrc}
                              alt={item.imageAlt}
                              className={`w-full h-full object-cover ${item.imagePosition || "object-top"}`}
                            />
                          </div>
                          <span className="font-serif text-[17px] font-semibold text-[#111816] group-hover:text-primary truncate">
                            {item.label}
                          </span>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#7E8B86] group-hover:text-primary shrink-0" />
                      </Link>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-[#E6ECE9]">
                    <Link
                      href="/productos"
                      onClick={() => setIsDrawerOpen(false)}
                      className="group flex items-center justify-between py-2 text-sm font-semibold text-primary"
                    >
                      <span>Ver todos los diseños</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              ) : (
                /* Sub-vista Colecciones */
                <div className="space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7E8B86] pb-2 border-b border-[#E6ECE9]">
                    Por temática
                  </p>
                  <div className="space-y-1">
                    {catalog.categories.map((cat) => (
                      <Link
                        key={cat.id}
                        href={`/productos/coleccion/${encodeURIComponent(cat.label.toLowerCase())}`}
                        onClick={() => setIsDrawerOpen(false)}
                        className="group flex items-center justify-between gap-3 py-2"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="relative w-11 h-11 rounded-full overflow-hidden bg-[#F6F8F7] border border-[#E6ECE9] shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={cat.imageSrc}
                              alt={cat.label}
                              className="w-full h-full object-cover object-top"
                            />
                          </div>
                          <span className="font-serif text-[17px] font-semibold text-[#111816] group-hover:text-primary truncate">
                            {cat.label}
                          </span>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#7E8B86] group-hover:text-primary shrink-0" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </header>
  );
}

export default Header;
