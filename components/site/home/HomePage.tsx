import { ProductEventBeacon } from "@/components/analytics/ProductEventBeacon";
import { SiteFooter } from "../SiteFooter";
import { SiteNav } from "../SiteNav";
import { Coaches } from "./Coaches";
import { Compare, Safety } from "./Compare";
import { Facts, Hero } from "./Hero";
import { Moves } from "./Moves";
import { Plans } from "./Plans";
import { Progress } from "./Progress";
import { FinalCall, Questions } from "./Questions";
import { Team } from "./Team";
import { Weeks } from "./Weeks";

export function HomePage() {
  return (
    <div className="site">
      <ProductEventBeacon name="acquisition.landing_viewed" page="landing" />
      <SiteNav page="home" />
      <main id="main-content" tabIndex={-1}>
        <Hero />
        <Facts />
        <Coaches />
        <Team />
        <Moves />
        <Weeks />
        <Progress />
        <Compare />
        <Safety />
        <Plans />
        <Questions />
        <FinalCall />
      </main>
      <SiteFooter />
    </div>
  );
}
