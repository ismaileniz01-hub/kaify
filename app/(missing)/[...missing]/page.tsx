import { notFound } from "next/navigation";

/**
 * Every address no other route answers ends here, and gets a real 404 inside
 * the site. Without it Next serves the prerendered app/not-found, whose scripts
 * the per-request nonce policy blocks: no language, no menu.
 */
export const dynamic = "force-dynamic";

export default function MissingRoute(): never {
  notFound();
}
