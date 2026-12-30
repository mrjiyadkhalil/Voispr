interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel?: string;
}

export function ToggleSwitch({ checked, onChange, ariaLabel }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className="relative inline-flex h-[24px] w-[42px] shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer"
      style={{
        backgroundColor: checked ? 'var(--toggle-on-bg)' : 'var(--toggle-off-bg)',
      }}
    >
      <span
        className="inline-block h-[18px] w-[18px] rounded-full shadow-sm transition-transform duration-200"
        style={{
          backgroundColor: 'var(--toggle-knob)',
          transform: checked ? 'translateX(21px)' : 'translateX(3px)',
        }}
      />
    </button>
  );
}
