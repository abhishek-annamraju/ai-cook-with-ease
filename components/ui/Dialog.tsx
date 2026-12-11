"use client";
import { useEffect, useRef } from "react";

/** Native modal <dialog>: the browser handles focus, Esc, inert page and focus return. */
export function Dialog({ open, onClose, title, children, wide, sheet }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean; sheet?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onCloseEvt = () => onClose();
    d.addEventListener("close", onCloseEvt);
    // Light dismiss fallback where closedby isn't supported (pointer position, not target).
    let downOutside = false;
    const outside = (e: PointerEvent) => {
      const r = d.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const down = (e: PointerEvent) => (downOutside = outside(e));
    const up = (e: PointerEvent) => {
      if (!("closedBy" in HTMLDialogElement.prototype) && downOutside && outside(e)) d.close();
    };
    d.addEventListener("pointerdown", down);
    d.addEventListener("pointerup", up);
    return () => {
      d.removeEventListener("close", onCloseEvt);
      d.removeEventListener("pointerdown", down);
      d.removeEventListener("pointerup", up);
    };
  }, [onClose]);
  const id = `dlg-${title.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <dialog ref={ref} aria-labelledby={id} {...{ closedby: "any" }} style={
        sheet
          ? { margin: "auto auto 0", width: "min(40rem, 100vw)", maxWidth: "100vw", borderRadius: "1.5rem 1.5rem 0 0" } // a bottom sheet
          : wide
            ? { width: "min(48rem, calc(100vw - 1.5rem))" }
            : undefined
      }>
      {open && (
        <div className="p-5 sm:p-6">
          <div className="mb-3 flex items-start justify-between gap-3">
            <h1 id={id} className="font-display text-xl font-bold leading-tight">{title}</h1>
            <form method="dialog">
              <button className="btn btn-ghost btn-sm !min-h-[40px] !px-3" aria-label="Close">✕</button>
            </form>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
