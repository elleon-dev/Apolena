"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Mail,
  MapPin,
  MessageCircle,
  PackageSearch,
} from "lucide-react";

interface ContactSectionProps {
  headingAs?: "h1" | "h2";
}

export default function ContactSection({
  headingAs = "h2",
}: ContactSectionProps) {
  const HeadingTag = headingAs;

  return (
    <section
      id="contacto"
      className="w-full py-12 sm:py-16 lg:py-20 bg-[#F6F8F7] text-[#111816] scroll-mt-20"
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Cabecera editorial limpia */}
        <div className="text-center max-w-xl mx-auto space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            Atención al cliente
          </p>
          <HeadingTag className="font-serif italic text-3xl sm:text-4xl lg:text-[42px] font-bold text-[#111816] leading-tight">
            ¿En qué podemos ayudarte?
          </HeadingTag>
          <p className="text-xs sm:text-sm text-[#52605B] leading-relaxed">
            Escríbenos por nuestros canales oficiales. Te ayudamos con fotos,
            estilos, medidas o el estado de tu pedido.
          </p>
        </div>

        {/* Canal principal: WhatsApp */}
        <div className="bg-white border border-[#E6ECE9] rounded-3xl p-6 sm:p-8 shadow-xs text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#EBF2EE] text-primary flex items-center justify-center mx-auto">
            <MessageCircle className="w-6 h-6" />
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
              Respuesta rápida
            </p>
            <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#111816]">
              WhatsApp oficial de Apolena
            </h3>
            <p className="text-xs sm:text-sm text-[#52605B] max-w-md mx-auto leading-relaxed">
              Resolvemos tus dudas en minutos sobre fotografías, diseños,
              enmarcados y envíos a Lima o provincias.
            </p>
          </div>

          <div className="pt-1">
            <a
              href="https://wa.me/51993920853?text=Hola%20Apolena%2C%20tengo%20una%20consulta%20sobre%20mi%20pedido"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 py-3.5 px-7 rounded-full bg-primary hover:bg-primary-600 text-white font-semibold text-sm transition-colors"
            >
              <span>Chatear por WhatsApp (+51 993 920 853)</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Canales e información */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-white border border-[#E6ECE9] shadow-2xs flex flex-col items-center text-center space-y-2">
            <div className="w-10 h-10 rounded-xl bg-[#F6F8F7] border border-[#E6ECE9] text-primary flex items-center justify-center">
              <Mail className="w-4 h-4" />
            </div>
            <h4 className="text-[11px] font-semibold text-[#7E8B86] uppercase tracking-[0.12em]">
              Correo electrónico
            </h4>
            <a
              href="mailto:apolenaperu@gmail.com"
              className="text-sm font-semibold text-[#111816] hover:text-primary transition-colors"
            >
              apolenaperu@gmail.com
            </a>
            <p className="text-xs text-[#52605B]">
              Respuesta en menos de 2 horas hábiles
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-[#E6ECE9] shadow-2xs flex flex-col items-center text-center space-y-2">
            <div className="w-10 h-10 rounded-xl bg-[#F6F8F7] border border-[#E6ECE9] text-primary flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
            <h4 className="text-[11px] font-semibold text-[#7E8B86] uppercase tracking-[0.12em]">
              Taller y despacho
            </h4>
            <p className="text-sm font-semibold text-[#111816]">Lima, Perú</p>
            <p className="text-xs text-[#52605B]">
              Delivery en Lima y envíos a todo el país
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-[#E6ECE9] shadow-2xs flex flex-col items-center text-center space-y-2">
            <div className="w-10 h-10 rounded-xl bg-[#F6F8F7] border border-[#E6ECE9] text-primary flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
            <h4 className="text-[11px] font-semibold text-[#7E8B86] uppercase tracking-[0.12em]">
              Horarios
            </h4>
            <p className="text-sm font-semibold text-[#111816]">
              Lun – Sáb: 8:30 a. m. – 8:30 p. m.
            </p>
            <p className="text-xs text-[#52605B]">
              Dom: 10:00 a. m. – 6:00 p. m.
            </p>
          </div>
        </div>

        {/* Acceso rápido a rastreo */}
        <div className="p-5 rounded-2xl bg-white border border-[#E6ECE9] shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EBF2EE] text-primary flex items-center justify-center shrink-0">
              <PackageSearch className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#111816]">
                ¿Ya tienes un pedido activo?
              </p>
              <p className="text-xs text-[#52605B]">
                Consulta el estado de fabricación y envío en tiempo real.
              </p>
            </div>
          </div>

          <Link
            href="/track"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[#111816] hover:bg-primary text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <span>Rastrear pedido</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
