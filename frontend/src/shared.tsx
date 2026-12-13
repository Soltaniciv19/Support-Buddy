import { useEffect, useRef, type ReactNode } from "react";
import { ChevronDown, FileText, UserRound, X } from "lucide-react";
import type { Policy } from "./api";

export function Avatar({
  id,
  size = 36,
  online = false,
}: {
  id: number;
  size?: number;
  online?: boolean;
}) {
  return (
    <span className="avatar" style={{ width: size, height: size }}>
      {id > 9 ? <UserRound /> : <img src={"/images/" + id + ".jpg"} alt="" />}
      {online && <i />}
    </span>
  );
}
export function Logo() {
  return (
    <div className="logo" aria-label="Support Buddy">
      <span>
        <i />
        <i />
      </span>
    </div>
  );
}
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal-inner">
        <header>
          <h2>{title}</h2>
          <button aria-label="Dismiss" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Sources({ docs }: { docs: Policy[] }) {
  return (
    <div className="sources">
      {docs.map((p) => (
        <details key={p.title}>
          <summary>
            <FileText size={16} />
            {p.title}
            <ChevronDown size={15} />
          </summary>
          <p>{p.body}</p>
        </details>
      ))}
    </div>
  );
}
