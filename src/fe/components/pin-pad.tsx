'use client';

import { useEffect, useState } from 'react';

/**
 * 4 PIN boxes + a large on-screen numeric keypad (S-01 cách 2, S-02). Calls onComplete when the
 * 4th digit is typed. A physical keyboard works too.
 */
export function PinPad({
  onComplete,
  disabled,
  resetSignal,
  label = 'Nhập PIN 4 số',
}: {
  onComplete: (pin: string) => void;
  disabled?: boolean;
  /** Change this value to clear the boxes (e.g. after a wrong PIN). */
  resetSignal?: unknown;
  label?: string;
}) {
  const [pin, setPin] = useState('');

  useEffect(() => setPin(''), [resetSignal]);

  const press = (d: string) => {
    if (disabled || pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    if (next.length === 4) onComplete(next);
  };
  const back = () => !disabled && setPin((p) => p.slice(0, -1));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="pinpad">
      <p className="pinpad-label" id="pin-label">
        {label}
      </p>
      <div className="pin-boxes" aria-labelledby="pin-label" aria-live="polite">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`pin-box ${i < pin.length ? 'filled' : ''}`}
            aria-label={i < pin.length ? 'đã nhập' : 'trống'}
          >
            {i < pin.length ? '●' : ''}
          </span>
        ))}
      </div>
      <div className="keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            className="key"
            onClick={() => press(d)}
            disabled={disabled}
          >
            {d}
          </button>
        ))}
        <span />
        <button type="button" className="key" onClick={() => press('0')} disabled={disabled}>
          0
        </button>
        <button
          type="button"
          className="key key-back"
          onClick={back}
          disabled={disabled}
          aria-label="Xóa số cuối"
        >
          ⌫
        </button>
      </div>
    </div>
  );
}
