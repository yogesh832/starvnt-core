import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const sizes = { md: 'max-w-md', lg: 'max-w-lg', xl: 'max-w-2xl', wide: 'max-w-3xl' };

export default function AdminDialog({ children, label, labelledBy, onClose, busy = false, size = 'md', dismissOnBackdrop = false }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return createPortal(
    <dialog
      ref={ref}
      className={`admin-dialog ${sizes[size]}`}
      aria-label={label}
      aria-labelledby={labelledBy}
      onCancel={event => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={event => {
        if (dismissOnBackdrop && !busy && event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </dialog>,
    document.body,
  );
}
