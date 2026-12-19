export async function uploadMedia(file: File): Promise<{ url: string }> {
  const form = new FormData();
  form.append("file", file, file.name);

  const res = await fetch("/api/upload", {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Upload failed (${res.status})`);
  }

  const data = (await res.json()) as { url?: unknown };
  if (typeof data.url !== "string" || !data.url) {
    throw new Error("Upload response missing media URL");
  }
  return { url: data.url };
}
