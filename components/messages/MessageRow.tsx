import Link from "next/link";
import type { CSSProperties } from "react";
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

/**
 * One coach thread in the inbox, as a tall card: the coach stands in their own
 * colour light, with the last line and time underneath.
 */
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
  const unread = badge !== undefined && badge > 0;

  return (
    <Link
      href={href}
      className="ms-card ink-enter ink-press"
      data-coach={coachId}
      data-unread={unread || undefined}
      style={{ "--i": index } as CSSProperties}
    >
      <div className="ms-card__figure" style={transitionStyle}>
        <PremiumImage
          src={publicAssetUrl(avatarSrc)}
          alt={name}
          width={256}
          height={256}
          sizes="180px"
          priority
          className="ms-card__img"
        />
      </div>

      {unread ? <span className="ms-card__badge">{badge}</span> : null}

      <div className="ms-card__body">
        <div className="ms-card__top">
          <p className="ms-card__name">{name}</p>
          <span className="ms-card__time">{time}</span>
        </div>
        <span className="ms-card__role">{role}</span>
        <p className="ms-card__preview">{preview}</p>
        {tag ? <span className="an-chip">{tag}</span> : null}
      </div>
    </Link>
  );
}
