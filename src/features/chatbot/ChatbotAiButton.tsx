import HelpIcon from './HelpIcon';

type Props = {
  onClick: () => void;
  ariaLabel: string;
  title?: string;
  count?: number;
  className?: string;
};

export default function ChatbotAiButton({
  onClick,
  ariaLabel,
  title,
  count,
  className,
}: Props) {
  return (
    <button
      type="button"
      className={`chatbot-ai-btn${className ? ` ${className}` : ''}`}
      onClick={onClick}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
    >
      <span className="chatbot-ai-btn-mark"><HelpIcon /></span>
      {typeof count === 'number' && count > 0 && (
        <span className="chatbot-ai-btn-count">{count}</span>
      )}
    </button>
  );
}
