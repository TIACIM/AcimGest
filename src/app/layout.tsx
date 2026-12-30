import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ACIM · 4 Pilares da Execução", template: "%s · ACIM" },
  description: "Sistema de objetivos, planejamento, rotina e acompanhamento dos quatro pilares da execução.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
