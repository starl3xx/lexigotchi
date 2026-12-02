import type { Metadata } from "next";
import { Providers } from "@/components/game/Providers";
import { AdminGate } from "@/components/admin/AdminGate";

export const metadata: Metadata = {
  title: "Lexigotchi · Operator",
  description: "Owner / operator console for Lexigotchi — metrics, economy, contract launch, and reward-pool funding.",
  robots: { index: false, follow: false },
  // No link preview (the share picture audit, 2A): a link to the console drew the game's picture
  // under the landing page's title. `null` drops what the root layout would hand down.
  openGraph: null,
  twitter: null,
};

/**
 * Admin area. Wraps the operator console in the shared providers — Farcaster (viewer identity) AND
 * wagmi (the connected wallet the gate now allowlists on). Scoped to this route, not loaded
 * app-wide. Auth is enforced client-side by <AdminGate>.
 *
 * The console lives HERE, not in the page: `/admin/<tab>` (`[[...tab]]/page.tsx`) changes only the
 * page below it, so switching tabs never remounts the gate, the console, or a half-filled form.
 * The page renders nothing; an unknown tab answers 404 before this layout draws.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  // "operator": the console is not the game's interface, and the game's type rules name it to leave
  // it alone (globals.css). "contents", so the wrapper is no box of its own.
  return (
    <Providers>
      <div className="operator contents">
        <AdminGate />
        {children}
      </div>
    </Providers>
  );
}
