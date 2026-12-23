import { NextResponse } from "next/server";
import { createPasswordResetToken, isPasswordLoginEnabled } from "@/lib/auth";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";

export async function POST(req: Request) {
  if (!isPasswordLoginEnabled()) {
    return NextResponse.json(
      { error: "ปิดการใช้รหัสผ่านแล้ว กรุณาเข้าสู่ระบบด้วย CMU Account" },
      { status: 403 }
    );
  }
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const limited = checkRateLimit(req, "auth_forgot", 5, 15 * 60 * 1000);
  if (limited) return limited;
  try {
    const body = (await req.json()) as { email?: string };
    const email = (body.email ?? "").trim();
    if (!email) {
      return NextResponse.json({ error: "กรุณากรอกอีเมลที่ลงทะเบียนไว้" }, { status: 400 });
    }

    const created = await createPasswordResetToken(email);
    if (!created) {
      // Honest clear feedback for organizer tool
      return NextResponse.json(
        { error: "ไม่พบบัญชีผู้ใช้ที่ใช้อีเมลนี้ในระบบ" },
        { status: 404 }
      );
    }

    const origin =
      process.env.NEXT_PUBLIC_APP_URL ||
      new URL(req.url).origin ||
      "https://scorebad.vercel.app";
    const resetUrl = `${origin}/forgot-password?token=${encodeURIComponent(created.token)}`;

    // If RESEND_API_KEY is configured, send a real email automatically
    let emailed = false;
    if (process.env.RESEND_API_KEY) {
      try {
        const mailRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM || "CMU Badminton <onboarding@resend.dev>",
            to: [created.email],
            subject: "รีเซ็ตรหัสผ่าน CMU Badminton",
            html: `<p>คลิกลิงก์เพื่อตั้งรหัสผ่านใหม่ (หมดอายุใน 15 นาที):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
          }),
        });
        emailed = mailRes.ok;
      } catch {
        emailed = false;
      }
    }

    return NextResponse.json({
      ok: true,
      emailed,
      expiresAt: created.expiresAt,
      ...(emailed ? {} : { resetToken: created.token, resetUrl }),
      message: emailed
        ? "ส่งลิงก์รีเซ็ตรหัสผ่านไปยังอีเมลของคุณแล้ว (หมดอายุใน 15 นาที)"
        : "สร้างโทเค็นรีเซ็ตรหัสผ่านแล้ว (อายุ 15 นาที) กรุณาใช้รหัส/ลิงก์ด้านล่างเพื่อตั้งรหัสผ่านใหม่",
    });
  } catch {
    return NextResponse.json(
      { error: "ไม่สามารถสร้างคำขอรีเซ็ตรหัสผ่านได้" },
      { status: 500 }
    );
  }
}
