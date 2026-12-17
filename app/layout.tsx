import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { BackgroundGlow } from "@/components/background-glow";
import { Navbar } from "@/components/navbar";
import { BannerRotativo } from "@/components/banner-rotativo";
import { Footer } from "@/components/footer";
import { FloatingSocials } from "@/components/floating-socials";
import { Intro } from "@/components/intro";
import { NavidadCountdownBanner } from "@/components/navidad/countdown-banner";
import { Nieve } from "@/components/navidad/nieve";
import { NEGOCIO, SITE_URL } from "@/lib/site";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "900"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-heading",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const DESCRIPCION =
  "Tesla Computación: service técnico y armado de PCs gamer en Barrio Constituyentes, Santa Fe Capital. Armado a medida, upgrades, service de GPU y PlayStation 5, notebooks gaming y componentes.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Tesla Computación | Service y armado de PC en Santa Fe",
    template: "%s | Tesla Computación",
  },
  description: DESCRIPCION,
  applicationName: "Tesla Computación",
  keywords: [
    "Tesla Computación",
    "Tesla Computacion Santa Fe",
    "service de PC Santa Fe",
    "armado de PC gamer Santa Fe",
    "reparación de computadoras Santa Fe",
    "upgrade de PC",
    "service PlayStation 5",
  ],
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  verification: process.env.GOOGLE_SITE_VERIFICATION
    ? { google: process.env.GOOGLE_SITE_VERIFICATION }
    : undefined,
  openGraph: {
    title: "Tesla Computación | Service y armado de PC en Santa Fe",
    description:
      "Service técnico y armador de PCs gamer en Barrio Constituyentes, Santa Fe Capital.",
    url: SITE_URL,
    siteName: "Tesla Computación",
    images: [{ url: "/og-image.png", width: 600, height: 600, alt: "Tesla Computación" }],
    locale: "es_AR",
    type: "website",
  },
};

// Datos estructurados para que Google asocie la web con el negocio (y su ficha de Maps).
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": ["ComputerStore", "LocalBusiness"],
      "@id": `${SITE_URL}/#negocio`,
      name: NEGOCIO.nombre,
      alternateName: ["Tesla Computacion", "Tesla Service Upgrade Armado"],
      description: DESCRIPCION,
      url: SITE_URL,
      logo: `${SITE_URL}/logo-tesla.png`,
      image: `${SITE_URL}/og-image.png`,
      telephone: NEGOCIO.telefono,
      address: {
        "@type": "PostalAddress",
        streetAddress: NEGOCIO.direccion,
        addressLocality: NEGOCIO.ciudad,
        addressRegion: NEGOCIO.provincia,
        postalCode: NEGOCIO.codigoPostal,
        addressCountry: "AR",
      },
      areaServed: { "@type": "City", name: "Santa Fe" },
      hasMap: NEGOCIO.maps,
      sameAs: [NEGOCIO.instagram, NEGOCIO.maps],
      priceRange: "$$",
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#web`,
      url: SITE_URL,
      name: NEGOCIO.nombre,
      alternateName: "Tesla Computacion",
      inLanguage: "es-AR",
      publisher: { "@id": `${SITE_URL}/#negocio` },
    },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`dark ${inter.variable} ${spaceGrotesk.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        <Intro />
        <TooltipProvider>
          <BackgroundGlow />
          {/* Skin navideña: se apaga en lib/navidad.ts */}
          <NavidadCountdownBanner />
          <Nieve />
          <BannerRotativo />
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
          <FloatingSocials />
          <Toaster theme="dark" position="top-right" />
        </TooltipProvider>
      </body>
    </html>
  );
}
