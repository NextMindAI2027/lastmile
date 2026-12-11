import { Fragment, type RefObject } from 'react';
import { CURRENT_USER } from '../data/chatDemoData';
import { capitalize, CHAT_FILE_ICONS } from '../lib/chatFormat';
import type { ChatDemoConversation } from '../models/chatDemo.model';

type Props = {
  conversation: ChatDemoConversation;
  containerRef: RefObject<HTMLDivElement>;
};

export default function ChatMessages({ conversation, containerRef }: Props) {
  let lastDate = '';

  return (
    <div className="messages-area" id="messagesArea" ref={containerRef}>
      {conversation.messages.map((message, index) => {
        const showDateDivider = Boolean(message.date && message.date !== lastDate);
        if (message.date) lastDate = message.date;

        if (message.sender === 'sistema') {
          return (
            <Fragment key={`${message.id}-${index}`}>
              {showDateDivider && <div className="date-divider"><span>{message.date}</span></div>}
              <div className="message system">
                <div className="msg-bubble">{message.text}</div>
              </div>
            </Fragment>
          );
        }

        const isOwn = message.sender === CURRENT_USER.id;
        const participant = conversation.participants.find(item => item.id === message.sender) ?? {
          id: message.sender,
          name: 'Usuario',
          role: 'remitente' as const,
          initials: '??',
        };
        const attachment = message.attachment;

        return (
          <Fragment key={`${message.id}-${index}`}>
            {showDateDivider && <div className="date-divider"><span>{message.date}</span></div>}
            <div className={`message${isOwn ? ' own' : ''}`}>
              <div className={`msg-avatar ${participant.role}`}>{participant.initials}</div>
              <div className="msg-content">
                <div className="msg-sender">
                  {!isOwn ? (
                    <>
                      <span>{participant.name}</span>
                      <span className={`role-tag ${participant.role}`}>{capitalize(participant.role)}</span>
                    </>
                  ) : (
                    <span>Tú</span>
                  )}
                </div>
                <div className="msg-bubble">
                  {message.text}
                  {attachment && (
                    attachment.type === 'image' && attachment.preview ? (
                      <div className="msg-image-preview">
                        <img src={attachment.preview} alt={attachment.name} loading="lazy" />
                      </div>
                    ) : (
                      <div className="msg-attachment">
                        <div className={`msg-attachment-icon ${attachment.type}`}>
                          {CHAT_FILE_ICONS[attachment.type] ?? '📄'}
                        </div>
                        <div className="msg-attachment-info">
                          <div className="msg-attachment-name">{attachment.name}</div>
                          <div className="msg-attachment-meta">
                            <span>{attachment.size}</span>
                            <span>•</span>
                            <span>{attachment.type.toUpperCase()}</span>
                          </div>
                        </div>
                      </div>
                    )
                  )}
                </div>
                <div className="msg-time">
                  <span>{message.time}</span>
                  {isOwn && <span className="read-status">✓✓</span>}
                </div>
              </div>
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}
