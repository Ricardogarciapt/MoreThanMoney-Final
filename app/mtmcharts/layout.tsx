import type { Metadata, Viewport } from "next"

/** MTM CHARTS COMO APP PRÓPRIA — manifesto só desta rota (como o /webtrader). */
export const metadata: Metadata = {
  title: "MTM Charts",
  description: "Gráficos, estratégias MTM e alertas com webhook — a plataforma de gráficos da MoreThanMoney.",
  manifest: "/mtmcharts.webmanifest",
  appleWebApp: { capable: true, title: "MTM Charts", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/mtmcharts/icon.svg", type: "image/svg+xml" }, { url: "/mtmcharts/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/mtmcharts/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0b0b0b",
}

export default function MtmChartsLayout({ children }: { children: React.ReactNode }) {
  return children
}
