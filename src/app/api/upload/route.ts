import { createHash, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";

// accepts the separate vars or the dashboard's single CLOUDINARY_URL
// (cloudinary://<api_key>:<api_secret>@<cloud_name>)
function cloudinaryConfig() {
  let { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: secret } = process.env;
  if ((!cloud || !apiKey || !secret) && process.env.CLOUDINARY_URL) {
    try {
      const url = new URL(process.env.CLOUDINARY_URL);
      cloud = url.hostname;
      apiKey = url.username;
      secret = url.password;
    } catch {
      // fall through to the not-configured error
    }
  }
  return cloud && apiKey && secret ? { cloud, apiKey, secret } : null;
}

const EXT_BY_TYPE: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
  "image/avif": "avif",
};

// dev fallback: save to public/uploads/ and serve locally. Dev-only on purpose -
// serverless filesystems (Vercel) are ephemeral, so production needs Cloudinary.
async function saveLocally(file: File) {
  const ext = EXT_BY_TYPE[file.type];
  if (!ext) return NextResponse.json({ error: "Only image files are allowed." }, { status: 400 });
  const dir = path.join(process.cwd(), "public", "uploads");
  await mkdir(dir, { recursive: true });
  const name = `${randomBytes(8).toString("hex")}.${ext}`;
  await writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ url: `/uploads/${name}` });
}

// signed Cloudinary upload via REST - no SDK needed
export async function POST(req: Request) {
  if (!(await getUser())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file." }, { status: 400 });
  if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "Max 5MB." }, { status: 400 });

  const config = cloudinaryConfig();
  if (!config) {
    if (process.env.NODE_ENV === "development") return saveLocally(file);
    return NextResponse.json({ error: "Cloudinary is not configured." }, { status: 500 });
  }
  const { cloud, apiKey, secret } = config;

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = "leaguecircuit";
  const signature = createHash("sha1").update(`folder=${folder}&timestamp=${timestamp}${secret}`).digest("hex");

  const upload = new FormData();
  upload.set("file", file);
  upload.set("api_key", apiKey);
  upload.set("timestamp", String(timestamp));
  upload.set("folder", folder);
  upload.set("signature", signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: "POST", body: upload });
  const data = await res.json();
  if (!res.ok) return NextResponse.json({ error: data?.error?.message ?? "Upload failed." }, { status: 502 });
  return NextResponse.json({ url: data.secure_url });
}
