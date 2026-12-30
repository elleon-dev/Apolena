"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import Navbar from "@/components/Header";
import Footer from "@/components/Footer";
import {
  Heart,
  Sparkles,
  Landmark,
  PawPrint,
  ArrowRight,
  ShieldCheck,
  Award,
  Compass,
  Eye,
  CheckCircle2,
  SunMedium,
} from "lucide-react";

const PILLARS = [
  {
    number: "01",
    icon: Sparkles,
    tag: "Identidad única",
    title: "Su personalidad, protagonista",
    description:
      "Esa mirada curiosa, su expresión seria o su aire de dueño de la casa. Nos inspiran los detalles que hacen única a tu mascota para convertirla en la estrella de su propio retrato.",
  },
  {
    number: "02",
    icon: Heart,
    tag: "Vínculo eterno",
    title: "Un recuerdo con significado",
    description:
      "Creamos retratos para celebrar su compañía, sorprender a alguien que ama a su mascota o recordar con cariño a quien dejó huella en casa.",
  },
  {
    number: "03",
    icon: Landmark,
    tag: "Orgullo peruano",
    title: "Creatividad con raíces",
    description:
      "Combinamos estilos clásicos y contemporáneos con diseños inspirados en la cultura peruana: colores, historias y tradiciones que nos representan.",
  },
  {
    number: "04",
    icon: PawPrint,
    tag: "Nuestra inspiración",
    title: "De nuestra familia a la tuya",
    description:
      "Apolena nace del cariño por Apolo y Athena, nuestros gatos y la inspiración detrás de este proyecto. Ese vínculo guía cada obra que preparamos.",
  },
];

const CORE_VALUES = [
  {
    title: "Amor por los animales",
    detail:
      "Cada retrato nace desde el respeto y la admiración por el vínculo genuino con tu mascota.",
  },
  {
    title: "Calidad artesanal",
    detail:
      "Cuidamos la impresión en lienzo canvas y el montaje manual para que tu cuadro perdure.",
  },
  {
    title: "Identidad y creatividad",
    detail:
      "Unimos arte clásico, tendencias actuales y esencia peruana en piezas pensadas a medida.",
  },
  {
    title: "Cercanía y confianza",
    detail:
      "Ves la vista previa antes de ordenar para asegurarte de amar el resultado final.",
  },
];

function RevealOnScroll({
  children,
  delayMs = 0,
  className = "",
}: {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`transition-all duration-600 ease-out ${
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
      } ${className}`}
    >
      {children}
    </div>
  );
}

