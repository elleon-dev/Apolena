export interface HomeGoogleReviewItem {
  id: string;
  author: string;
  initials: string;
  avatarBg: string;
  rating: number;
  text: string;
  photoUrl?: string;
  photoAlt?: string;
}

export interface HomeStepItem {
  number: string;
  stepIndex: number;
  shortLabel: string;
  badgeText: string;
  title: string;
  description: string;
  imageSrc: string;
  imageAlt: string;
}

export interface ProductQuickFaqItem {
  q: string;
  a: string;
}

/**
 * Fuente única de verdad para las reseñas reales verificadas en Google
 * (compartida entre la Home `GoogleReviewsSection` y páginas de producto).
 */
export const HOME_GOOGLE_REVIEWS: HomeGoogleReviewItem[] = [
  {
    id: "yoced",
    author: "Yoced Cespedes Cebrian",
    initials: "YC",
    avatarBg: "bg-primary text-white",
    rating: 5,
    text: "Nos encantó, buenos acabados y excelente material, súper recomendado para nuestros engreídos de la casa.",
    photoUrl: "/images/reviews/google-review-yoced.webp",
    photoAlt: "Gatito negro sentado frente a su cuadro Inca Apolena",
  },
  {
    id: "noel",
    author: "Noel Moriano Quispe",
    initials: "NM",
    avatarBg: "bg-[#B87D14] text-white",
    rating: 5,
    text: "Excelente producto, me encantó la calidad de impresión.",
    photoUrl: "/images/reviews/google-review-noel.webp",
    photoAlt: "Cuadro canvas de gatito naranja en traje elegante Apolena",
  },
  {
    id: "ruth",
    author: "Ruth Ortiz Guillén",
    initials: "RO",
    avatarBg: "bg-primary text-white",
    rating: 5,
    text: "¡Me encantó mi cuadro! Recibí mi retrato personalizado de mi gatito y quedé muy contenta con el resultado. La calidad es muy buena, tanto en la impresión como en la tela canvas.",
  },
  {
    id: "alberto",
    author: "Alberto Ticlla",
    initials: "AT",
    avatarBg: "bg-[#1E4D5C] text-white",
    rating: 5,
    text: "Excelente trabajo, me encanta porque es muy original... seguro y recomendado, gracias al equipo de Apolena.",
  },
  {
    id: "denisse",
    author: "Denisse Ticlla",
    initials: "DT",
    avatarBg: "bg-[#2C5E4F] text-white",
    rating: 5,
    text: "Productos de excelente calidad.",
  },
];

/**
 * Fuente única de verdad para los 3 pasos de la Home (`StepsSection`)
 * reutilizada en páginas de producto (`/producto/[slug]` y `/productos/fotolienzo`).
 */
export const HOME_HOW_IT_WORKS_STEPS: HomeStepItem[] = [
  {
    number: "01",
    stepIndex: 1,
    shortLabel: "1. Foto",
    badgeText: "Paso 1",
    title: "Elige un estilo y sube su foto",
    description: "Solo necesitas una foto clara desde tu celular.",
    imageSrc: "/images/steps/img1.jpg",
    imageAlt: "Elegir estilo y subir foto de tu mascota desde el celular",
  },
  {
    number: "02",
    stepIndex: 2,
    shortLabel: "2. Gratis",
    badgeText: "Paso 2 · Gratis",
    title: "Mira tu vista previa al instante",
    description: "La apruebas gratis en ~15 seg antes de pagar o imprimir.",
    imageSrc: "/images/steps/img2.jpg",
    imageAlt: "Visualizar y aprobar el retrato personalizado de tu mascota",
  },
  {
    number: "03",
    stepIndex: 3,
    shortLabel: "3. Envío",
    badgeText: "Paso 3 · Delivery",
    title: "Recíbelo listo para colgar",
    description: "Cuadro en lienzo canvas directo hasta tu puerta.",
    imageSrc: "/images/steps/img3.jpg",
    imageAlt: "Cuadro terminado en lienzo canvas listo para colgar",
  },
];

