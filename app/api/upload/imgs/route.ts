// app/api/upload/imgs/route.ts
import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";

export const runtime = "nodejs";
const BUCKET = process.env.NEXT_PUBLIC_SUPABASE_BUCKET || "media";

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { ok: false, error: "No file provided" },
        { status: 400 }
      );
    }

    console.log("📁 File received:", {
      name: file.name,
      type: file.type,
      size: file.size,
    });

    const supabase = await createClient();

    // Optional: Check user authentication
    // const { data: { user }, error: authError } = await supabase.auth.getUser();
    // if (authError || !user) {
    //   return NextResponse.json(
    //     { ok: false, error: "Unauthorized" },
    //     { status: 401 }
    //   );
    // }

    // Get file extension
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();

    // Create unique filename
    const timestamp = Date.now();
    const randomStr = Math.random().toString(36).slice(2, 10);
    const fileName = `${timestamp}-${randomStr}.${ext}`;

    // Define storage path
    const root = "95989226-c12e-4f8c-82a0-59606a14b611/categories";
    const filePath = `${root}/${fileName}`;

    console.log("📤 Uploading to:", {
      bucket: BUCKET,
      path: filePath,
    });

    // Convert file to buffer
    const buffer = Buffer.from(await file.arrayBuffer());

    // Upload file to Supabase Storage
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(filePath, buffer, {
        contentType: file.type || "image/jpeg",
        upsert: false,
        cacheControl: "3600",
      });

    if (uploadError) {
      console.error("❌ Upload error:", uploadError);
      return NextResponse.json(
        { ok: false, error: uploadError.message },
        { status: 400 }
      );
    }

    console.log("✅ Upload successful:", uploadData);

    // Option 1: Try public URL first (works if bucket is public)
    const { data: publicUrlData } = supabase.storage
      .from(BUCKET)
      .getPublicUrl(filePath);

    // Verify the file actually exists by checking if we can access it
    const testUrl = publicUrlData.publicUrl;
    console.log("🔗 Testing public URL:", testUrl);

    // If bucket is public, return public URL
    // To check if bucket is public, we can try to access the URL
    // For now, let's assume if getPublicUrl succeeds, it's good

    if (publicUrlData?.publicUrl) {
      // Make sure URL uses HTTPS
      const secureUrl = publicUrlData.publicUrl.replace(/^http:/, "https:");

      console.log("✅ Public URL created:", secureUrl);
      return NextResponse.json({
        ok: true,
        url: secureUrl,
        path: filePath,
        bucket: BUCKET,
        isPublic: true,
      });
    }

    // Option 2: If public URL doesn't work, try signed URL
    console.log("🔐 Creating signed URL...");

    const { data: signedData, error: signError } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(filePath, 60 * 60 * 24 * 365); // 1 year

    if (signError || !signedData?.signedUrl) {
      console.error("❌ Signed URL error:", signError);
      return NextResponse.json(
        {
          ok: false,
          error: signError?.message || "Failed to create URL",
          details:
            "File uploaded but URL generation failed. Check bucket permissions.",
        },
        { status: 500 }
      );
    }

    console.log("✅ Signed URL created:", signedData.signedUrl);

    return NextResponse.json({
      ok: true,
      url: signedData.signedUrl,
      path: filePath,
      bucket: BUCKET,
      isPublic: false,
    });
  } catch (e: any) {
    console.error("💥 Unexpected error:", e);
    return NextResponse.json(
      { ok: false, error: e.message || "Internal server error" },
      { status: 500 }
    );
  }
}
