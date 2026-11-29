import React, { useState, useEffect, useRef, startTransition } from 'react';
import { Search, X } from 'lucide-react';

interface LibrarySearchInputProps {
  value: string;
  onCommit: (query: string) => void;
  placeholder?: string;
  debounceMs?: number;
}

export const LibrarySearchInput = React.memo(function LibrarySearchInput({
  value,
  onCommit,
  placeholder = 'Search by name, artist, album, creator...',
  debounceMs = 180,
}: LibrarySearchInputProps) {
  const [localValue, setLocalValue] = useState(value);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCommittedRef = useRef(value);
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  // Sync only when `value` changes externally (e.g., clicking artist/track in player bar)
  useEffect(() => {
    if (value !== lastCommittedRef.current) {
      lastCommittedRef.current = value;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setLocalValue(value);
    }
  }, [value]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const commitValue = (nextValue: string) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (nextValue === lastCommittedRef.current) return;
    lastCommittedRef.current = nextValue;
    startTransition(() => {
      onCommitRef.current(nextValue);
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextValue = e.target.value;
    setLocalValue(nextValue);

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    if (nextValue === '') {
      // Clearing via backspace to empty commits promptly without long wait
      timerRef.current = setTimeout(() => {
        commitValue('');
      }, 90);
    } else {
      timerRef.current = setTimeout(() => {
        commitValue(nextValue);
      }, debounceMs);
    }
  };

  const handleClear = () => {
    setLocalValue('');
    commitValue('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      commitValue(localValue);
    } else if (e.key === 'Escape' && localValue) {
      e.preventDefault();
      handleClear();
    }
  };

  return (
    <div className="relative">
      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-brand-muted pointer-events-none" />
      <input
        type="text"
        placeholder={placeholder}
        value={localValue}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        aria-label="Search library"
        className="w-full bg-brand-card border border-brand-border rounded-xl py-2 pl-9 pr-9 focus:border-brand-accent outline-none transition-colors text-sm"
      />
      {localValue && (
        <button
          type="button"
          onClick={handleClear}
          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-brand-muted hover:text-brand-text rounded-full hover:bg-brand-bg transition-colors cursor-pointer"
          title="Clear search"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
});
