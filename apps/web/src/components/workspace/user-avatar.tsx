"use client";

import { useEffect, useState } from "react";

export function UserAvatar({
  src,
  name,
  className,
}: {
  src?: string | null;
  name?: string | null;
  className: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const initial = (name?.trim().charAt(0) || "U").toUpperCase();
  const showImage = Boolean(src && !failed);

  return (
    <div className={className} style={{ width: "28px", height: "28px" }}>
      {showImage ? (
        <img
          src={src ?? ""}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : (
        <span className="initial" style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "12px" }}>
          {initial}
        </span>
      )}
    </div>
  );
}