export const FOTOLIENZO_HOW_IT_WORKS_STEPS: HomeStepItem[] = [
  {
    number: "01",
    stepIndex: 1,
    shortLabel: "1. Foto",
    badgeText: "Paso 1",
    title: "Sube tu fotografía favorita",
    description:
      "Solo necesitas tu foto original en alta calidad desde tu celular o cámara.",
    imageSrc: "/images/steps/img1.jpg",
    imageAlt: "Subir fotografía original en alta calidad desde el celular",
  },
  {
    number: "02",
    stepIndex: 2,
    shortLabel: "2. Personaliza",
    badgeText: "Paso 2",
    title: "Personaliza tu cuadro en vivo",
    description:
      "Ajusta el encuadre, elige tamaño, bastidor 3D o marco y revisa la Vista en Sala.",
    imageSrc: "/images/steps/img2.jpg",
    imageAlt: "Personalizar el encuadre, medida y marco del Fotolienzo",
  },
  {
    number: "03",
    stepIndex: 3,
    shortLabel: "3. Envío",
    badgeText: "Paso 3 · Delivery",
    title: "Recíbelo listo para colgar",
    description: "Cuadro en lienzo canvas directo hasta tu puerta.",
    imageSrc: "/images/steps/img3.jpg",
    imageAlt: "Cuadro terminado en lienzo canvas listo para colgar",
  },
];

/**
 * Preguntas rápidas alineadas con `FaqSection` de la Home Page.
 */
export const PORTRAIT_QUICK_FAQS: ProductQuickFaqItem[] = [
  {
    q: "¿Puedo ver cómo queda antes de pagar?",
    a: "Sí. Al subir tu foto revelas tu vista previa gratis en ~15 segundos —puedes reintentar o pedir ajustes antes de comprar o imprimir— y solo ordenas si te encanta.",
  },
  {
    q: "¿Qué tipo de foto necesito subir?",
    a: "Una foto nítida, con buena luz y donde se vea claramente la carita de tu mascota (o de las personas y mascotas juntas). Puedes subir de 1 hasta 4 fotos y trabajamos con perros, gatos, conejos, aves y todo tipo de mascotas.",
  },
  {
    q: "¿El precio incluye delivery y cuánto tarda en llegar?",
    a: "Sí, el delivery está incluido en Lima Metropolitana (3 a 5 días hábiles). Para provincias del Perú enviamos en 5 a 7 días hábiles vía Olva Courier o Shalom con seguimiento en vivo por Tracking ID.",
  },
  {
    q: "¿Qué métodos de pago aceptan y qué pasa si llega dañado?",
    a: "Aceptamos tarjetas Visa, Mastercard, Amex y Diners (incluso en cuotas) y Yape online vía Culqi, además de Plin o transferencia bancaria por WhatsApp. Si tu cuadro sufriera algún daño durante el transporte, lo reponemos sin costo.",
  },
];

export const FOTOLIENZO_QUICK_FAQS: ProductQuickFaqItem[] = [
  {
    q: "¿Qué resolución necesita mi fotografía?",
    a: "Recomendamos subir la foto original directamente desde tu celular o cámara (JPG, PNG o WEBP hasta 50 MB, mínimo 600 × 800 px). Al subirla validamos automáticamente su nitidez para que luzca impecable a 300 DPI.",
  },
  {
    q: "¿Puedo imprimir fotos horizontales, verticales o con personas?",
    a: "Sí. El Fotolienzo detecta automáticamente si tu foto es vertical, horizontal o cuadrada y adapta las medidas reales del lienzo. Puedes imprimir fotos de tu mascota sola, contigo, en familia, pareja o paisajes.",
  },
  {
    q: "¿El precio incluye delivery y cuánto tarda en llegar?",
    a: "Sí, el delivery está incluido en Lima Metropolitana (3 a 5 días hábiles). Para provincias del Perú enviamos en 5 a 7 días hábiles vía Olva Courier o Shalom con seguimiento en vivo por Tracking ID.",
  },
  {
    q: "¿Qué métodos de pago aceptan y qué pasa si llega dañado?",
    a: "Aceptamos tarjetas Visa, Mastercard, Amex y Diners (incluso en cuotas) y Yape online vía Culqi, además de Plin o transferencia bancaria por WhatsApp. Si tu cuadro sufriera algún daño durante el transporte, lo reponemos sin costo.",
  },
];
