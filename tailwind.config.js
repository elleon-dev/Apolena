/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-jakarta)", '"Plus Jakarta Sans"', "sans-serif"],
        serif: ["var(--font-playfair)", '"Playfair Display"', "Georgia", "serif"],
        brush: ["var(--font-kaushan)", '"Kaushan Script"', "cursive"],
      },
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        // PRIMARY: #174634 (Verde Oficial del Logotipo Apolena)
        primary: {
          DEFAULT: "#174634",
          50: "#EEF5F2",
          100: "#D5E6DF",
          200: "#A5C9BA",
          300: "#6BA38D",
          400: "#24634B",
          500: "#174634",
          600: "#123829",
          700: "#0D2B20",
          800: "#091E16",
          900: "#05110D",
        },
        // SECONDARY: #D99B26 (Dorado Ámbar Luminoso Apolena)
        secondary: {
          DEFAULT: "#D99B26",
          50: "#FFFBEB",
          100: "#FEF3C7",
          200: "#FDE68A",
          300: "#FCD34D",
          400: "#F5B841",
          500: "#D99B26",
          600: "#B87D14",
          700: "#925E0E",
          800: "#71460B",
          900: "#543308",
        },
        // TERTIARY: #FFFFFF / #F6F8F7 (Fondos Claros Modernos de Galería)
        tertiary: {
          DEFAULT: "#FFFFFF",
          50: "#FFFFFF",
          100: "#F6F8F7",
          200: "#EDF2F0",
          300: "#E2EAE6",
        },
        // Superficies claras modernas (reemplaza el crema amarillento por blanco/alabastro limpio)
        cream: {
          DEFAULT: "#FFFFFF",
          50: "#FFFFFF",
          100: "#F6F8F7",
          200: "#E6ECE9",
          300: "#D1DBD6",
        },
        // Alias semánticos mapeados al Dorado Ámbar vivo
        terracotta: {
          DEFAULT: "#D99B26",
          50: "#FFFBEB",
          100: "#FEF3C7",
          200: "#FDE68A",
          500: "#D99B26",
          600: "#B87D14",
          700: "#925E0E",
          800: "#71460B",
        },
        // Neutros nítidos de galería moderna (inspirados en la claridad de Frame & Tail)
        stone: {
          50: "#FFFFFF",
          100: "#F6F8F7",
          200: "#E6ECE9",
          300: "#CFD8D4",
          400: "#7E8B86",
          500: "#52605B",
          600: "#36423E",
          700: "#2B3330",
          800: "#18211E",
          900: "#111816",
        },
        sage: {
          50: "#EEF5F2",
          100: "#D5E6DF",
          600: "#174634",
          700: "#123829",
        },
      },
      boxShadow: {
        soft: "0 2px 16px -2px rgba(23, 70, 52, 0.06), 0 1px 4px -1px rgba(17, 24, 22, 0.04)",
        card: "0 10px 30px -6px rgba(23, 70, 52, 0.12)",
      },
    },
  },
  plugins: [],
};
