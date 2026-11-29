import { MobileShell } from "@/components/shell/MobileShell";

/** The app (guest experience and admin cockpit): phone-only, framed on laptops. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <MobileShell>{children}</MobileShell>;
}
