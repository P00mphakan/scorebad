import { redirect } from "next/navigation";
import ProfileEditor from "@/components/ProfileEditor";
import { getServerSession, isPasswordLoginEnabled } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getServerSession();
  if (!user) {
    redirect("/login");
  }
  return (
    <ProfileEditor
      initialUser={user}
      canChangePassword={isPasswordLoginEnabled() && Boolean(user.hasPassword)}
    />
  );
}
