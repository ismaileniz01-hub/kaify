export type ContactId = "alex" | "maya" | "leo" | "kai";

export type CoachColor = {
  primary: string;
  primaryLight: string;
  secondary: string;
  text: string;
  ring: string;
  shadow: string;
};

export type Contact = {
  id: ContactId;
  name: string;
  /** English role for AI prompts / internal use */
  role: string;
  /** i18n key for UI */
  roleKey: string;
  avatar: string;
  color: CoachColor;
};

export const CONTACTS: Record<ContactId, Contact> = {
  alex: {
    id: "alex",
    name: "Alex",
    role: "Fitness Coach",
    roleKey: "contact.alex.role",
    avatar: "/avatars/alex.webp",
    color: {
      primary: "#ef4444",
      primaryLight: "#fca5a5",
      secondary: "#dc2626",
      text: "#fef2f2",
      ring: "rgba(239,68,68,0.3)",
      shadow: "rgba(239,68,68,0.4)",
    },
  },
  maya: {
    id: "maya",
    name: "Maya",
    role: "Nutritionist",
    roleKey: "contact.maya.role",
    avatar: "/avatars/maya.webp",
    color: {
      primary: "#22c55e",
      primaryLight: "#86efac",
      secondary: "#16a34a",
      text: "#f0fdf4",
      ring: "rgba(34,197,94,0.3)",
      shadow: "rgba(34,197,94,0.4)",
    },
  },
  leo: {
    id: "leo",
    name: "Leo",
    role: "Body rater",
    roleKey: "contact.leo.role",
    avatar: "/avatars/leo.webp",
    color: {
      primary: "#3b82f6",
      primaryLight: "#93c5fd",
      secondary: "#2563eb",
      text: "#eff6ff",
      ring: "rgba(59,130,246,0.3)",
      shadow: "rgba(59,130,246,0.4)",
    },
  },
  kai: {
    id: "kai",
    name: "Kai",
    role: "Teammate",
    roleKey: "contact.kai.role",
    avatar: "/kai-mascot-v2.png",
    color: {
      primary: "#a855f7",
      primaryLight: "#d8b4fe",
      secondary: "#7c3aed",
      text: "#faf5ff",
      ring: "rgba(168,85,247,0.3)",
      shadow: "rgba(168,85,247,0.4)",
    },
  },
};

export const CONTACT_LIST: ContactId[] = ["alex", "maya", "leo", "kai"];

export function getContact(id: string): Contact | undefined {
  return CONTACTS[id as ContactId];
}
