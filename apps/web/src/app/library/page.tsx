"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { apiRequest, requestError } from "../../lib/api";
import {
  ImagePreviewPanel,
  type GeneratedImageItem,
} from "../../components/workspace/image-generation";

export default function LibraryPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [images, setImages] = useState<GeneratedImageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [previewImage, setPreviewImage] = useState<GeneratedImageItem | null>(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    let active = true;
    const saved =
      typeof window !== "undefined"
        ? localStorage.getItem("chatops_token") ?? ""
        : "";
    if (!saved) {
      router.replace("/login");
      return;
    }
    setToken(saved);
    void apiRequest<GeneratedImageItem[]>("/api/images", saved)
      .then((rows) => {
        if (!active) return;
        setImages(Array.isArray(rows) ? rows : []);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(requestError(err));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="workspace-app" style={{ minHeight: "100vh", display: "flex" }}>
      <section className="workspace-main" style={{ flex: 1, padding: "24px 32px", overflowY: "auto" }}>
        <header style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "24px" }}>
          <button
            type="button"
            className="topbar-login"
            onClick={() => router.push("/")}
            style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back</span>
          </button>
          <h1 style={{ fontSize: "20px", fontWeight: 600, margin: 0 }}>Library</h1>
        </header>

        {loading ? (
          <p role="status">Loading your images…</p>
        ) : error ? (
          <p role="alert">{error}</p>
        ) : images.length === 0 ? (
          <p style={{ color: "var(--muted-foreground)" }}>
            No generated images yet.
          </p>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
              gap: "16px",
            }}
          >
            {images.map((img, index) => (
              <button
                key={img.id}
                type="button"
                className="library-card-fade"
                onClick={() => setPreviewImage(img)}
                style={{
                  textAlign: "left",
                  background: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: "12px",
                  padding: "10px",
                  cursor: "pointer",
                  opacity: 0,
                  animation: "libraryFadeIn 320ms ease forwards",
                  animationDelay: `${Math.min(index * 40, 400)}ms`,
                }}
              >
                <img
                  src={img.url}
                  alt={img.prompt}
                  style={{
                    width: "100%",
                    aspectRatio: "1 / 1",
                    objectFit: "cover",
                    borderRadius: "8px",
                    marginBottom: "8px",
                  }}
                />
                <p
                  style={{
                    fontSize: "13px",
                    fontWeight: 500,
                    margin: "0 0 4px",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {img.prompt}
                </p>
                <span style={{ fontSize: "11px", color: "var(--muted-foreground)" }}>
                  {new Date(img.createdAt).toLocaleDateString()}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {previewImage && token && (
        <ImagePreviewPanel
          image={previewImage}
          onClose={() => setPreviewImage(null)}
          onToast={(msg) => {
            setToast(msg);
            window.setTimeout(() => setToast(""), 2400);
          }}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      <style>{`@keyframes libraryFadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }`}</style>
    </main>
  );
}
