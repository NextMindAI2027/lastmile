import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type FocusEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type TextareaHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import {
  getAddressAbbreviationSuggestions,
  hasAddressTokenSeparator,
  replaceFirstTokenWithAbbreviation,
} from '../../features/address/utils/addressAbbreviations';
import './address-abbreviation-input.css';

type FieldElement = HTMLInputElement | HTMLTextAreaElement;

type SuggestionRect = {
  top: number;
  bottom: number;
  left: number;
  width: number;
};

type AddressAbbreviationOptions<T extends FieldElement> = {
  value: string;
  onChange?: (event: ChangeEvent<T>) => void;
  onFocus?: (event: FocusEvent<T>) => void;
  onBlur?: (event: FocusEvent<T>) => void;
  onKeyDown?: (event: KeyboardEvent<T>) => void;
};

function canShowSuggestionsFor(value: string): boolean {
  return Boolean(value.trim()) && !hasAddressTokenSeparator(value) && getAddressAbbreviationSuggestions(value).length > 0;
}

function useAddressAbbreviationSuggestions<T extends FieldElement>({
  value,
  onChange,
  onFocus,
  onBlur,
  onKeyDown,
}: AddressAbbreviationOptions<T>) {
  const fieldRef = useRef<T>(null);
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [rect, setRect] = useState<SuggestionRect | null>(null);
  const suggestions = useMemo(() => getAddressAbbreviationSuggestions(value), [value]);
  const showSuggestions = open && !hasAddressTokenSeparator(value) && suggestions.length > 0 && rect !== null;

  const measureField = () => {
    const field = fieldRef.current;
    if (!field) return;
    const nextRect = field.getBoundingClientRect();
    setRect({
      top: nextRect.top,
      bottom: nextRect.bottom,
      left: nextRect.left,
      width: nextRect.width,
    });
  };

  useEffect(() => {
    if (!showSuggestions) return;
    const updateRect = () => measureField();
    updateRect();
    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, true);
    return () => {
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect, true);
    };
  }, [showSuggestions]);

  const handleChange = (event: ChangeEvent<T>) => {
    onChange?.(event);
    const nextValue = event.target.value;
    setActiveIndex(-1);
    if (canShowSuggestionsFor(nextValue)) {
      measureField();
      setOpen(true);
      return;
    }
    setOpen(false);
  };

  const selectSuggestion = (abbr: string) => {
    const field = fieldRef.current;
    if (!field) return;
    const currentValue = field.value;
    const { value: nextValue, cursor } = replaceFirstTokenWithAbbreviation(currentValue, abbr);
    setOpen(false);
    setActiveIndex(-1);
    const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const valueSetter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
    valueSetter?.call(field, nextValue);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    window.requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(cursor, cursor);
    });
  };

  const handleFocus = (event: FocusEvent<T>) => {
    onFocus?.(event);
    measureField();
    setOpen(canShowSuggestionsFor(value));
  };

  const handleBlur = (event: FocusEvent<T>) => {
    onBlur?.(event);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: KeyboardEvent<T>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || !showSuggestions) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex(index => (index + 1) % suggestions.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex(index => (index <= 0 ? suggestions.length - 1 : index - 1));
      return;
    }
    if (event.key === 'Enter' && activeIndex >= 0 && activeIndex < suggestions.length) {
      event.preventDefault();
      selectSuggestion(suggestions[activeIndex].abbr);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const fieldProps = {
    ref: fieldRef,
    value,
    onChange: handleChange,
    onFocus: handleFocus,
    onBlur: handleBlur,
    onKeyDown: handleKeyDown,
    role: 'combobox' as const,
    'aria-autocomplete': 'list' as const,
    'aria-expanded': showSuggestions,
    'aria-controls': showSuggestions ? listboxId : undefined,
    'aria-activedescendant': showSuggestions && activeIndex >= 0
      ? `${listboxId}-opt-${suggestions[activeIndex]?.abbr}`
      : undefined,
  };

  let suggestionsStyle: CSSProperties | undefined;
  if (showSuggestions && rect) {
    const gap = 6;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const spaceBelow = viewportHeight - rect.bottom - gap - 8;
    const spaceAbove = rect.top - gap - 8;
    const openAbove = spaceBelow < 160 && spaceAbove > spaceBelow;
    const width = Math.max(180, Math.min(rect.width, viewportWidth - 16));
    const left = Math.max(8, Math.min(rect.left, viewportWidth - width - 8));
    const maxHeight = Math.min(260, Math.max(120, openAbove ? spaceAbove : spaceBelow));
    suggestionsStyle = {
      left,
      width,
      maxHeight,
      ...(openAbove ? { bottom: viewportHeight - rect.top + gap } : { top: rect.bottom + gap }),
    };
  }

  const suggestionsElement = showSuggestions && suggestionsStyle
    ? createPortal(
        <ul
          id={listboxId}
          className="address-abbr-suggestions"
          role="listbox"
          aria-label="Tipos de vía"
          style={suggestionsStyle}
        >
          {suggestions.map((item, index) => (
            <li key={item.abbr} role="presentation">
              <button
                id={`${listboxId}-opt-${item.abbr}`}
                type="button"
                role="option"
                aria-selected={activeIndex === index}
                className={`address-abbr-option${activeIndex === index ? ' is-active' : ''}`}
                onMouseDown={event => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectSuggestion(item.abbr)}
              >
                <span className="address-abbr-option-abbr">{item.abbr}</span>
                <span className="address-abbr-option-name">{item.name}</span>
              </button>
            </li>
          ))}
        </ul>,
        document.body,
      )
    : null;

  return { fieldProps, suggestionsElement };
}

type AddressAbbreviationInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string;
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
};

export default function AddressAbbreviationInput({
  value,
  onChange,
  onFocus,
  onBlur,
  onKeyDown,
  ...rest
}: AddressAbbreviationInputProps) {
  const { fieldProps, suggestionsElement } = useAddressAbbreviationSuggestions<HTMLInputElement>({
    value,
    onChange,
    onFocus,
    onBlur,
    onKeyDown,
  });

  return (
    <>
      <input {...rest} {...fieldProps} />
      {suggestionsElement}
    </>
  );
}

type AddressAbbreviationTextareaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  value: string;
  onChange?: (event: ChangeEvent<HTMLTextAreaElement>) => void;
};

export function AddressAbbreviationTextarea({
  value,
  onChange,
  onFocus,
  onBlur,
  onKeyDown,
  ...rest
}: AddressAbbreviationTextareaProps) {
  const { fieldProps, suggestionsElement } = useAddressAbbreviationSuggestions<HTMLTextAreaElement>({
    value,
    onChange,
    onFocus,
    onBlur,
    onKeyDown,
  });

  return (
    <>
      <textarea {...rest} {...fieldProps} />
      {suggestionsElement}
    </>
  );
}
