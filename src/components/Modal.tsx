import { X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

type Props = {
  title: string;
  description?: string;
  children?: ReactNode;
  fields?: Array<{
    key: string;
    label: string;
    initialValue?: string;
    placeholder?: string;
    multiline?: boolean;
  }>;
  confirmText?: string;
  danger?: boolean;
  onConfirm: (
    values: Record<string, string>,
  ) => void | boolean | Promise<void | boolean>;
  onClose: () => void;
};

export function Modal({
  title,
  description,
  children,
  fields = [],
  confirmText = "确定",
  danger,
  onConfirm,
  onClose,
}: Props) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((field) => [field.key, field.initialValue ?? ""])),
  );
  const [busy, setBusy] = useState(false);
  const firstInput = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  useEffect(() => {
    firstInput.current?.focus();
    if (firstInput.current instanceof HTMLInputElement) firstInput.current.select();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await onConfirm(values);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit}>
        <div className="modal-heading">
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="关闭">
            <X size={17} />
          </button>
        </div>
        {description && <p className="modal-description">{description}</p>}
        {children}
        {fields.map((field, index) => (
          <label className="field" key={field.key}>
            <span>{field.label}</span>
            {field.multiline ? (
              <textarea
                ref={index === 0 ? (node) => { firstInput.current = node; } : undefined}
                value={values[field.key] ?? ""}
                placeholder={field.placeholder}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.key]: event.target.value }))
                }
                rows={4}
              />
            ) : (
              <input
                ref={index === 0 ? (node) => { firstInput.current = node; } : undefined}
                value={values[field.key] ?? ""}
                placeholder={field.placeholder}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.key]: event.target.value }))
                }
              />
            )}
          </label>
        ))}
        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            取消
          </button>
          <button type="submit" className={`button ${danger ? "danger" : "primary"}`} disabled={busy}>
            {busy ? "处理中…" : confirmText}
          </button>
        </div>
      </form>
    </div>
  );
}
