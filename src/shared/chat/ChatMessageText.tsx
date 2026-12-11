import './chat-message-text.css';

const LINK_PATTERN = /((?:https?:\/\/|\/app\/)[^\s]+)/g;

type Props = {
  text: string;
  className?: string;
};

export default function ChatMessageText({ text, className }: Props) {
  const parts = text.split(LINK_PATTERN);
  return (
    <div className={['chat-message-text', className].filter(Boolean).join(' ')}>
      {parts.map((part, index) => {
        if (index % 2 === 0) return part;
        const external = part.startsWith('http');
        return (
          <a
            key={`${index}-${part}`}
            className="chat-message-link"
            href={part}
            target={external ? '_blank' : undefined}
            rel={external ? 'noopener noreferrer' : undefined}
          >
            {part}
          </a>
        );
      })}
    </div>
  );
}
