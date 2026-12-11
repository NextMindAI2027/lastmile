import { useRef, type RefObject } from 'react';
import { CHAT_FILE_ICONS } from '../lib/chatFormat';
import type { PendingChatAttachment } from '../models/chatDemo.model';

type Props = {
  input: string;
  pendingAttachments: PendingChatAttachment[];
  dragActive: boolean;
  sendDisabled: boolean;
  textareaRef: RefObject<HTMLTextAreaElement>;
  onInputChange: (value: string) => void;
  onSend: () => void;
  onFilesSelected: (files: File[]) => void;
  onRemoveAttachment: (id: number) => void;
  onEmoji: () => void;
};

export default function ChatComposer({
  input,
  pendingAttachments,
  dragActive,
  sendDisabled,
  textareaRef,
  onInputChange,
  onSend,
  onFilesSelected,
  onRemoveAttachment,
  onEmoji,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const resizeInput = () => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 120)}px`;
  };

  const selectFiles = (files: FileList | null) => {
    if (!files) return;
    onFilesSelected(Array.from(files));
  };

  return (
    <div className="input-area">
      <div className={`drag-overlay${dragActive ? ' visible' : ''}`} id="dragOverlay">
        <div className="drag-overlay-icon">📎</div>
        <div className="drag-overlay-text">Suelta los archivos aquí</div>
        <div className="drag-overlay-sub">Se adjuntarán al chat</div>
      </div>

      <div className={`attachments-preview${pendingAttachments.length > 0 ? ' visible' : ''}`} id="attachmentsPreview">
        {pendingAttachments.map(attachment => (
          <div className="attachment-preview-item" key={attachment.id}>
            {attachment.preview ? (
              <img src={attachment.preview} alt={attachment.name} />
            ) : (
              <span style={{ fontSize: '1.8rem' }}>{CHAT_FILE_ICONS[attachment.type] ?? '📄'}</span>
            )}
            <button
              className="attachment-preview-remove"
              type="button"
              data-remove-id={attachment.id}
              aria-label="Eliminar"
              onClick={() => onRemoveAttachment(attachment.id)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
            <div className="attachment-preview-name">{attachment.name}</div>
          </div>
        ))}
      </div>

      <div className="input-row">
        <div className="input-tools">
          <button className="tool-btn" id="attachBtn" type="button" title="Adjuntar archivo" onClick={() => fileInputRef.current?.click()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
            </svg>
          </button>
          <button className="tool-btn" id="imageBtn" type="button" title="Adjuntar imagen" onClick={() => imageInputRef.current?.click()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
          </button>
          <button className="tool-btn" id="emojiBtn" type="button" title="Emoji" onClick={onEmoji}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <path d="M8 14s1.5 2 4 2 4-2 4-2" />
              <line x1="9" y1="9" x2="9.01" y2="9" />
              <line x1="15" y1="9" x2="15.01" y2="9" />
            </svg>
          </button>
        </div>

        <div className="message-input-wrapper">
          <textarea
            className="message-input"
            id="messageInput"
            placeholder="Escribe un mensaje..."
            rows={1}
            ref={textareaRef}
            value={input}
            onChange={event => onInputChange(event.target.value)}
            onInput={resizeInput}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                onSend();
              }
            }}
          />
        </div>

        <button className="send-btn" id="sendBtn" type="button" disabled={sendDisabled} aria-label="Enviar mensaje" onClick={onSend}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        id="fileInput"
        multiple
        style={{ display: 'none' }}
        onChange={event => {
          selectFiles(event.target.files);
          event.target.value = '';
        }}
      />
      <input
        ref={imageInputRef}
        type="file"
        id="imageInput"
        accept="image/*"
        multiple
        style={{ display: 'none' }}
        onChange={event => {
          selectFiles(event.target.files);
          event.target.value = '';
        }}
      />
    </div>
  );
}
