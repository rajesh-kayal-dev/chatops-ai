"use client";

import { useEffect, useState } from "react";
import { apiRequest, requestError } from "../../lib/api";
import type { GeneratedImageItem } from "./types";

export function LibraryView({ token, authenticated, loading, onOpen, onSignIn }: {
  token: string;
  authenticated: boolean;
  loading: boolean;
  onOpen: (image: GeneratedImageItem) => void;
  onSignIn: () => void;
}) {
  const [images, setImages] = useState<GeneratedImageItem[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!authenticated || !token) { setImages([]); return; }
    const controller = new AbortController();
    setPending(true); setError("");
    void apiRequest<GeneratedImageItem[]>("/api/images", token, { signal: controller.signal })
      .then((rows) => { if (!controller.signal.aborted) setImages(rows); })
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(requestError(err)); })
      .finally(() => { if (!controller.signal.aborted) setPending(false); });
    return () => controller.abort();
  }, [authenticated, token]);

  return (
    <section className="image-library" aria-label="Image library">
      <h1>Library</h1>
      {loading || pending ? <p role="status">Loading images…</p> : !authenticated ? (
        <button type="button" onClick={onSignIn}>Sign in to view your library</button>
      ) : error ? <p role="alert">{error}</p> : !images.length ? <p>No images yet.</p> : (
        <div className="image-library-grid">
          {images.map((image) => (
            <button type="button" className="image-library-item" key={image.id} onClick={() => onOpen(image)}>
              <img src={image.url} alt="" />
              <span>{image.prompt}</span>
              <time dateTime={image.createdAt}>{new Date(image.createdAt).toLocaleDateString()}</time>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
