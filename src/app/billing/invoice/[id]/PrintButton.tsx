"use client";

import { Button } from "@/components/ui/Button";

export function PrintButton() {
  return (
    <span className="print:hidden">
      <Button variant="secondary" size="small" leadingIcon="download" onClick={() => window.print()}>
        Download PDF
      </Button>
    </span>
  );
}
