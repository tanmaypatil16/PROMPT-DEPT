"use client";

import { ChangeEvent, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Image as ImageIcon, Trash2, Upload, Video, X } from "lucide-react";
import styles from "@/app/admin/admin.module.css";

type PreviewUploaderProps = {
  promptId?: string;
  previewImageUrl?: string | null;
  previewVideoUrl?: string | null;
  previewType?: "image" | "video" | "external";
  onMediaChanged?: (updates: {
    preview_image_url?: string | null;
    preview_video_url?: string | null;
    preview_type?: "image" | "video" | "external";
  }) => void;
};

export function PreviewUploader({
  promptId,
  previewImageUrl,
  previewVideoUrl,
  previewType,
  onMediaChanged,
}: PreviewUploaderProps) {
  // Image state
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [localImagePreview, setLocalImagePreview] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageProgress, setImageProgress] = useState<number>(0);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageSuccess, setImageSuccess] = useState<string | null>(null);

  // Video state
  const videoInputRef = useRef<HTMLInputElement>(null);
  const [selectedVideo, setSelectedVideo] = useState<File | null>(null);
  const [localVideoPreview, setLocalVideoPreview] = useState<string | null>(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState<number>(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoSuccess, setVideoSuccess] = useState<string | null>(null);

  useEffect(() => () => { if (localImagePreview) URL.revokeObjectURL(localImagePreview); }, [localImagePreview]);
  useEffect(() => () => { if (localVideoPreview) URL.revokeObjectURL(localVideoPreview); }, [localVideoPreview]);

  if (!promptId) {
    return (
      <div className={styles.uploadSection}>
        <h3>Preview Asset Uploads</h3>
        <p style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
          Save this prompt first to enable direct file uploads to storage.
        </p>
      </div>
    );
  }

  // Handle local image selection
  function handleImageSelected(e: ChangeEvent<HTMLInputElement>) {
    setImageError(null);
    setImageSuccess(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setImageError("Only JPG, PNG, and WebP images are allowed.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setImageError("Image file size exceeds the 15MB limit.");
      return;
    }

    setSelectedImage(file);
    const objectUrl = URL.createObjectURL(file);
    setLocalImagePreview(objectUrl);
  }

  function cancelImageSelection() {
    if (localImagePreview) URL.revokeObjectURL(localImagePreview);
    setSelectedImage(null);
    setLocalImagePreview(null);
    setImageError(null);
    setImageProgress(0);
    if (imageInputRef.current) imageInputRef.current.value = "";
  }

  // Upload image to server
  async function uploadImage() {
    if (!selectedImage || !promptId) return;
    setUploadingImage(true);
    setImageError(null);
    setImageProgress(20);

    const formData = new FormData();
    formData.append("file", selectedImage);
    formData.append("assetType", "image");

    try {
      setImageProgress(50);
      const res = await fetch(`/api/admin/prompts/${promptId}/upload`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      setImageProgress(100);

      if (!res.ok) {
        throw new Error(data.error || "Failed to upload image.");
      }

      setImageSuccess("Image uploaded successfully!");
      if (localImagePreview) URL.revokeObjectURL(localImagePreview);
      setSelectedImage(null);
      setLocalImagePreview(null);

      onMediaChanged?.({
        preview_image_url: data.publicUrl,
        preview_type: data.prompt?.preview_type ?? (previewType === "video" ? "video" : "image"),
      });

      window.setTimeout(() => setImageSuccess(null), 3000);
    } catch (err: unknown) {
      setImageError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingImage(false);
    }
  }

  // Remove existing image
  async function removeImage() {
    if (!promptId || !confirm("Remove this preview image?")) return;
    setImageError(null);
    setImageSuccess(null);

    try {
      const res = await fetch(`/api/admin/prompts/${promptId}/upload?assetType=image`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to remove image.");

      setImageSuccess("Image removed.");
      onMediaChanged?.({
        preview_image_url: null,
        preview_type: previewVideoUrl ? "video" : "external",
      });
      window.setTimeout(() => setImageSuccess(null), 3000);
    } catch (err: unknown) {
      setImageError(err instanceof Error ? err.message : "Remove failed.");
    }
  }

  // Handle local video selection
  function handleVideoSelected(e: ChangeEvent<HTMLInputElement>) {
    setVideoError(null);
    setVideoSuccess(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!["video/mp4", "video/webm"].includes(file.type)) {
      setVideoError("Only MP4 and WebM videos are allowed.");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setVideoError("Video file size exceeds the 50MB limit.");
      return;
    }

    setSelectedVideo(file);
    const objectUrl = URL.createObjectURL(file);
    setLocalVideoPreview(objectUrl);
  }

  function cancelVideoSelection() {
    if (localVideoPreview) URL.revokeObjectURL(localVideoPreview);
    setSelectedVideo(null);
    setLocalVideoPreview(null);
    setVideoError(null);
    setVideoProgress(0);
    if (videoInputRef.current) videoInputRef.current.value = "";
  }

  // Upload video to server
  async function uploadVideo() {
    if (!selectedVideo || !promptId) return;
    setUploadingVideo(true);
    setVideoError(null);
    setVideoProgress(20);

    const formData = new FormData();
    formData.append("file", selectedVideo);
    formData.append("assetType", "video");

    try {
      setVideoProgress(50);
      const res = await fetch(`/api/admin/prompts/${promptId}/upload`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      setVideoProgress(100);

      if (!res.ok) {
        throw new Error(data.error || "Failed to upload video.");
      }

      setVideoSuccess("Video uploaded successfully!");
      if (localVideoPreview) URL.revokeObjectURL(localVideoPreview);
      setSelectedVideo(null);
      setLocalVideoPreview(null);

      onMediaChanged?.({
        preview_video_url: data.publicUrl,
        preview_type: "video",
      });

      window.setTimeout(() => setVideoSuccess(null), 3000);
    } catch (err: unknown) {
      setVideoError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingVideo(false);
    }
  }

  // Remove existing video
  async function removeVideo() {
    if (!promptId || !confirm("Remove this preview video?")) return;
    setVideoError(null);
    setVideoSuccess(null);

    try {
      const res = await fetch(`/api/admin/prompts/${promptId}/upload?assetType=video`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to remove video.");

      setVideoSuccess("Video removed.");
      onMediaChanged?.({
        preview_video_url: null,
        preview_type: previewImageUrl ? "image" : "external",
      });
      window.setTimeout(() => setVideoSuccess(null), 3000);
    } catch (err: unknown) {
      setVideoError(err instanceof Error ? err.message : "Remove failed.");
    }
  }

  const activeImage = localImagePreview || previewImageUrl;
  const activeVideo = localVideoPreview || previewVideoUrl;

  return (
    <div className={styles.uploadSection}>
      <div>
        <h2 style={{ fontSize: "1.1rem", marginBottom: "0.25rem" }}>Direct Preview Media Uploads</h2>
        <p style={{ color: "var(--muted)", fontSize: "0.82rem", margin: 0 }}>
          Upload screenshots, posters, and short preview videos directly from your device.
        </p>
      </div>

      <div className={styles.uploadGrid}>
        {/* IMAGE CARD */}
        <div className={styles.uploadCard}>
          <div className={styles.uploadCardHeader}>
            <h3>Preview Image / Poster</h3>
            <span>JPG, PNG, WebP (≤15MB)</span>
          </div>

          <div className={styles.previewThumbWrap}>
            {activeImage ? (
              <Image
                src={activeImage}
                alt="Image Preview"
                fill
                className={styles.previewThumb}
                unoptimized
              />
            ) : (
              <div style={{ textAlign: "center", color: "var(--muted)" }}>
                <ImageIcon size={32} style={{ margin: "0 auto 0.5rem" }} />
                <p style={{ fontSize: "0.8rem", margin: 0 }}>No image preview</p>
              </div>
            )}
          </div>

          {selectedImage && (
            <p style={{ fontSize: "0.78rem", color: "var(--accent)", margin: 0 }}>
              Ready to upload: {selectedImage.name} ({(selectedImage.size / 1024).toFixed(0)} KB)
            </p>
          )}

          {uploadingImage && (
            <div className={styles.uploadProgress}>
              <div
                className={styles.uploadProgressBar}
                style={{ width: `${imageProgress}%` }}
              />
            </div>
          )}

          {imageError && <p className={styles.error}>{imageError}</p>}
          {imageSuccess && <p className={styles.successText}>{imageSuccess}</p>}

          <div className={styles.uploadControls}>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className={styles.uploadInput}
              onChange={handleImageSelected}
            />

            {selectedImage ? (
              <>
                <button
                  type="button"
                  className={styles.uploadBtn}
                  disabled={uploadingImage}
                  onClick={uploadImage}
                >
                  <Upload size={14} />
                  {uploadingImage ? "Uploading…" : "Save Image to Storage"}
                </button>
                <button
                  type="button"
                  className={styles.uploadBtnSecondary}
                  disabled={uploadingImage}
                  onClick={cancelImageSelection}
                >
                  <X size={14} /> Cancel
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={previewImageUrl ? styles.uploadBtnSecondary : styles.uploadBtn}
                  onClick={() => imageInputRef.current?.click()}
                >
                  <Upload size={14} />
                  {previewImageUrl ? "Replace Image" : "Upload Image"}
                </button>
                {previewImageUrl && (
                  <button
                    type="button"
                    className={styles.uploadBtnDanger}
                    onClick={removeImage}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* VIDEO CARD */}
        <div className={styles.uploadCard}>
          <div className={styles.uploadCardHeader}>
            <h3>Preview Video</h3>
            <span>MP4, WebM (≤50MB)</span>
          </div>

          <div className={styles.previewThumbWrap}>
            {activeVideo ? (
              <video
                src={activeVideo}
                poster={activeImage || undefined}
                controls
                muted
                playsInline
                className={styles.previewThumb}
              />
            ) : (
              <div style={{ textAlign: "center", color: "var(--muted)" }}>
                <Video size={32} style={{ margin: "0 auto 0.5rem" }} />
                <p style={{ fontSize: "0.8rem", margin: 0 }}>No video preview</p>
              </div>
            )}
          </div>

          {selectedVideo && (
            <p style={{ fontSize: "0.78rem", color: "var(--accent)", margin: 0 }}>
              Ready to upload: {selectedVideo.name} ({(selectedVideo.size / (1024 * 1024)).toFixed(1)} MB)
            </p>
          )}

          {uploadingVideo && (
            <div className={styles.uploadProgress}>
              <div
                className={styles.uploadProgressBar}
                style={{ width: `${videoProgress}%` }}
              />
            </div>
          )}

          {videoError && <p className={styles.error}>{videoError}</p>}
          {videoSuccess && <p className={styles.successText}>{videoSuccess}</p>}

          <div className={styles.uploadControls}>
            <input
              ref={videoInputRef}
              type="file"
              accept="video/mp4,video/webm"
              className={styles.uploadInput}
              onChange={handleVideoSelected}
            />

            {selectedVideo ? (
              <>
                <button
                  type="button"
                  className={styles.uploadBtn}
                  disabled={uploadingVideo}
                  onClick={uploadVideo}
                >
                  <Upload size={14} />
                  {uploadingVideo ? "Uploading…" : "Save Video to Storage"}
                </button>
                <button
                  type="button"
                  className={styles.uploadBtnSecondary}
                  disabled={uploadingVideo}
                  onClick={cancelVideoSelection}
                >
                  <X size={14} /> Cancel
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={previewVideoUrl ? styles.uploadBtnSecondary : styles.uploadBtn}
                  onClick={() => videoInputRef.current?.click()}
                >
                  <Upload size={14} />
                  {previewVideoUrl ? "Replace Video" : "Upload Video"}
                </button>
                {previewVideoUrl && (
                  <button
                    type="button"
                    className={styles.uploadBtnDanger}
                    onClick={removeVideo}
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
