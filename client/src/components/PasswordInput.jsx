import { useState } from 'react';

/** Password input with a Show/Hide toggle. Other props go to the <input>. */
export default function PasswordInput({ id, ...props }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="input-affix">
      <input id={id} type={shown ? 'text' : 'password'} {...props} />
      <button
        type="button"
        className="affix-btn"
        onClick={() => setShown((v) => !v)}
        aria-label={shown ? 'Hide password' : 'Show password'}
        aria-controls={id}
      >
        {shown ? 'Hide' : 'Show'}
      </button>
    </div>
  );
}
