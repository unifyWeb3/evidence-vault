import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <div className="page-head">
        <h1>Receipt not found</h1>
        <p>No item with that ID exists on Arc Testnet.</p>
      </div>
      <div className="empty-state">
        <h2>Nothing committed here</h2>
        <p>
          A receipt exists only after an item is stored on Walrus and committed on Arc. This ID does not
          resolve to either.
        </p>
        <Link className="btn btn-primary" href="/">
          Back to the vault
        </Link>
      </div>
    </>
  );
}
