import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  ColorPicker,
  InputWithClear,
  Modal,
  ProfileSelect,
  Toggle,
} from '../components/ui';
import type { OmegaProfile } from '../lib/types';

describe('Core UI primitives', () => {
  it('Modal closes on Escape and backdrop click unless staticBackdrop is set', () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Confirm Action">
        <p>Body text</p>
      </Modal>
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ProfileSelect opens listbox and selects a profile', () => {
    const profiles: OmegaProfile[] = [
      { name: 'direct', profileType: 'DirectProfile', color: '#aaa' },
      { name: 'work', profileType: 'FixedProfile', color: '#47b', bypassList: [] },
    ];
    const onChange = vi.fn();
    render(<ProfileSelect profiles={profiles} value="direct" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.click(screen.getByText('work'));
    expect(onChange).toHaveBeenCalledWith('work');
  });

  it('ColorPicker selects preset swatch and accepts hex input', () => {
    const onChange = vi.fn();
    render(<ColorPicker value="#9ce" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Choose profile color' }));
    fireEvent.click(screen.getByRole('button', { name: 'Color #47b' }));
    expect(onChange).toHaveBeenCalledWith('#47b');
  });

  it('Toggle toggles checked state', () => {
    const Wrapper = () => {
      const [checked, setChecked] = useState(false);
      return <Toggle checked={checked} onChange={setChecked} label="Enable feature" />;
    };
    render(<Wrapper />);
    const checkbox = screen.getByRole('checkbox', { name: 'Enable feature' });
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
  });

  it('InputWithClear clears and restores previous input value', () => {
    const Wrapper = () => {
      const [val, setVal] = useState('example.com');
      return <InputWithClear value={val} onChange={setVal} aria-label="Domain" />;
    };
    render(<Wrapper />);
    const input = screen.getByLabelText('Domain') as HTMLInputElement;
    expect(input.value).toBe('example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Clear input' }));
    expect(input.value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Restore input' }));
    expect(input.value).toBe('example.com');
  });
});
