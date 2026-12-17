export type AppRole = "student" | "organizer";
export type VerifiedIdentity = Readonly<{ userId: string; email: string }>;
export type ActorContext = Readonly<VerifiedIdentity & { role: AppRole }>;
export type TrustedProfile = Readonly<{
  id: string;
  display_name: string;
  role: AppRole;
}>;
