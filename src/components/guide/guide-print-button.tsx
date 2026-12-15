"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Takes its label as a prop: the guide may be shown in a language other than the app's (`?lang=`). */
export function GuidePrintButton({ label }: { label: string }) {
  return (
    <Button type="button" variant="outline" size="sm" className="h-11" onClick={() => window.print()}>
      <Printer className="h-4 w-4" aria-hidden />
      {label}
    </Button>
  );
}
