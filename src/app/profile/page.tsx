"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { FormFieldError, FormInput } from "@/components/ui/FormFields";
import {
  Camera,
  CheckCircle2,
  AlertCircle,
  Loader2,
  User,
  Phone,
  Mail,
  MapPin,
  Save,
  Trash2,
  Lock,
  PackageCheck,
  Store,
  X,
} from "lucide-react";
import {
  refreshSessionUser,
  setCachedSessionUser,
} from "@/lib/client-session";
import { supabaseBrowser } from "@/lib/supabase-browser";

interface UserProfileData {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  avatar_url: string | null;
  role: "user" | "admin" | "super_admin";
  address: string | null;
  department: string | null;
  province: string | null;
  district: string | null;
  created_at: string;
}

const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Ingresa tu nombre completo (mínimo 2 caracteres).")
    .max(120, "El nombre es demasiado largo."),
  phone: z.string().trim().max(30, "Ingresa un teléfono válido."),
  department: z.string().trim().max(80, "Departamento demasiado largo."),
  province: z.string().trim().max(80, "Provincia demasiado larga."),
  district: z.string().trim().max(80, "Distrito demasiado largo."),
  address: z.string().trim().max(240, "Dirección demasiado larga."),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const deleteAccountSchema = z.object({
  confirmation: z
    .string()
    .trim()
    .refine(
      (val) => val.toUpperCase() === "ELIMINAR",
      'Escribe "ELIMINAR" para confirmar la baja definitiva.',
    ),
});

