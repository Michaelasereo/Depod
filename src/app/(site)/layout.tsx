import { SiteFooter, SiteNav } from "@/components/site/site";

/* Marketing site (M1–M5): always light, whatever the person picked in Preferences. */
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <div data-theme="light" className="flex min-h-screen flex-col bg-bg-canvas text-text-primary">
      <SiteNav />
      <div className="flex-1">{children}</div>
      <SiteFooter />
    </div>
  );
}
