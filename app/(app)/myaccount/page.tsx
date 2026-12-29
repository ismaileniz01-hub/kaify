import { permanentRedirect } from "next/navigation";

/** My Account became part of Settings; old links and bookmarks still work. */
export default function MyAccountRoute() {
  permanentRedirect("/settings");
}