type DeleteAccountFormValues = z.infer<typeof deleteAccountSchema>;

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function ProfilePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [stats, setStats] = useState({ ordersCount: 0, jobsCount: 0 });

  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [pendingAvatarDataUrl, setPendingAvatarDataUrl] = useState<
    string | null
  >(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteServerError, setDeleteServerError] = useState<string | null>(
    null,
  );

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: "",
      phone: "",
      department: "",
      province: "",
      district: "",
      address: "",
    },
  });

  const deleteForm = useForm<DeleteAccountFormValues>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { confirmation: "" },
  });

  const watchedName = profileForm.watch("name");
  const watchedDeleteConfirm = deleteForm.watch("confirmation") || "";

  useEffect(() => {
    if (!showDeleteModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !deleteForm.formState.isSubmitting) {
        setShowDeleteModal(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showDeleteModal, deleteForm.formState.isSubmitting]);

  useEffect(() => {
    let active = true;
    fetch("/api/account", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/auth/login?callbackUrl=/profile");
          return null;
        }
        if (!res.ok) throw new Error("No se pudo cargar tu perfil.");
        return res.json();
      })
      .then((data) => {
        if (!active || !data?.profile) return;
        const p: UserProfileData = data.profile;
        setProfile(p);
        setStats(data.stats || { ordersCount: 0, jobsCount: 0 });
        profileForm.reset({
          name: p.name || "",
          phone: p.phone || "",
          department: p.department || "",
          province: p.province || "",
          district: p.district || "",
          address: p.address || "",
        });
        setAvatarPreview(p.avatar_url || null);
      })
      .catch((err) => {
        if (active) {
          setFeedback({
            type: "error",
            text: err?.message || "Error al cargar los datos de tu perfil.",
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router, profileForm]);

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setFeedback({
        type: "error",
        text: "Selecciona un archivo de imagen válido (JPG, PNG o WEBP).",
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const size = 512;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
        setAvatarPreview(dataUrl);
        setPendingAvatarDataUrl(dataUrl);
        setRemoveAvatar(false);
        setFeedback(null);
      };
      img.src = ev.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (values: ProfileFormValues) => {
    setFeedback(null);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name.trim(),
          phone: values.phone.trim(),
          department: values.department.trim(),
          province: values.province.trim(),
          district: values.district.trim(),
          address: values.address.trim(),
          ...(pendingAvatarDataUrl
            ? { avatarDataUrl: pendingAvatarDataUrl }
            : {}),
          ...(removeAvatar ? { removeAvatar: true } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data?.error || "No se pudieron guardar los cambios.",
        });
        return;
      }

      if (data.profile) {
        setProfile(data.profile);
        setAvatarPreview(data.profile.avatar_url || null);
      }
      setPendingAvatarDataUrl(null);
      setRemoveAvatar(false);

      if (data.user) {
        setCachedSessionUser(data.user);
      }
      await refreshSessionUser().catch(() => {});

      setFeedback({
        type: "success",
        text: "Tu perfil fue actualizado correctamente.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Error de conexión al guardar tu perfil.",
      });
    }
  };

  const handleDeleteOwnAccount = async () => {
    setDeleteServerError(null);
    try {
      const res = await fetch("/api/account", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setDeleteServerError(data?.error || "No se pudo eliminar tu cuenta.");
        return;
      }

      setCachedSessionUser(null);
      try {
        localStorage.removeItem("apolena_saved_creations_v1");
        localStorage.removeItem("apolena_checkout_draft");
        localStorage.removeItem("apolena_pending_checkout");
        sessionStorage.removeItem("apolena_studio_state");
      } catch {}
      await supabaseBrowser?.auth.signOut().catch(() => {});

      window.location.href = "/";
    } catch {
      setDeleteServerError("Error de conexión al procesar la baja.");
    }
  };

  const isSuperAdmin = profile?.role === "super_admin";
  const inputSurfaceClass =
    "!bg-white !border-[#E6ECE9] focus:!border-primary !py-2.5";

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <Header />

      <main className="flex-1 max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 w-full space-y-6">
        {/* Cabecera editorial limpia */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E6ECE9]">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              Mi cuenta
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-[#111816]">
              Mi Perfil
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/orders"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:border-primary/40 border border-[#E6ECE9] text-xs font-semibold text-[#111816] transition-colors"
            >
              <PackageCheck className="w-3.5 h-3.5 text-primary" />
              <span>Mis pedidos ({stats.ordersCount})</span>
            </Link>
            <Link
              href="/productos"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary hover:bg-primary-600 text-xs font-semibold text-white transition-colors"
            >
              <Store className="w-3.5 h-3.5" />
              <span>Catálogo</span>
            </Link>
          </div>
        </header>

        {loading ? (
          <div className="bg-white border border-[#E6ECE9] rounded-3xl py-16 flex flex-col items-center justify-center gap-3 text-[#52605B] shadow-xs">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <span className="text-xs sm:text-sm">Cargando tu perfil...</span>
          </div>
        ) : !profile ? (
          <div className="p-8 rounded-3xl bg-white border border-[#E6ECE9] text-center space-y-3 shadow-xs">
            <p className="text-sm text-[#52605B]">
              No pudimos cargar tu perfil. Intenta iniciar sesión nuevamente.
            </p>
            <Link
              href="/auth/login?callbackUrl=/profile"
              className="inline-flex px-5 py-2.5 rounded-full bg-primary hover:bg-primary-600 text-white text-xs font-semibold transition-colors"
            >
              Iniciar sesión
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {feedback && (
              <div
                role="status"
                className={`p-4 rounded-2xl border text-xs sm:text-sm font-medium flex items-center gap-2.5 ${
                  feedback.type === "success"
                    ? "bg-[#EBF2EE] border-primary/20 text-primary"
                    : "bg-red-50 border-red-200 text-red-800"
                }`}
              >
                {feedback.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            {/* Tarjeta principal de perfil */}
            <form
              onSubmit={profileForm.handleSubmit(handleSaveProfile)}
              noValidate
              className="bg-white border border-[#E6ECE9] rounded-3xl p-6 sm:p-8 shadow-xs space-y-7"
            >
              {/* Avatar */}
              <div className="flex flex-col sm:flex-row items-center gap-5 pb-6 border-b border-[#E6ECE9]">
                <div className="relative">
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden ring-2 ring-[#E6ECE9] bg-[#111816] text-white flex items-center justify-center font-serif text-2xl font-bold">
                    {avatarPreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarPreview}
                        alt={profile.name || "Avatar"}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>
                        {getInitials(watchedName || profile.name, profile.email)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Cambiar foto de perfil"
                    className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-primary hover:bg-primary-600 text-white border-2 border-white flex items-center justify-center shadow-xs cursor-pointer transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarFileChange}
                    className="hidden"
                  />
                </div>

                <div className="text-center sm:text-left space-y-1 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <h2 className="font-serif text-xl font-bold text-[#111816] truncate">
                      {profile.name || profile.email.split("@")[0]}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#F6F8F7] border border-[#E6ECE9] text-primary text-[10px] font-semibold uppercase tracking-wider">
                      {profile.role === "super_admin"
                        ? "Super Admin"
                        : profile.role === "admin"
                          ? "Admin"
                          : "Cliente"}
                    </span>
                  </div>
                  <p className="text-xs text-[#52605B]">{profile.email}</p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3.5 py-1.5 rounded-full bg-[#F6F8F7] hover:bg-[#EBF2EE] border border-[#E6ECE9] text-[#111816] text-xs font-semibold cursor-pointer transition-colors"
                    >
                      Cambiar foto
                    </button>
                    {avatarPreview && (
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarPreview(null);
                          setPendingAvatarDataUrl(null);
                          setRemoveAvatar(true);
                        }}
                        className="px-3 py-1.5 rounded-full text-[#52605B] hover:text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer transition-colors"
                      >
                        Quitar foto
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Datos personales */}
              <div className="space-y-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#52605B] flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-primary" />
                  <span>Datos personales</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormInput
                    label="Nombre completo"
                    required
                    placeholder="Ej. María Fernanda López"
                    className={inputSurfaceClass}
                    error={profileForm.formState.errors.name?.message}
                    {...profileForm.register("name")}
                  />

                  <FormInput
                    label="Teléfono / WhatsApp"
                    type="tel"
                    icon={<Phone className="w-3.5 h-3.5 text-[#52605B]" />}
                    placeholder="Ej. 999 888 777"
                    className={inputSurfaceClass}
                    error={profileForm.formState.errors.phone?.message}
                    {...profileForm.register("phone")}
                  />

                  <FormInput
                    label="Correo electrónico"
                    type="email"
                    icon={<Mail className="w-3.5 h-3.5 text-[#52605B]" />}
                    value={profile.email}
                    disabled
                    readOnly
                    containerClassName="sm:col-span-2"
                    className="!bg-[#F6F8F7] !border-[#E6ECE9] !text-[#7E8B86] cursor-not-allowed !py-2.5"
                    helperText="Identificador principal de tu cuenta Apolena."
                  />
                </div>
              </div>

              {/* Dirección predeterminada */}
              <div className="space-y-4 pt-5 border-t border-[#E6ECE9]">
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#52605B] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-primary" />
                    <span>Dirección predeterminada de envío</span>
                  </h3>
                  <p className="text-xs text-[#7E8B86] mt-0.5">
                    Opcional. Se prellenará automáticamente en tus próximos
                    pedidos.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <FormInput
                    label="Departamento"
                    placeholder="Ej. Lima"
                    className={inputSurfaceClass}
                    error={profileForm.formState.errors.department?.message}
                    {...profileForm.register("department")}
                  />
                  <FormInput
                    label="Provincia"
                    placeholder="Ej. Lima"
                    className={inputSurfaceClass}
                    error={profileForm.formState.errors.province?.message}
                    {...profileForm.register("province")}
                  />
                  <FormInput
                    label="Distrito"
                    placeholder="Ej. Miraflores"
                    className={inputSurfaceClass}
                    error={profileForm.formState.errors.district?.message}
                    {...profileForm.register("district")}
                  />
                  <FormInput
                    label="Dirección exacta"
                    placeholder="Ej. Av. Larco 1234, Dpto. 502"
                    containerClassName="sm:col-span-3"
                    className={inputSurfaceClass}
                    error={profileForm.formState.errors.address?.message}
                    {...profileForm.register("address")}
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={profileForm.formState.isSubmitting}
                  className="w-full sm:w-auto px-6 py-3 rounded-full bg-primary hover:bg-primary-600 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {profileForm.formState.isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Guardando...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Guardar cambios</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Zona de baja de cuenta */}
            <section className="bg-white border border-[#E6ECE9] rounded-3xl p-6 sm:p-7 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-[#111816]">
                  Eliminar cuenta
                </h3>
                <p className="text-xs text-[#52605B] leading-relaxed max-w-lg">
                  Se eliminarán definitivamente tu perfil, tus vistas previas (
                  {stats.jobsCount}), tus pedidos ({stats.ordersCount}) y los
                  archivos asociados.
                </p>
              </div>

              {isSuperAdmin ? (
                <div className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F6F8F7] border border-[#E6ECE9] text-[#52605B] text-xs font-semibold shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Super Admin protegido</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    deleteForm.reset({ confirmation: "" });
                    setDeleteServerError(null);
                    setShowDeleteModal(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-red-50 text-red-700 border border-red-200 text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Eliminar mi cuenta</span>
                </button>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Modal de confirmación de baja */}
      {showDeleteModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() =>
            !deleteForm.formState.isSubmitting && setShowDeleteModal(false)
          }
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar eliminación de cuenta"
        >
          <form
            onSubmit={deleteForm.handleSubmit(handleDeleteOwnAccount)}
            noValidate
            className="w-full max-w-md bg-white rounded-3xl p-6 sm:p-7 border border-[#E6ECE9] shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="font-serif text-xl font-bold text-[#111816]">
                  ¿Eliminar tu cuenta definitivamente?
                </h3>
                <p className="text-xs text-[#52605B] leading-relaxed">
                  Esta acción no se puede deshacer. Se borrarán tus datos
                  personales, retratos guardados y archivos en Apolena.
                </p>
              </div>
              <button
                type="button"
                disabled={deleteForm.formState.isSubmitting}
                onClick={() => setShowDeleteModal(false)}
                aria-label="Cerrar modal"
                className="p-2 rounded-full bg-[#F6F8F7] hover:bg-[#E6ECE9] text-[#52605B] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <FormInput
                label='Escribe "ELIMINAR" para confirmar'
                required
                placeholder="ELIMINAR"
                autoComplete="off"
                className="!bg-white !border-red-200 focus:!border-red-500 font-mono uppercase"
                error={deleteForm.formState.errors.confirmation?.message}
                {...deleteForm.register("confirmation")}
              />
              {deleteServerError && (
                <FormFieldError message={deleteServerError} />
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deleteForm.formState.isSubmitting}
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2.5 rounded-full bg-white hover:bg-[#F6F8F7] border border-[#E6ECE9] text-[#52605B] text-xs font-semibold cursor-pointer transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={
                  deleteForm.formState.isSubmitting ||
                  watchedDeleteConfirm.trim().toUpperCase() !== "ELIMINAR"
                }
                className="px-5 py-2.5 rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {deleteForm.formState.isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Eliminando...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirmar baja</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      <Footer />
    </div>
  );
}
