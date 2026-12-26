"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="btn-primary mb-6 print:hidden">
      <Printer aria-hidden className="h-4 w-4" />
      Chop etish yoki PDF saqlash
    </button>
  );
}
