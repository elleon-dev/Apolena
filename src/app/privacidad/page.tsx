import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "Política de Privacidad",
  description:
    "Política de Privacidad y Protección de Datos Personales de Apolena (www.apolena.shop): recopilación, uso, inicio de sesión con Google, seguridad, retención y derechos de los usuarios.",
};

export default function PrivacidadPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <Header />

      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 w-full space-y-8">
        {/* Encabezado editorial */}
        <header className="text-center space-y-2.5 max-w-2xl mx-auto">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            Protección de datos y privacidad
          </p>
          <h1 className="font-serif italic text-3xl sm:text-4xl font-bold text-[#111816] leading-tight">
            Política de Privacidad
          </h1>
          <p className="text-xs sm:text-sm text-[#52605B] leading-relaxed">
            En Apolena (<strong>https://www.apolena.shop</strong>), operado por{" "}
            <strong>Aldo Ticlla Valiente</strong> (RUC{" "}
            <strong>10487276958</strong>, domicilio en{" "}
            <strong>Jirón Vigil 265, Barranco, Lima, Perú</strong>), respetamos
            tu privacidad y protegemos tus datos personales conforme a la Ley
            N.º 29733 (Ley de Protección de Datos Personales del Perú) y las
            políticas de uso de datos de plataformas de autenticación como
            Google.
          </p>
          <span className="text-[11px] text-[#7E8B86] block font-medium pt-1">
            Última actualización · Diciembre 2026 · Lima, Perú
          </span>
        </header>

        {/* Contenido principal */}
        <article className="bg-white border border-[#E6ECE9] rounded-3xl p-6 sm:p-10 shadow-xs divide-y divide-[#E6ECE9] text-xs sm:text-sm text-[#394540] leading-relaxed">
          <section className="pb-7 space-y-3">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816]">
              1. Información que recopilamos
            </h2>
            <p>
              Recopilamos únicamente los datos necesarios para brindarte el
              servicio de diseño, personalización, producción y entrega de
              cuadros personalizados de mascotas:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#52605B]">
              <li>
                <strong className="text-[#111816]">
                  Datos de cuenta y autenticación:
                </strong>{" "}
                nombre completo, dirección de correo electrónico y fotografía de
                perfil cuando te registras o inicias sesión con correo o
                mediante Google.
              </li>
              <li>
                <strong className="text-[#111816]">
                  Fotografías y preferencias de personalización:
                </strong>{" "}
                la foto de tu mascota que subes voluntariamente, especie,
                estilo/personaje elegido, medida del cuadro, marco y nombre
                opcional en el lienzo.
              </li>
              <li>
                <strong className="text-[#111816]">
                  Datos de pedido y envío:
                </strong>{" "}
                nombre del destinatario, teléfono/WhatsApp, dirección exacta,
                distrito/provincia/departamento, referencia o ubicación GPS
                aproximada, documento para comprobante (DNI/CE/RUC) y captura
                del voucher de pago para su verificación.
              </li>
              <li>
                <strong className="text-[#111816]">
                  Datos técnicos y analítica:
                </strong>{" "}
                información básica de navegación (páginas visitadas,
                dispositivo, país de conexión) para garantizar la seguridad,
                disponibilidad regional y mejora continua de la tienda.
              </li>
            </ul>
          </section>

          <section className="py-7 space-y-3">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816]">
              2. Uso de datos obtenidos mediante Google (Google Sign-In)
            </h2>
            <p>
              Si eliges acceder a Apolena utilizando tu cuenta de Google,
              solicitamos únicamente los permisos básicos de identidad (
              <code className="text-xs bg-[#F6F8F7] px-1.5 py-0.5 rounded">
                openid
              </code>
              ,{" "}
              <code className="text-xs bg-[#F6F8F7] px-1.5 py-0.5 rounded">
                email
              </code>{" "}
              y{" "}
              <code className="text-xs bg-[#F6F8F7] px-1.5 py-0.5 rounded">
                profile
              </code>
              ), que nos proporcionan tu <strong>nombre</strong>,{" "}
              <strong>correo electrónico</strong> y{" "}
              <strong>foto de perfil</strong>.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#52605B]">
              <li>
                Usamos esta información exclusivamente para crear y autenticar
                tu cuenta en Apolena, guardar tus retratos generados, vincular
                tus pedidos y enviarte notificaciones transaccionales sobre el
                estado de tu compra.
              </li>
              <li>
                <strong className="text-[#111816]">
                  No vendemos, alquilamos ni compartimos
                </strong>{" "}
                tus datos de Google con terceros para fines publicitarios, de
                perfilado comercial o ajenos a la operación de Apolena.
              </li>
              <li>
                El uso de la información recibida de las APIs de Google por
                parte de Apolena cumple con la{" "}
                <a
                  href="https://developers.google.com/terms/api-services-user-data-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary font-semibold underline underline-offset-2 hover:text-primary-600"
                >
                  Política de Datos de Usuario de los Servicios de API de Google
                </a>
                , incluidos los requisitos de Uso Limitado.
              </li>
            </ul>
          </section>

          <section className="py-7 space-y-3">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816]">
              3. Finalidad del tratamiento y proveedores autorizados
            </h2>
            <p>
              Compartimos datos únicamente con proveedores tecnológicos y
              logísticos estrictamente indispensables para completar tu
              servicio:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#52605B]">
              <li>
                <strong className="text-[#111816]">
                  Procesamiento artístico de imágenes:
                </strong>{" "}
                las fotos de mascotas se procesan mediante motores de generación
                visual para crear las propuestas de retrato solicitadas por el
                usuario.
              </li>
              <li>
                <strong className="text-[#111816]">
                  Infraestructura y almacenamiento seguro:
                </strong>{" "}
                alojamiento web, base de datos y almacenamiento en la nube con
                cifrado en tránsito (HTTPS/TLS).
              </li>
              <li>
                <strong className="text-[#111816]">
                  Notificaciones y entrega física:
                </strong>{" "}
                envío de correos transaccionales sobre tu pedido y coordinación
                de despacho con nuestro servicio de reparto o agencia de envíos
                (reciben únicamente nombre, teléfono y dirección de entrega).
              </li>
              <li>
                <strong className="text-[#111816]">
                  Procesamiento seguro de pagos:
                </strong>{" "}
                los pagos con tarjeta o billeteras digitales se procesan
                mediante pasarelas certificadas PCI-DSS; Apolena nunca almacena
                números completos de tarjeta ni códigos CVV.
              </li>
            </ul>
            <div className="p-4 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] text-[#111816] text-xs font-medium">
              Nunca publicamos la fotografía de tu mascota ni tu retrato en
              redes sociales o publicidad sin tu autorización previa.
            </div>
          </section>

          <section className="py-7 space-y-3">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816]">
              4. Seguridad, almacenamiento y cookies
            </h2>
            <p>
              Implementamos medidas técnicas y organizativas para resguardar tu
              información: comunicaciones cifradas mediante HTTPS, cookies de
              sesión seguras (
              <code className="text-xs bg-[#F6F8F7] px-1.5 py-0.5 rounded">
                httpOnly
              </code>{" "}
              y{" "}
              <code className="text-xs bg-[#F6F8F7] px-1.5 py-0.5 rounded">
                SameSite
              </code>
              ), control de acceso por roles para administración y acceso
              restringido a archivos maestros en alta resolución (solo
              disponibles para el titular autenticado de la orden).
            </p>
            <p className="text-[#52605B]">
              Utilizamos cookies esenciales para mantener tu sesión activa y
              herramientas de analítica web (Google Analytics 4) para medir el
              funcionamiento general del sitio y mejorar la experiencia de
              compra.
            </p>
          </section>

          <section className="py-7 space-y-3">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816]">
              5. Conservación y eliminación de datos
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-[#52605B]">
              <li>
                <strong className="text-[#111816]">
                  Retratos no comprados:
                </strong>{" "}
                las fotografías subidas y los retratos generados que no estén
                asociados a una orden se eliminan automáticamente de nuestros
                servidores y almacenamiento pasado un plazo de{" "}
                <strong className="text-[#111816]">30 días</strong>.
              </li>
              <li>
                <strong className="text-[#111816]">
                  Órdenes y comprobantes:
                </strong>{" "}
                conservamos los datos del pedido durante{" "}
                <strong className="text-[#111816]">12 meses</strong> (o el plazo
                requerido por normativa tributaria y de defensa del consumidor)
                para garantizar el seguimiento, la descarga de tu recuerdo
                digital HD y la atención postventa.
              </li>
              <li>
                <strong className="text-[#111816]">
                  Eliminación a solicitud del usuario:
                </strong>{" "}
                puedes solicitar en cualquier momento la eliminación de tu
                cuenta y de tus datos personales desde tu perfil o escribiéndonos
                a nuestro correo oficial.
              </li>
            </ul>
          </section>

          <section className="pt-7 space-y-3">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816]">
              6. Tus derechos y canales de contacto
            </h2>
            <p>
              Puedes ejercer tus derechos de acceso, rectificación, cancelación,
              oposición (derechos ARCO) o solicitar la revocación de permisos y
              eliminación de tu cuenta escribiéndonos a{" "}
              <a
                href="mailto:apolenaperu@gmail.com"
                className="text-primary font-semibold underline underline-offset-2 hover:text-primary-600"
              >
                apolenaperu@gmail.com
              </a>{" "}
              o vía WhatsApp al{" "}
              <a
                href="https://wa.me/51993920853"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary font-semibold underline underline-offset-2 hover:text-primary-600"
              >
                +51 993 920 853
              </a>
              . Atenderemos tu solicitud en un plazo máximo de 5 días hábiles.
              Si consideras que tu solicitud no fue atendida conforme a ley,
              puedes acudir a la Autoridad Nacional de Protección de Datos
              Personales del Perú.
            </p>
          </section>
        </article>

        {/* Documentos relacionados */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link
            href="/libro-de-reclamaciones"
            className="p-5 rounded-2xl bg-white border border-[#E6ECE9] hover:border-primary/40 flex items-center justify-between group transition-colors shadow-2xs"
          >
            <div>
              <span className="text-xs font-bold text-[#111816] group-hover:text-primary transition-colors">
                Libro de Reclamaciones
              </span>
              <p className="text-[11px] text-[#52605B] mt-1">
                Registra un reclamo o queja oficial conforme a INDECOPI.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-[#7E8B86] group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0 ml-3" />
          </Link>

          <Link
            href="/terminos"
            className="p-5 rounded-2xl bg-white border border-[#E6ECE9] hover:border-primary/40 flex items-center justify-between group transition-colors shadow-2xs"
          >
            <div>
              <span className="text-xs font-bold text-[#111816] group-hover:text-primary transition-colors">
                Términos y Condiciones
              </span>
              <p className="text-[11px] text-[#52605B] mt-1">
                Conoce el funcionamiento del pedido, envíos y garantías.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-[#7E8B86] group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0 ml-3" />
          </Link>

          <Link
            href="/productos"
            className="p-5 rounded-2xl bg-white border border-[#E6ECE9] hover:border-primary/40 flex items-center justify-between group transition-colors shadow-2xs"
          >
            <div>
              <span className="text-xs font-bold text-[#111816] group-hover:text-primary transition-colors">
                Catálogo
              </span>
              <p className="text-[11px] text-[#52605B] mt-1">
                Explora estilos, tamaños y acabados para tu mascota.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-[#7E8B86] group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0 ml-3" />
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}
