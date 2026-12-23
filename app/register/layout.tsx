import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { isPasswordLoginEnabled } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default function PasswordOnlyLayout({ children }: { children: ReactNode }) {
  if (!isPasswordLoginEnabled()) redirect("/login");
  return children;
}
