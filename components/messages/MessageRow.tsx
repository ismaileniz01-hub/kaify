import Link from "next/link";
import type { CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import { publicAssetUrl } from "@/lib/public-asset-url";
import { PremiumImage } from "@/components/ui/PremiumImage";
import { coachAvatarTransitionName } from "@/lib/motion/shared-element";

type MessageRowProps = {
  name: string;
  role: string;
  preview: string;
  time: string;
  avatarSrc: string;
  badge?: number;
  tag?: string;
  href: string;
  index?: number;
  /** Hex renk kodu (örn: #ef4444) */
  color?: string;
  /** Coach id for shared-element avatar View Transition */
  coachId?: string;
};

/** One coach thread in the inbox: portrait, name, last line, time. */
export function MessageRow({
  name,
  role,
  preview,
  time,
  avatarSrc,
  badge,
  tag,
  href,
  index = 0,
  coachId,
}: MessageRowProps) {
  const transitionStyle = coachId
    ? ({ viewTransitionName: coachAvatarTransitionName(coachId) } as CSSProperties)
    : undefined;

  return (
    <Link
      href={href}
      className="ms-row ink-enter group"
      data-coach={coachId}
      style={{ "--i": index } as CSSProperties}
    >
      <div className="contact-avatar ms-row__portrait" style={transitionStyle}>
        <PremiumImage
          src={publicAssetUrl(avatarSrc)}
          alt={name}
          width={48}
          height={48}
          priority
          className="ms-row__img"
        />
      </div>

      <div className="ms-row__text">
        <div className="ms-row__top">
          <p className="ms-row__name">{name}</p>
          <span className="ms-row__role">{role}</span>
          <span className="ms-row__time">{time}</span>
        </div>
        <div className="ms-row__bottom">
          <p className="ms-row__preview" data-unread={badge !== undefined && badge > 0 ? true : undefined}>
            {preview}
          </p>
          {tag ? <span className="an-chip">{tag}</span> : null}
          {badge !== undefined && badge > 0 ? <span className="ms-row__badge">{badge}</span> : null}
        </div>
      </div>
      <ChevronRight className="ms-row__chevron h-4 w-4 rtl:rotate-180" aria-hidden />
    </Link>
  );
}
