"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { DEMO_MESSAGE } from "@/lib/viewer-shared";

const MAX_BYTES = 15 * 1024 * 1024; // matches the limit set on the photo folder
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"];

// Uploads straight from the browser to the job's photo folder.
// The storage rules check that this person is on the job's crew (or an admin).
export default function PhotoUpload({ jobId, isDemo = false }) {
  const router = useRouter();
  const [status, setStatus] = useState("idle"); // idle, uploading, done
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = form.photo.files[0];
    setError("");

    if (!file) return setError("Choose a photo first.");
    if (!TYPES.includes(file.type)) return setError("Photos must be JPG, PNG, WebP or HEIC.");
    if (file.size > MAX_BYTES) return setError("That photo is over 15 MB. Try a smaller one.");

    setStatus("uploading");
    const supabase = createClient();
    // A random name, so two photos called "IMG_0001.jpg" never overwrite each other.
    const extension = file.name.split(".").pop().toLowerCase();
    const path = `${jobId}/${crypto.randomUUID()}.${extension}`;

    const { error: uploadError } = await supabase.storage.from("job-photos").upload(path, file, { contentType: file.type });
    if (uploadError) {
      setStatus("idle");
      return setError("The photo didn't upload. Check your connection and try again.");
    }

    const { error: saveError } = await supabase
      .from("job_photos")
      .insert({ job_id: jobId, storage_path: path, caption: form.caption.value.trim() || null });
    if (saveError) {
      setStatus("idle");
      return setError("The photo uploaded but couldn't be added to the job. Try again.");
    }

    form.reset();
    setStatus("done");
    router.refresh(); // show the new photo
  }

  return (
    <form onSubmit={handleSubmit} className="stack upload">
      <label htmlFor="photo">Add a photo</label>
      {/* Demo logins see the form so people know it exists, but it's switched off. */}
      {isDemo && <p className="muted small">{DEMO_MESSAGE}</p>}
      <input id="photo" name="photo" type="file" accept={TYPES.join(",")} disabled={isDemo} />
      <label htmlFor="caption">Caption (optional)</label>
      <input id="caption" name="caption" maxLength={140} disabled={isDemo} />
      {error && <p className="error" role="alert">{error}</p>}
      {status === "done" && <p className="notice" role="status">Photo added.</p>}
      <button className="button" disabled={isDemo || status === "uploading"}>{status === "uploading" ? "Uploading" : "Upload photo"}</button>
    </form>
  );
}
