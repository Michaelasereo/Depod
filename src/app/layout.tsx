import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { themeScript } from "@/lib/theme";
import { OfflineNotice } from "@/components/app/OfflineNotice";
import { Analytics } from "@/components/app/Analytics";
import { ConfirmProvider } from "@/components/security/ConfirmProvider";

export const metadata: Metadata = {
  title: "Depod",
  description: "A canvas to collect references, build bentos, and choose a direction with your team.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // Theme comes from Preferences (light, dark, system); Light is the default.
  return (
    <html lang="en" data-theme="light" className="h-full" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full">
        <ConfirmProvider>{children}</ConfirmProvider>
        <OfflineNotice />
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
      </body>
    </html>
  );
}
