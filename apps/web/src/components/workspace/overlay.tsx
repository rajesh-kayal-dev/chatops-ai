"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";

export function Overlay({ title, close, children, className = "" }: { title: string; close: () => void; children: ReactNode; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const current = dialog.current;
    current?.showModal();
    return () => current?.close();
  }, []);
  return <dialog ref={dialog} aria-labelledby={id} className={`workspace-dialog ${className}`} onCancel={(event) => { event.preventDefault(); close(); }} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <section><header><h2 id={id}>{title}</h2><button type="button" className="icon-button" aria-label={`Close ${title}`} onClick={close}>×</button></header>{children}</section>
  </dialog>;
}
