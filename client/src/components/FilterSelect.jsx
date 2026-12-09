import { useEffect, useRef, useState } from 'react';

/** Select-only combobox for the room filters. Keyboard focus stays on the trigger. */
export default function FilterSelect({ id, label, value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const root = useRef(null);
  const menu = useRef(null);
  const search = useRef({ text: '', at: 0 });
  const selectedIndex = options.findIndex((option) => option.value === value);
  const listId = `${id}-options`;
  const lastIndex = options.length - 1;
  const currentIndex = Math.max(0, Math.min(activeIndex, lastIndex));

  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const list = menu.current;
    const option = list.children[currentIndex];
    if (!option) return;
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [currentIndex, open]);

  function show(index = Math.max(0, selectedIndex)) {
    setActiveIndex(index);
    setOpen(true);
  }

  function choose(index) {
    if (options[index]) onChange(options[index].value);
    setOpen(false);
  }

  function onKeyDown(event) {
    const { key } = event;
    if (key === 'Tab') {
      setOpen(false);
    } else if (key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
    } else if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      if (open) choose(currentIndex);
      else show();
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      const step = key === 'ArrowDown' ? 1 : -1;
      if (open) setActiveIndex(Math.max(0, Math.min(lastIndex, currentIndex + step)));
      else show(selectedIndex < 0 && step < 0 ? lastIndex : undefined);
    } else if (key === 'Home' || key === 'End') {
      event.preventDefault();
      show(key === 'Home' ? 0 : lastIndex);
    } else if (key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const at = Date.now();
      const text = `${at - search.current.at < 500 ? search.current.text : ''}${key.toLowerCase()}`;
      search.current = { text, at };
      const match = options.findIndex((option) => option.label.toLowerCase().startsWith(text));
      if (match >= 0) {
        event.preventDefault();
        show(match);
      }
    }
  }

  return (
    <div className="field" ref={root}>
      <label id={`${id}-label`} htmlFor={id}>{label}</label>
      <div className="filter-select">
        <button
          className="filter-select-trigger"
          id={id}
          type="button"
          role="combobox"
          aria-labelledby={`${id}-label`}
          aria-controls={listId}
          aria-expanded={open}
          aria-activedescendant={open ? `${listId}-${currentIndex}` : undefined}
          onClick={() => open ? setOpen(false) : show()}
          onKeyDown={onKeyDown}
          onBlur={() => setOpen(false)}
        >
          <span>{options[selectedIndex]?.label ?? options[0]?.label}</span>
          <span className="filter-select-arrow" aria-hidden="true" />
        </button>
        <ul
          id={listId}
          className="filter-select-options"
          role="listbox"
          aria-labelledby={`${id}-label`}
          ref={menu}
          hidden={!open}
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((option, index) => (
            <li
              id={`${listId}-${index}`}
              key={option.value}
              role="option"
              aria-selected={index === selectedIndex}
              className={index === currentIndex ? 'is-highlighted' : undefined}
              onClick={() => choose(index)}
            >
              {option.label}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
