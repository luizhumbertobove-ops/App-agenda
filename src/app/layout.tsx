import type { Metadata, Viewport } from "next";
import { DM_Sans, Montserrat } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" });
const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  display: "swap",
  variable: "--font-montserrat",
  // Sem preload: os 3 pesos (nenhum itálico) não devem disputar banda com a foto do topo. Ver PERF.md.
  preload: false,
});

export const metadata: Metadata = {
  title: "App Beto — Humberto Bove Massoterapeuta",
  description: "Agenda, clientes e pagamentos do consultório",
  manifest: "/manifest.json",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "App Beto" },
};

export const viewport: Viewport = {
  themeColor: "#855e3e",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${dmSans.variable} ${montserrat.variable}`}>
      <body className="font-sans bg-gray-50 text-gray-800 antialiased">
        {/* A página rola na janela (não numa caixa): no celular a barra de endereço recolhe,
            o toque no topo sobe a tela e a posição volta certa ao retornar. */}
        <div className="flex min-h-dvh">
          <Sidebar />
          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </body>
    </html>
  );
}
