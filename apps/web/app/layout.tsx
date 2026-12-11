import type { Metadata } from "next";
import Link from "next/link";
import localFont from "next/font/local";
import "../styles/globals.css";
import { Masthead } from "@/components/Masthead";
import { BrandMark } from "@/components/ui/BrandMark";

const sans = localFont({
  src: [{ path: "../fonts/InterVariable.woff2", weight: "400 700", style: "normal" }],
  variable: "--font-sans-loaded",
  display: "swap",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

const display = localFont({
  src: [{ path: "../fonts/SpaceGroteskVariable.woff2", weight: "300 700", style: "normal" }],
  variable: "--font-display-loaded",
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
  title: "Evidence Vault: research with a receipt",
  description:
    "Pre-commitment research and market-call evidence with public preimages, Walrus storage, and on-chain commitments on Arc.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${mono.variable}`}>
      <body>
        <div className="shell">
          <Masthead />
          <main className="main">{children}</main>
          <footer className="footer">
            <div className="footer-inner">
              <div className="footer-brand">
                <Link className="footer-wordmark" href="/">
                  <BrandMark />
                  <span>Evidence Vault</span>
                </Link>
                <p>
                  Research whose evidence can be checked by anyone: public preimages on Walrus,
                  keccak256 commitments on Arc, verification in the browser.
                </p>
                <span className="micro">Arc Testnet 5042002 · Walrus testnet</span>
              </div>
              <div className="footer-col">
                <span className="micro">Product</span>
                <Link href="/">The vault</Link>
                <Link href="/#how-it-works">How it works</Link>
                <Link href="/publish">Publish</Link>
                <Link href="/docs">Architecture</Link>
              </div>
              <div className="footer-col">
                <span className="micro">Verify</span>
                <Link href="/verify/10">Proof sheet</Link>
                <Link href="/receipts/10">Latest receipt</Link>
                <Link href="/receipts/10#tamper">Tamper lab</Link>
                <a
                  href="https://explorer.testnet.arc.io/address/0xb3C39e0507c1F73dFC96fc3711724a246d82403B"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Vault contract
                </a>
                <a
                  href="https://aggregator.walrus-testnet.walrus.space"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Walrus aggregator
                </a>
              </div>
              <div className="footer-col">
                <span className="micro">Network</span>
                <span>Arc Testnet</span>
                <span className="mono">chain 5042002</span>
                <span>USDC · 6 decimals</span>
                <span className="mono">0xb3C3…403B</span>
              </div>
            </div>
            <div className="footer-base">
              <span className="micro">Preimages are public. Truth is not proven. Testnet storage is temporary.</span>
              <span className="micro">© 2026 Evidence Vault</span>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
