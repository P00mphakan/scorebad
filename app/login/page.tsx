import LoginForm from "@/components/LoginForm";
import { getCmuOAuthConfig } from "@/lib/cmu-oauth";

export const dynamic = "force-dynamic";

const CMU_ERRORS: Record<string, string> = {
  expired: "การเข้าสู่ระบบหมดอายุหรือไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง",
  cancelled: "ยังไม่ได้เข้าสู่ระบบ เพราะการยืนยันตัวตนกับ CMU ถูกยกเลิก",
  failed: "เข้าสู่ระบบด้วย CMU Account ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; next?: string | string[] }>;
}) {
  const { error, next } = await searchParams;
  return (
    <LoginForm
      toCheckin={next === "checkin"}
      cmuEnabled={getCmuOAuthConfig() !== null}
      error={typeof error === "string" ? CMU_ERRORS[error] ?? null : null}
    />
  );
}
