import Image from "next/image";

interface LogoProps {
  variant?: "full" | "icon";
  tone?: "normal" | "gold" | "light" | "black";
  layout?: "horizontal" | "stacked" | "square";
  className?: string;
}

export default function Logo({
  variant = "full",
  tone = "normal",
  layout,
  className = "",
}: LogoProps) {
  const resolvedLayout =
    layout || (variant === "icon" ? "square" : "stacked");

  const colorKey =
    tone === "gold"
      ? "gold"
      : tone === "light"
        ? "white"
        : tone === "black"
          ? "black"
          : "primary";

  const src = `/logos/${resolvedLayout}-${colorKey}.png`;

  const dimensions =
    resolvedLayout === "horizontal"
      ? { width: 180, height: 46 }
      : resolvedLayout === "square"
        ? { width: 56, height: 56 }
        : { width: 110, height: 85 };

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <Image
        src={src}
        alt="Apolena Logo"
        width={dimensions.width}
        height={dimensions.height}
        className="object-contain animate-fade-in"
        priority
      />
    </div>
  );
}
