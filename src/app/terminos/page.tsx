import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "Términos y Condiciones",
  description:
    "Términos y Condiciones de Apolena (www.apolena.shop): pedidos personalizados, precios, entregas en Lima y provincias, cambios, devoluciones y Libro de Reclamaciones.",
};

export default function TerminosPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#111816]">
      <Header />

      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 w-full space-y-8">
        {/* Encabezado editorial */}
        <header className="text-center space-y-2.5 max-w-2xl mx-auto">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            Condiciones del servicio
          </p>
          <h1 className="font-serif italic text-3xl sm:text-4xl font-bold text-[#111816] leading-tight">
            Términos y Condiciones
          </h1>
          <span className="text-[11px] text-[#7E8B86] block font-medium pt-0.5">
            Última actualización · Diciembre 2026 · Lima, Perú
          </span>
        </header>

        {/* Contenido de cláusulas */}
        <article className="bg-white border border-[#E6ECE9] rounded-3xl p-6 sm:p-10 shadow-xs divide-y divide-[#E6ECE9] text-xs sm:text-sm text-[#394540] leading-relaxed">
          <section className="pb-7 space-y-2.5">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816]">
              1. Quiénes somos e identificación del proveedor
            </h2>
            <p>
              <strong>APOLENA</strong> (
              <code className="text-xs bg-[#F6F8F7] px-1.5 py-0.5 rounded">
                https://www.apolena.shop
              </code>
              ) es una tienda en línea de cuadros y fotolienzos personalizados
              en Perú, operada por <strong>Aldo Ticlla Valiente</strong>, con{" "}
              <strong>RUC 10487276958</strong> y domicilio en{" "}
              <strong>Jirón Vigil 265, Barranco, Lima, Perú</strong>. Para
              consultas sobre tu pedido puedes escribirnos a{" "}
              <a
                href="mailto:apolenaperu@gmail.com"
                className="text-primary font-semibold underline underline-offset-2 hover:text-primary-600"
              >
                apolenaperu@gmail.com
              </a>{" "}
              o al WhatsApp{" "}
              <a
                href="https://wa.me/51993920853"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary font-semibold underline underline-offset-2 hover:text-primary-600"
              >
                +51 993 920 853
              </a>
              .
            </p>
          </section>

          <section className="py-7 space-y-3">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816]">
              2. Cómo funciona tu pedido
            </h2>
            <p>
              Elige un estilo, tamaño y acabado entre las opciones disponibles y
              sube la foto de tu mascota. Usamos herramientas de diseño gráfico
              automatizadas para generar un retrato personalizado a partir de la
              imagen y el estilo que elegiste. Si la foto no tiene la calidad
              suficiente para trabajar el retrato, te pediremos otra y te
              informaremos si esto afecta el plazo de entrega.
            </p>
            <p>
              Las imágenes de la galería muestran ejemplos de cada estilo. La
              pose, el fondo y otros detalles pueden variar según la foto y el
              diseño elegido. Las diferencias de brillo y color entre pantallas
              y materiales pueden producir variaciones leves en la impresión. El
              cuadro entregado debe ajustarse a las características ofrecidas y
              a las opciones que seleccionaste.
            </p>
            <div className="p-4 rounded-2xl bg-[#F6F8F7] border border-[#E6ECE9] text-[#111816] text-xs">
              <strong>Vista previa y producción:</strong> Podrás visualizar y
              aprobar el diseño antes de ordenar. El diseño no entra en
              producción hasta que se apruebe y se realice el pago
              correspondiente.
            </div>
          </section>

          <section className="py-7 space-y-2.5">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816]">
              3. Fotos que subes
            </h2>
            <p>
              Al subir una foto, confirmas que tienes permiso para usarla y
              autorizas a APOLENA a utilizarla para generar, preparar e imprimir
              tu retrato y atender consultas relacionadas con ese pedido. Sube
              imágenes centradas en tu mascota. Si aparecen personas
              identificables, recorta la imagen antes de enviarla. Para publicar
              tu foto o retrato en nuestra web, redes sociales o publicidad, te
              pediremos una autorización aparte.
            </p>
          </section>

          <section className="py-7 space-y-2.5">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816]">
              4. Precios, pago y confirmación
            </h2>
            <p>
              Los precios se muestran en soles peruanos (S/ / PEN) e incluyen
              los impuestos aplicables. Aceptamos pagos en línea con tarjetas de
              crédito y débito (Visa, Mastercard, American Express y Diners
              Club), Yape, Plin y transferencias bancarias. Antes de pagar
              podrás revisar el estilo, tamaño, acabado y precio final, así como
              la cobertura y el plazo de entrega. El envío está incluido en el
              precio para zona de Lima Metropolitana. Cualquier costo adicional
              aplicable a tu dirección (provincias) se mostrará antes de que
              confirmes el pago.
            </p>
            <p>
              Una vez confirmado el pedido, te enviaremos su número y los
              detalles de la compra por correo. Si detectas un error en la foto,
              la dirección o las opciones seleccionadas, escríbenos cuanto antes
              para revisar si todavía podemos corregirlo.
            </p>
          </section>

          <section className="py-7 space-y-2.5">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816]">
              5. Producción y entrega
            </h2>
            <p>
              El plazo informado al comprar incluye la preparación, impresión y
              entrega del cuadro según la zona seleccionada. El plazo se cuenta
              desde el pago en su totalidad.
            </p>
            <p>
              Verifica que la dirección y los datos de contacto estén completos.
              Si surge un retraso o una incidencia con el envío, te
              contactaremos para informarte y coordinar la solución. Si la
              entrega falla por una dirección incorrecta o porque no fue posible
              contactar a la persona que debía recibir el cuadro, coordinaremos
              contigo la reprogramación y te informaremos de cualquier costo
              aplicable.
            </p>
          </section>

          <section
            id="cambios-y-devoluciones"
            className="py-7 space-y-3 scroll-mt-24"
          >
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816]">
              6. Política de Cambios, Cancelaciones y Devoluciones
            </h2>
            <p>
              <strong className="text-[#111816]">
                Si cambias de opinión:
              </strong>{" "}
              Escríbenos dentro de las primeras horas posteriores a tu compra
              (antes de que el pedido ingrese a fabricación) para solicitar un
              cambio o cancelación con reembolso íntegro. Una vez iniciada la
              producción personalizada, no aplican cambios ni devoluciones por
              cambio de opinión, sin perjuicio de los derechos que te reconoce
              la ley.
            </p>
            <p>
              <strong className="text-[#111816]">
                Si tu cuadro llega dañado, presenta un defecto o difiere de lo
                ofrecido:
              </strong>{" "}
              Tienes hasta <strong>7 días calendario</strong> desde la recepción
              para escribirnos a{" "}
              <a
                href="mailto:apolenaperu@gmail.com"
                className="text-primary font-semibold underline underline-offset-2 hover:text-primary-600"
              >
                apolenaperu@gmail.com
              </a>{" "}
              o al WhatsApp +51 993 920 853 indicando tu número de pedido y
              fotos del producto/empaque. Evaluaremos tu caso en máximo 48 horas
              hábiles y coordinaremos sin costo adicional la reposición o la
              devolución del 100% del importe pagado.
            </p>
            <p>
              <strong className="text-[#111816]">Plazo de reembolso:</strong>{" "}
              Una vez aprobada la devolución, el extorno se tramita al mismo
              medio de pago o tarjeta utilizada en la compra dentro de{" "}
              <strong>3 a 5 días hábiles</strong> (el abono visible en el
              estado de cuenta de tu banco puede tomar entre 7 y 15 días hábiles
              adicionales según la entidad emisora).
            </p>
          </section>

          <section className="pt-7 space-y-2.5">
            <h2 className="font-serif text-lg sm:text-xl font-bold text-[#111816]">
              7. Atención y Libro de Reclamaciones
            </h2>
            <p>
              Puedes comunicarte con nosotros en{" "}
              <a
                href="mailto:apolenaperu@gmail.com"
                className="text-primary font-semibold underline underline-offset-2 hover:text-primary-600"
              >
                apolenaperu@gmail.com
              </a>{" "}
              o al WhatsApp{" "}
              <a
                href="https://wa.me/51993920853"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary font-semibold underline underline-offset-2 hover:text-primary-600"
              >
                +51 993 920 853
              </a>
              . Además, ponemos a tu disposición nuestro{" "}
              <Link
                href="/libro-de-reclamaciones"
                className="text-primary font-semibold underline underline-offset-2 hover:text-primary-600"
              >
                Libro de Reclamaciones Virtual
              </Link>{" "}
              conforme a la Ley N.° 29571 (respuesta en un plazo máximo de 15
              días hábiles).
            </p>
            <p className="text-xs text-[#7E8B86]">
              Las condiciones informadas al momento de la compra se aplican a tu
              pedido. Las actualizaciones que publiquemos se aplicarán a los
              pedidos confirmados a partir de su entrada en vigor.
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
            href="/privacidad"
            className="p-5 rounded-2xl bg-white border border-[#E6ECE9] hover:border-primary/40 flex items-center justify-between group transition-colors shadow-2xs"
          >
            <div>
              <span className="text-xs font-bold text-[#111816] group-hover:text-primary transition-colors">
                Política de Privacidad
              </span>
              <p className="text-[11px] text-[#52605B] mt-1">
                Conoce qué información usamos y cómo cuidamos tus datos.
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
