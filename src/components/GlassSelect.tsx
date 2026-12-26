import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface GlassSelectOption {
  value: string;
  label: string;
  meta?: string;
  disabled?: boolean;
}

export interface GlassSelectProps {
  options: readonly GlassSelectOption[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  placeholder?: string;
  header?: string;
  align?: 'left' | 'right';
  placement?: 'down' | 'up';
  fullWidth?: boolean;
  disabled?: boolean;
  id?: string;
  className?: string;
  triggerClassName?: string;
  monoValue?: boolean;
}

function findNextEnabledIndex(
  options: readonly GlassSelectOption[],
  startIndex: number,
  direction: 1 | -1
): number {
  const len = options.length;
  if (len === 0) return -1;
  for (let step = 0; step < len; step++) {
    const idx = (startIndex + direction * step + len) % len;
    if (!options[idx]?.disabled) return idx;
  }
  return -1;
}

function findFirstEnabledIndex(options: readonly GlassSelectOption[]): number {
  return options.findIndex((o) => !o.disabled);
}

function findLastEnabledIndex(options: readonly GlassSelectOption[]): number {
  for (let i = options.length - 1; i >= 0; i--) {
    if (!options[i].disabled) return i;
  }
  return -1;
}

export function GlassSelect({
  options,
  value,
  onChange,
  ariaLabel,
  ariaLabelledBy,
  placeholder = 'Select option',
  header,
  align = 'left',
  placement = 'down',
  fullWidth = false,
  disabled = false,
  id,
  className,
  triggerClassName,
  monoValue = false,
}: GlassSelectProps) {
  const generatedId = useId();
  const triggerId = id ?? `bts-select-${generatedId}`;
  const listboxId = `${triggerId}-listbox`;

  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectedIndex = useMemo(
    () => options.findIndex((opt) => opt.value === value),
    [options, value]
  );
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  const closeMenu = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    setFocusedIndex(-1);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  const openMenuAt = useCallback(
    (index: number) => {
      if (disabled || options.length === 0) return;
      const targetIdx =
        index >= 0 && index < options.length && !options[index]?.disabled
          ? index
          : findFirstEnabledIndex(options);
      if (targetIdx < 0) return;
      setFocusedIndex(targetIdx);
      setOpen(true);
    },
    [disabled, options]
  );

  // Move real DOM focus to the active option when menu opens or focusedIndex changes
  useEffect(() => {
    if (!open || focusedIndex < 0) return;
    const el = optionRefs.current[focusedIndex];
    if (el) {
      el.focus();
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [open, focusedIndex]);

  // Close on click outside without hijacking focus
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        closeMenu(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open, closeMenu]);

  const commitSelection = useCallback(
    (opt: GlassSelectOption) => {
      if (opt.disabled) return;
      onChange(opt.value);
      closeMenu(true);
    },
    [onChange, closeMenu]
  );

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        if (selectedIndex >= 0) {
          openMenuAt(selectedIndex);
        } else {
          openMenuAt(findFirstEnabledIndex(options));
        }
        break;
      }
      case 'ArrowUp': {
        event.preventDefault();
        if (selectedIndex >= 0) {
          openMenuAt(selectedIndex);
        } else {
          openMenuAt(findLastEnabledIndex(options));
        }
        break;
      }
      case 'Home': {
        event.preventDefault();
        openMenuAt(findFirstEnabledIndex(options));
        break;
      }
      case 'End': {
        event.preventDefault();
        openMenuAt(findLastEnabledIndex(options));
        break;
      }
      case 'Enter':
      case ' ': {
        event.preventDefault();
        if (open) {
          closeMenu(true);
        } else {
          openMenuAt(selectedIndex >= 0 ? selectedIndex : findFirstEnabledIndex(options));
        }
        break;
      }
      case 'Escape': {
        if (open) {
          event.preventDefault();
          event.stopPropagation();
          closeMenu(true);
        }
        break;
      }
      default:
        break;
    }
  };

  const handleListboxKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        const base = focusedIndex >= 0 ? focusedIndex + 1 : 0;
        const next = findNextEnabledIndex(options, base, 1);
        if (next >= 0) setFocusedIndex(next);
        break;
      }
      case 'ArrowUp': {
        event.preventDefault();
        const base = focusedIndex >= 0 ? focusedIndex - 1 : options.length - 1;
        const prev = findNextEnabledIndex(options, base, -1);
        if (prev >= 0) setFocusedIndex(prev);
        break;
      }
      case 'Home': {
        event.preventDefault();
        const first = findFirstEnabledIndex(options);
        if (first >= 0) setFocusedIndex(first);
        break;
      }
      case 'End': {
        event.preventDefault();
        const last = findLastEnabledIndex(options);
        if (last >= 0) setFocusedIndex(last);
        break;
      }
      case 'Enter':
      case ' ': {
        event.preventDefault();
        const opt = focusedIndex >= 0 ? options[focusedIndex] : undefined;
        if (opt && !opt.disabled) {
          commitSelection(opt);
        }
        break;
      }
      case 'Escape': {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        break;
      }
      case 'Tab': {
        closeMenu(false);
        break;
      }
      default: {
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          const needle = event.key.toLowerCase();
          const start = focusedIndex >= 0 ? focusedIndex + 1 : 0;
          for (let offset = 0; offset < options.length; offset++) {
            const idx = (start + offset) % options.length;
            const opt = options[idx];
            if (!opt.disabled && opt.label.toLowerCase().startsWith(needle)) {
              setFocusedIndex(idx);
              break;
            }
          }
        }
        break;
      }
    }
  };

  const wrapClasses = [
    'bts-popover-wrap',
    fullWidth ? 'is-full' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const menuClasses = [
    'bts-popover-menu',
    align === 'right' ? 'is-right' : '',
    placement === 'up' ? 'is-up' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const triggerClasses = ['bts-popover-trigger', triggerClassName ?? '']
    .filter(Boolean)
    .join(' ');

  return (
    <div ref={wrapRef} className={wrapClasses}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        className={triggerClasses}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        onClick={() => {
          if (open) {
            closeMenu(false);
          } else {
            openMenuAt(selectedIndex >= 0 ? selectedIndex : findFirstEnabledIndex(options));
          }
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span
          className={`bts-truncate${monoValue ? ' bts-mono' : ''}`}
          style={!selectedOption ? { color: 'var(--bts-ink-subtle)' } : undefined}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown size={14} className="bts-popover-chevron" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className={menuClasses}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          onKeyDown={handleListboxKeyDown}
        >
          {header && <div className="bts-popover-header">{header}</div>}
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isFocused = idx === focusedIndex;
            const itemClasses = [
              'bts-popover-item',
              isSelected ? 'is-selected' : '',
              isFocused ? 'is-focused' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <button
                key={opt.value}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                tabIndex={isFocused ? 0 : -1}
                disabled={opt.disabled}
                aria-selected={isSelected}
                className={itemClasses}
                onMouseEnter={() => {
                  if (!opt.disabled) setFocusedIndex(idx);
                }}
                onClick={() => commitSelection(opt)}
              >
                <span style={{ minWidth: 0, flex: '1 1 auto' }}>
                  <span
                    className={`bts-truncate${monoValue ? ' bts-mono' : ''}`}
                    style={{ display: 'block' }}
                  >
                    {opt.label}
                  </span>
                  {opt.meta && <small className="bts-truncate">{opt.meta}</small>}
                </span>
                {isSelected && <Check size={14} style={{ flexShrink: 0 }} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default GlassSelect;
