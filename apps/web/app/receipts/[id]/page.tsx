import Link from "next/link";
import { notFound } from "next/navigation";
import { getItem } from "@/lib/arc";
import { ReceiptPageClient } from "@/components/ledger/ReceiptPageClient";

export const dynamic = "force-dynamic";

function formatUsdc(price6: string): string {
  if (!/^[0-9]+$/.test(price6)) return price6;
  const value = BigInt(price6);
  const whole = value / 1_000_000n;
  const frac = (value % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac.length > 0 ? `${whole}.${frac}` : `${whole}`;
}

function shortAddress(value: string): string {
  if (value.length <= 14) return value;
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || itemId < 1) notFound();

  const item = await getItem(itemId).catch(() => null);
  if (!item) notFound();

  const price6 = item.unlockPrice6.toString();

  return (
    <>
      <div className="receipt-head">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Vault</Link>
          <span aria-hidden="true">/</span>
          <span>Receipt #{itemId}</span>
        </nav>

        <div className="receipt-header">
          <div>
            <span className="item-id">Evidence receipt · Item #{itemId}</span>
            <h1 className="receipt-title">{item.title}</h1>
            <div className="receipt-meta">
              <span>creator {shortAddress(item.creator)}</span>
              <span>published {new Date(item.publishedAt * 1000).toISOString().replace(".000Z", "Z")}</span>
              <span>unlock {formatUsdc(price6)} USDC</span>
              <span>{item.active ? "active" : "paused"}</span>
            </div>
          </div>
          <div className="receipt-head-meta">
            <span className="micro">Arc Testnet</span>
            <span className="receipt-chain">5042002</span>
            <Link className="text-link" href={`/verify/${itemId}`}>
              Open proof sheet
            </Link>
            <a
              className="text-link"
              href={`https://explorer.testnet.arc.io/address/${item.creator}`}
              target="_blank"
              rel="noreferrer noopener"
            >
              View creator on Arc
            </a>
          </div>
        </div>
      </div>

      <ReceiptPageClient itemId={String(itemId)} price6={price6} />
    </>
  );
}