export default function QuienesSomosPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <Navbar />

      <main className="flex-1 overflow-x-hidden">
        {/* HERO PRINCIPAL */}
        <section className="py-10 sm:py-16 lg:py-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                Quiénes somos
              </p>

              <h1 className="font-serif italic text-3xl sm:text-4xl lg:text-[46px] font-bold text-[#111816] leading-[1.12] tracking-tight">
                Celebrar ese amor que tiene nombre, patas y personalidad.
              </h1>

              <div className="space-y-3.5 text-sm sm:text-base text-[#52605B] leading-relaxed">
                <p>
                  En <strong className="font-semibold text-[#111816]">Apolena</strong>{" "}
                  transformamos las fotos de tus mascotas en retratos llenos de
                  carácter, creatividad y cariño. Queremos que cada cuadro te
                  haga sonreír y refleje lo que tu compañero significa para ti.
                </p>
                <p className="text-[#111816] font-medium border-l-2 border-primary pl-4 italic">
                  &ldquo;Porque quien ocupa un lugar tan especial en tu vida
                  también merece uno en tu pared.&rdquo;
                </p>
              </div>

              <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-3">
                <Link
                  href="/productos"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-primary hover:bg-primary-600 text-white font-semibold text-sm transition-colors"
                >
                  <span>Explorar catálogo</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="pt-4 border-t border-[#E6ECE9] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#52605B]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-primary" />
                  Vista previa antes de pagar
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-primary" />
                  Lienzo canvas y envíos a todo el Perú
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative rounded-3xl overflow-hidden border border-[#E6ECE9] bg-white shadow-xs aspect-square sm:aspect-[4/3] lg:aspect-square">
                <Image
                  src="/images/quienes-somos/perro-policia.jpg"
                  alt="Cuadro personalizado de perro policía Apolena en lienzo canvas"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover object-center"
                />
                <div className="absolute bottom-4 left-4 right-4 sm:right-auto bg-white/95 backdrop-blur-xs border border-[#E6ECE9] rounded-2xl px-4 py-2.5 shadow-sm flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#EBF2EE] text-primary flex items-center justify-center shrink-0">
                    <PawPrint className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
                      Arte hecho a medida
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-[#111816]">
                      Inspirado en Apolo &amp; Athena
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* MISIÓN, VISIÓN Y VALORES */}
        <section className="py-12 sm:py-16 lg:py-20 px-4 sm:px-6 lg:px-8 bg-white border-y border-[#E6ECE9]">
          <div className="max-w-6xl mx-auto space-y-10">
            <RevealOnScroll className="max-w-xl mx-auto text-center space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                Nuestro propósito
              </p>
              <h2 className="font-serif italic text-3xl sm:text-4xl font-bold text-[#111816]">
                Misión, visión y valores
              </h2>
              <p className="text-xs sm:text-sm text-[#52605B]">
                Los principios que guían cada cuadro personalizado que creamos
                para tu hogar.
              </p>
            </RevealOnScroll>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <RevealOnScroll delayMs={60}>
                <div className="h-full rounded-3xl bg-[#F6F8F7] border border-[#E6ECE9] p-6 sm:p-8 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-[#E6ECE9] text-primary flex items-center justify-center">
                    <Compass className="w-5 h-5" />
                  </div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7E8B86]">
                    Lo que hacemos hoy
                  </p>
                  <h3 className="font-serif text-2xl font-bold text-[#111816]">
                    Nuestra misión
                  </h3>
                  <p className="text-sm text-[#52605B] leading-relaxed">
                    Inmortalizar el amor y la personalidad única de cada mascota
                    a través de retratos artísticos de alta calidad, brindando
                    una experiencia cercana y creativa que convierta cada
                    recuerdo en una pieza especial para el hogar.
                  </p>
                </div>
              </RevealOnScroll>

              <RevealOnScroll delayMs={120}>
                <div className="h-full rounded-3xl bg-[#F6F8F7] border border-[#E6ECE9] p-6 sm:p-8 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-[#E6ECE9] text-primary flex items-center justify-center">
                    <Eye className="w-5 h-5" />
                  </div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7E8B86]">
                    Hacia dónde vamos
                  </p>
                  <h3 className="font-serif text-2xl font-bold text-[#111816]">
                    Nuestra visión
                  </h3>
                  <p className="text-sm text-[#52605B] leading-relaxed">
                    Ser la marca referente en arte personalizado de mascotas en
                    el Perú y Latinoamérica, reconocida por fusionar el cariño
                    por los animales, el diseño contemporáneo y nuestras raíces
                    culturales en cada obra creada.
                  </p>
                </div>
              </RevealOnScroll>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {CORE_VALUES.map((val) => (
                <div
                  key={val.title}
                  className="rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] p-5 space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-[#111816] font-bold text-sm">
                    <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                    <span>{val.title}</span>
                  </div>
                  <p className="text-xs text-[#52605B] leading-relaxed">
                    {val.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* OFICIO ARTESANAL Y ¿QUÉ ES CANVAS? */}
        <section className="py-12 sm:py-16 lg:py-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto space-y-14 sm:space-y-20">
          {/* Bloque 1: Taller artesanal */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <RevealOnScroll className="lg:col-span-6 space-y-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                Oficio y materiales
              </p>

              <h2 className="font-serif italic text-3xl sm:text-4xl font-bold text-[#111816] leading-tight">
                Calidad que se ve. Cuidado que perdura.
              </h2>

              <p className="text-sm sm:text-base text-[#52605B] leading-relaxed">
                En <strong className="font-semibold text-[#111816]">Apolena</strong>{" "}
                combinamos la impresión sobre canvas con tintas ecosolventes y
                el cuidado del montaje artesanal. Trabajamos con un especialista
                con{" "}
                <strong className="font-semibold text-[#111816]">
                  20 años de experiencia
                </strong>{" "}
                y con manos artesanas que ensamblan el bastidor de madera,
                tensan la tela y cuidan cada acabado.
              </p>

              <div className="rounded-2xl bg-white border border-[#E6ECE9] p-4 sm:p-5 flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#F6F8F7] border border-[#E6ECE9] text-primary flex items-center justify-center shrink-0">
                  <SunMedium className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[#111816]">
                    Tip de conservación
                  </p>
                  <p className="text-xs text-[#52605B] leading-relaxed">
                    Colócalo en interiores, lejos del sol directo, humedad o
                    calor. Retira el polvo suavemente con un paño seco, sin
                    aplicar productos de limpieza.
                  </p>
                </div>
              </div>
            </RevealOnScroll>

            <RevealOnScroll delayMs={100} className="lg:col-span-6">
              <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
                <div className="relative rounded-2xl overflow-hidden border border-[#E6ECE9] bg-white aspect-[4/5]">
                  <Image
                    src="/images/quienes-somos/taller-bastidor.jpg"
                    alt="Ensamblaje artesanal de bastidor de madera en taller Apolena"
                    fill
                    sizes="(max-width: 1024px) 50vw, 25vw"
                    className="object-cover object-center"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent p-3.5">
                    <span className="text-xs font-semibold text-white">
                      Ensamblaje de precisión
                    </span>
                  </div>
                </div>

                <div className="relative rounded-2xl overflow-hidden border border-[#E6ECE9] bg-white aspect-[4/5] sm:translate-y-5">
                  <Image
                    src="/images/quienes-somos/taller-lijado.jpg"
                    alt="Lijado y acabado manual de bastidores de madera en Apolena"
                    fill
                    sizes="(max-width: 1024px) 50vw, 25vw"
                    className="object-cover object-center"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent p-3.5">
                    <span className="text-xs font-semibold text-white">
                      Acabado pulido a mano
                    </span>
                  </div>
                </div>
              </div>
            </RevealOnScroll>
          </div>

          {/* Bloque 2: ¿Qué es canvas? */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <RevealOnScroll
              delayMs={100}
              className="lg:col-span-6 order-2 lg:order-1"
            >
              <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
                <div className="relative rounded-2xl overflow-hidden border border-[#E6ECE9] bg-white aspect-[4/5]">
                  <Image
                    src="/images/quienes-somos/textura-canvas.jpg"
                    alt="Detalle de la textura de tela lienzo canvas de alta calidad"
                    fill
                    sizes="(max-width: 1024px) 50vw, 25vw"
                    className="object-cover object-center"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent p-3.5">
                    <span className="text-xs font-semibold text-white">
                      Trama de lienzo natural
                    </span>
                  </div>
                </div>

                <div className="relative rounded-2xl overflow-hidden border border-[#E6ECE9] bg-white aspect-[4/5] sm:translate-y-5">
                  <Image
                    src="/images/quienes-somos/borde-canvas.jpg"
                    alt="Cuadro canvas montado a mano sobre bastidor de madera con profundidad"
                    fill
                    sizes="(max-width: 1024px) 50vw, 25vw"
                    className="object-cover object-center"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent p-3.5">
                    <span className="text-xs font-semibold text-white">
                      Profundidad 3D
                    </span>
                  </div>
                </div>
              </div>
            </RevealOnScroll>

            <RevealOnScroll className="lg:col-span-6 order-1 lg:order-2 space-y-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                Nuestro soporte
              </p>

              <h3 className="font-serif italic text-3xl sm:text-4xl font-bold text-[#111816] leading-tight">
                ¿Qué es canvas?
              </h3>

              <p className="text-sm sm:text-base text-[#52605B] leading-relaxed">
                <strong className="font-semibold text-[#111816]">
                  Canvas significa lienzo:
                </strong>{" "}
                una tela con textura sobre la que imprimimos el retrato de tu
                mascota. Luego la tensamos y montamos a mano sobre un bastidor
                de madera para darle forma y profundidad.
              </p>

              <p className="font-serif text-lg sm:text-xl text-[#111816] border-l-2 border-primary pl-4 italic leading-snug">
                &ldquo;¿El resultado? Un cuadro con presencia de museo… y un
                protagonista que probablemente duerme en tu sofá.&rdquo;
              </p>
            </RevealOnScroll>
          </div>
        </section>

        {/* PILARES */}
        <section className="py-12 sm:py-16 lg:py-20 px-4 sm:px-6 lg:px-8 bg-white border-y border-[#E6ECE9]">
          <div className="max-w-6xl mx-auto space-y-10">
            <RevealOnScroll className="max-w-xl mx-auto text-center space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                Nuestra esencia
              </p>
              <h2 className="font-serif italic text-3xl sm:text-4xl font-bold text-[#111816]">
                Cada trazo cuenta su historia
              </h2>
              <p className="text-xs sm:text-sm text-[#52605B]">
                Unimos arte, identidad peruana y el amor por quienes llenan de
                alegría nuestros días.
              </p>
            </RevealOnScroll>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {PILLARS.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <RevealOnScroll key={item.number} delayMs={idx * 70}>
                    <article className="h-full bg-[#F6F8F7] border border-[#E6ECE9] rounded-3xl p-6 sm:p-7 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-white border border-[#E6ECE9] text-primary flex items-center justify-center">
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="font-serif text-2xl font-bold text-[#CBD5D0]">
                          {item.number}
                        </span>
                      </div>

                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
                        {item.tag}
                      </p>

                      <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#111816]">
                        {item.title}
                      </h3>

                      <p className="text-sm text-[#52605B] leading-relaxed">
                        {item.description}
                      </p>
                    </article>
                  </RevealOnScroll>
                );
              })}
            </div>
          </div>
        </section>

        {/* CTA FINAL */}
        <section className="py-12 sm:py-16 lg:py-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto">
          <RevealOnScroll>
            <div className="rounded-3xl bg-primary text-white px-6 py-10 sm:px-12 sm:py-14 text-center space-y-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/75">
                Apolena Studio · Perú
              </p>

              <h2 className="font-serif italic text-2xl sm:text-4xl font-bold leading-tight max-w-2xl mx-auto">
                Tú nos compartes su foto. Nosotros la convertimos en un recuerdo
                único.
              </h2>

              <p className="text-xs sm:text-sm text-white/80 max-w-md mx-auto leading-relaxed">
                Elige tu diseño favorito, personaliza el tamaño y recibe un
                cuadro listo para colgar en casa.
              </p>

              <div className="pt-2">
                <Link
                  href="/productos"
                  className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-white hover:bg-[#F6F8F7] text-[#111816] font-semibold text-sm transition-colors"
                >
                  <span>Crear el retrato de mi mascota</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </RevealOnScroll>
        </section>
      </main>

      <Footer />
    </div>
  );
}
