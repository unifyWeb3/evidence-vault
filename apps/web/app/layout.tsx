import type { Metadata } from "next";
import localFont from "next/font/local";
import "../styles/globals.css";
import { Masthead } from "@/components/Masthead";

const sans = localFont({
  src: [
    { path: "../fonts/IBMPlexSans.woff2", weight: "400 600", style: "normal" },
  ],
  variable: "--font-sans-loaded",
  display: "swap",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

const mono = localFont({
  src: [
    { path: "../fonts/IBMPlexMono-Regular.woff2", weight: "400", style: "normal" },
    { path: "../fonts/IBMPlexMono-Medium.woff2", weight: "500 600", style: "normal" },
  ],
  variable: "--font-mono-loaded",
  display: "swap",
  fallback: ["ui-monospace", "SFMono-Regular", "monospace"],
});

export const metadata: Metadata = {
  title: "Evidence Vault",
  description:
    "Pre-commitment research and market-call evidence with public preimages, Walrus storage, and on-chain commitments on Arc.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <div className="shell">
          <Masthead />
          <main className="main">{children}</main>
          <footer className="footer">
            <div className="footer-inner">
              <span className="micro">Evidence Vault · Arc Testnet 5042002 · Walrus testnet</span>
              <span className="micro">Preimages are public. Truth is not proven. Testnet storage is temporary.</span>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
