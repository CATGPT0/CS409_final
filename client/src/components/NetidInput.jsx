import { useId, useState } from 'react';

export const NETID_RE = /^[a-z][a-z0-9._-]{0,31}$/;

/** 'JDoe2@illinois.edu ' → 'jdoe2' */
export function cleanNetid(raw) {
  return raw.trim().toLowerCase().replace(/@illinois\.edu$/, '');
}

/**
 * Chip input for group members' NetIDs. Enter, comma, space or Tab adds a chip;
 * Backspace in the empty input removes the last one. Pasting a list works too.
 */
export default function NetidInput({ value, onChange, max, selfNetid, disabled = false }) {
  const id = useId();
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const add = (raw) => {
    const parts = raw.split(/[\s,;]+/).map(cleanNetid).filter(Boolean);
    if (!parts.length) return true;
    const next = [...value];
    for (const netid of parts) {
      if (!NETID_RE.test(netid)) {
        setError(`“${netid}” isn’t a NetID. Use the part before @illinois.edu, like jdoe2.`);
        return false;
      }
      if (netid === selfNetid) {
        setError('You’re already in the booking. Add your group members’ NetIDs.');
        return false;
      }
      if (next.includes(netid)) continue;
      if (next.length >= max) {
        setError(`This room fits ${max + 1} people, so you can invite up to ${max}.`);
        break;
      }
      next.push(netid);
    }
    onChange(next);
    setText('');
    return true;
  };

  const onKeyDown = (e) => {
    if (['Enter', ',', ' ', ';'].includes(e.key) || (e.key === 'Tab' && text.trim())) {
      if (!text.trim()) {
        if (e.key === 'Enter') e.preventDefault();
        return;
      }
      e.preventDefault();
      add(text);
    } else if (e.key === 'Backspace' && !text && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  const remove = (netid) => {
    onChange(value.filter((n) => n !== netid));
    setError('');
  };

  return (
    <div className="field">
      <label htmlFor={id}>Invite group members (optional)</label>
      <div className={`chip-input${error ? ' invalid' : ''}${disabled ? ' disabled' : ''}`}>
        {value.map((netid) => (
          <span key={netid} className="chip removable">
            {netid}
            <button type="button" onClick={() => remove(netid)} aria-label={`Remove ${netid}`} disabled={disabled}>
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          value={text}
          disabled={disabled || value.length >= max}
          placeholder={value.length >= max ? 'Room is full' : value.length ? 'Add another NetID' : 'NetID, e.g. jdoe2'}
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError('');
          }}
          onKeyDown={onKeyDown}
          onBlur={() => text.trim() && add(text)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text');
            if (/[\s,;]/.test(pasted.trim())) {
              e.preventDefault();
              add(pasted);
            }
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-help`}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
      </div>
      <div id={`${id}-help`} className={error ? 'field-error' : 'hint'} role={error ? 'alert' : undefined}>
        {error || `Press Enter after each NetID. Members see the booking and can check in. Up to ${max}.`}
      </div>
    </div>
  );
}
