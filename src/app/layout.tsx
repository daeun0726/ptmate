import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import Providers from "@/components/Providers";

export const metadata: Metadata = {
  title: "PT메이트",
  description: "트레이너와 회원이 함께 쓰는 PT 일정·대화·식단 앱",
  appleWebApp: { capable: true, title: "PT메이트", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full">
        <Providers>
          <main className="mx-auto min-h-dvh max-w-md px-5 pt-[max(env(safe-area-inset-top),1.25rem)] pb-10">
            {children}
          </main>
        </Providers>
      </body>
    </html>
  );
}
