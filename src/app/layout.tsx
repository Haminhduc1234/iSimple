import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "@flaticon/flaticon-uicons/css/regular/rounded.css";
import "@flaticon/flaticon-uicons/css/solid/rounded.css";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import ThemeDecoration from "@/components/ThemeDecoration";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "iSimple — Lịch Âm Dương, Thu Chi & Thông Báo",
  description:
    "Ứng dụng web PWA đa nền tảng (Desktop & Mobile) xem Lịch Âm Dương Việt Nam, Quản lý Thu Chi hàng ngày và Bắn thông báo.",
  manifest: "/api/manifest",
  icons: {
    icon: [
      { url: "/icons/default-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/default-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/default-180.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "iSimple",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#2563eb",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('isimple_app_theme');if(t!=='christmas'&&t!=='tet')t='default';document.documentElement.setAttribute('data-theme',t);var c=t==='christmas'?'#15803d':t==='tet'?'#d22630':'#2563eb';var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',c);var h=document.head;var setL=function(r,u,s){var l=h.querySelector('link[rel="'+r+'"]');if(!l){l=document.createElement('link');l.rel=r;if(s)l.sizes=s;h.appendChild(l);}l.href=u;};setL('icon','/icons/'+t+'-192.png','192x192');setL('shortcut icon','/icons/'+t+'-192.png');setL('apple-touch-icon','/icons/'+t+'-180.png','180x180');}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans min-h-screen text-slate-900">
        <AuthProvider>
          <ThemeProvider>
            <ThemeDecoration />
            {children}
          </ThemeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
