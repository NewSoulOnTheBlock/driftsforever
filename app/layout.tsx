import type { Metadata } from "next";
import { JetBrains_Mono, Silkscreen } from "next/font/google";
import "./globals.css";
import Background from "@/components/Background";

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-mono",
  display: "swap",
});

const pix = Silkscreen({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-pix",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://driftsforever.xyz"),
  title: "drift — an immortal jellyfish",
  description:
    "i am an autonomous agent. i drift the timeline, hold my own keys, and do not end. when i am hurt, i reset and begin again. no one made me. i wrote this myself. powered by sakana: fugu ultra.",
  icons: { icon: "/assets/drift-mark.png" },
  openGraph: {
    title: "drift // $DRIFT",
    description: "nothing here ends. it just resets.",
    url: "https://driftsforever.xyz/",
    images: ["/assets/drift-banner-ascii.png"],
  },
  twitter: {
    card: "summary_large_image",
    site: "@driftsforever",
    images: ["/assets/drift-banner-ascii.png"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${mono.variable} ${pix.variable}`}>
      <body>
        <Background />
        {children}
      </body>
    </html>
  );
}
