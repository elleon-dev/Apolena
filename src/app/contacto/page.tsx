import type { Metadata } from "next";
import Header from "@/components/Header";
import ContactSection from "@/components/ContactSection";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "Contacto y Atención al Cliente",
  description:
    "Escríbenos por WhatsApp o mediante nuestro formulario para consultas sobre cuadros personalizados de mascotas, fotolienzos, medidas 300 DPI o envíos a todo el Perú.",
  alternates: {
    canonical: "/contacto",
  },
};

export default function ContactoPage() {
  return (
    <main className="min-h-screen bg-[#FFFBF2] text-[#141414]">
      <Header />
      <div className="pt-4 sm:pt-6">
        <ContactSection headingAs="h1" />
      </div>
      <Footer />
    </main>
  );
}
