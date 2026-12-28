/** Line icons of the Kai stage card, shared by sign-in and sign-up. */
const line = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export const ArrowIcon = () => (
  <svg className="arrow" width="17" height="17" {...line}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export const OutIcon = () => (
  <svg width="14" height="14" {...line}>
    <path d="M7 17 17 7M8 7h9v9" />
  </svg>
);

export const BackIcon = () => (
  <svg width="15" height="15" className="rtl:rotate-180" {...line}>
    <path d="M15 6l-6 6 6 6" />
  </svg>
);

export const ValidIcon = () => (
  <svg className="ok" {...line} strokeWidth={2.4}>
    <circle cx="12" cy="12" r="10" strokeWidth="1.6" opacity=".35" />
    <path d="m7.5 12.5 3 3 6-7" />
  </svg>
);
