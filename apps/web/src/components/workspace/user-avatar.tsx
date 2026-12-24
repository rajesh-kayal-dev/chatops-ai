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
    <div className={className}>
      {showImage ? (
        <img
          src={src ?? ""}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        initial
      )}
    </div>
  );
}
