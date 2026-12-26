import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/figtree";
import "lenis/dist/lenis.css";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { SmoothScrollProvider } from "@/components/SmoothScrollProvider";

export const metadata: Metadata = {
  title: "Meja Ukur — Simulasi Filtering Suhu Intel Lab",
  description: "Pelajari preprocessing, noise Gaussian, Moving Average, Butterworth, dan evaluasi sinyal suhu Intel Lab secara interaktif.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="id"><body><SmoothScrollProvider><AuthProvider>{children}</AuthProvider></SmoothScrollProvider></body></html>;
}
