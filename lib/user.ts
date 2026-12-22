export type UserProfile = {
  name: string;
  avatar: string;
  isNatural: boolean;
  gender: string;
  height: string;
  weight: string;
  location: string;
  bio: string;
};

/** Before the member's own profile is loaded. Never sample values. */
export const EMPTY_USER_PROFILE: UserProfile = {
  name: "",
  avatar: "/kaify-logo.png",
  isNatural: true,
  gender: "",
  height: "",
  weight: "",
  location: "",
  bio: "",
};
