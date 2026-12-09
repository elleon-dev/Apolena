import dynamic from "next/dynamic";
import Header from "@/components/Header";
import BannerCarousel from "@/components/BannerCarousel";
import StyleSelectionSection from "@/components/StyleSelectionSection";
import FotolienzoHomeSection from "@/components/FotolienzoHomeSection";
import HolidayCampaignBanner from "@/components/HolidayCampaignBanner";
import StepsSection from "@/components/StepsSection";
import AboutSection from "@/components/AboutSection";
import Footer from "@/components/Footer";
import { getWallArtCharacters } from "@/lib/db-service";
import { ENABLE_HOLIDAY_THEME } from "@/lib/seasonal-theme";

const TestimonialsSection = dynamic(
  () => import("@/components/TestimonialsSection"),
);
const ContactSection = dynamic(() => import("@/components/ContactSection"));
const FaqSection = dynamic(() => import("@/components/FaqSection"));
const HolidayGrinchWidget = dynamic(
  () => import("@/components/HolidayGrinchWidget"),
);

// ISR cada 60s: sirve el Home desde el Edge CDN en ~50 ms (mejora directa en tasa de carga Meta Ads)
export const revalidate = 60;

export default async function Home() {
  const characters = await getWallArtCharacters(true);

  return (
    <main className="min-h-screen bg-[#FFFBF2] text-[#141414]">
      <Header />
      {/* 1. Carrusel de Banners / Hero con Franja de Propuesta de Valor */}
      <BannerCarousel />
      {/* 2. Nueva Sección Oficial: Encuentra su estilo (cargada dinámicamente desde la BD) */}
      <StyleSelectionSection initialCharacters={characters} />
      {/* 2.2 Sección Oficial: Fotolienzo Personalizado */}
      <FotolienzoHomeSection />
      {/* 2.5 Banner Editorial de Campaña Navidad & Año Nuevo */}
      {ENABLE_HOLIDAY_THEME && <HolidayCampaignBanner />}
      {/* 3. Cómo Funciona (Pasos) */}
      <StepsSection />
      {/* 4. Quiénes Somos (Fondo Primary #174B3D con Logo Blanco) */}
      <AboutSection />
      {/* 5. Testimonios & Reseñas de Clientes */}
      <TestimonialsSection />
      {/* 6. Contacto & Atención al Cliente */}
      <ContactSection />
      {/* 7. Preguntas Frecuentes */}
      <FaqSection />
      {/* 8. Footer (Fondo Primary #174B3D con Logo Blanco) */}
      <Footer />
      {/* Personaje navideño flotante en esquina inferior derecha (cerrable) */}
      {ENABLE_HOLIDAY_THEME && <HolidayGrinchWidget />}
    </main>
  );
}
