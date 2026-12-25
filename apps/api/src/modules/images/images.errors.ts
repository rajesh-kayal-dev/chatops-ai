import { HttpError } from "../../middleware/errors.js";

export interface ImageFailure {
  code: "IMAGE_UNAVAILABLE" | "QUOTA_LIMIT";
  message: string;
  retryable: true;
}

export function imageFailure(error: unknown): ImageFailure {
  if (error instanceof HttpError && error.status === 429) {
    return { code: "QUOTA_LIMIT", message: "Abhi image ki request limit poori ho gayi hai. Thodi der baad dobara try karein ya dusra model chunein.", retryable: true };
  }
  return { code: "IMAGE_UNAVAILABLE", message: "Image abhi nahi ban paayi. Dobara try karein ya dusra model chunein.", retryable: true };
}
