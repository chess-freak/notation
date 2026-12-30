import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import './modal.css';

const Modal = ({ children, onClose, maxWidth = '720px', title, description, fixedContent = null }) => {
  const titleId = useId();
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  // 바탕에서 누르기 시작한 경우에만 닫는다. 입력창에서 글자를 끌어 고르다 밖에서 놓아도 닫히지 않는다.
  const pressedOutside = useRef(false);

  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    const previous = document.activeElement;
    dialogRef.current?.focus();
    const onKeyDown = (event) => event.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previous?.focus?.();
    };
  }, []);

  // 패널 영역은 z-index 를 가두므로, 그 안에서 연 모달도 하단 막대 위에 오도록 body 에 그린다.
  return createPortal((
    <div
      className="modal-backdrop"
      onPointerDown={(event) => { pressedOutside.current = event.target === event.currentTarget; }}
      onClick={(event) => event.target === event.currentTarget && pressedOutside.current && onClose()}
    >
      <div
        ref={dialogRef}
        className="modal-dialog"
        style={{ maxWidth }}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
      >
        <header className="modal-header">
          <div>
            {title && <h2 id={titleId} className="modal-title">{title}</h2>}
            {description && <p className="modal-description">{description}</p>}
          </div>
          <button type="button" className="app-btn app-btn-ghost app-icon-btn" onClick={onClose} aria-label="닫기">&times;</button>
        </header>
        {fixedContent && <div className="modal-fixed">{fixedContent}</div>}
        <div className="modal-body">{children}</div>
      </div>
    </div>
  ), document.body);
};

export default Modal;
