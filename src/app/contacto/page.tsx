import type { Metadata } from "next";
import Header from "@/components/Header";
import ContactSection from "@/components/ContactSection";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "Contacto y Atención al Cliente",
  description:
    "Escríbenos por WhatsApp o correo para consultas sobre cuadros personalizados de mascotas, fotolienzos, medidas 300 DPI o envíos a todo el Perú.",
  alternates: {
    canonical: "/contacto",
  },
};

export default function ContactoPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <Header />
      <main className="flex-1">
        <ContactSection headingAs="h1" />
      </main>
      <Footer />
    </div>
  );
}
