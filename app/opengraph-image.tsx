import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "The four Kaify Ai coaches: Alex, Maya, Leo and Kai";
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";
export const dynamic = "force-static";

/**
 * The picture people see when somebody shares a link to the site. It is a
 * finished picture and not drawn here, because the drawing library cannot
 * load the site's own typeface.
 */
export default async function OpenGraphImage() {
  const picture = await readFile(join(process.cwd(), "public/site/share.jpg"));
  return new Response(new Uint8Array(picture), { headers: { "Content-Type": contentType } });
}
