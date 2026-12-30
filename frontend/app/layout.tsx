import "./globals.css";
export const metadata = { title: "Ledger", appleWebApp: { capable: true, title: "Ledger", statusBarStyle: "black-translucent" }, icons: { apple: "/icon-192.png" } };
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0b0d17" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
