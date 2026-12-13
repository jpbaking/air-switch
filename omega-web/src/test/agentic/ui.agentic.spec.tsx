/**
 * Agent tests for omega-web/src/components/ui/* (Button, Card, ColorPicker,
 * index, InputWithClear, Modal, ProfileIcon, ProfileSelect, SidebarLayout,
 * Toast, Toggle). Main code is correct by definition: quirky behavior is
 * asserted as-is and noted in agentic-test-plan.md.
 */
import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import * as uiIndex from '../../components/ui';
import {
  Button,
  Card,
  ColorPicker,
  InputWithClear,
  Modal,
  ProfileIcon,
  ProfileSelect,
  SidebarLayout,
  Toast,
  Toggle,
  getProfileIconComponent,
} from '../../components/ui';
import type { OmegaProfile } from '../../lib/types';

const workProfile: OmegaProfile = {
  name: 'work',
  profileType: 'FixedProfile',
  color: '#47b',
  bypassList: [],
};
const directProfile: OmegaProfile = { name: 'direct', profileType: 'DirectProfile' };
const optionsWithWork: Record<string, OmegaProfile> = { '+work': workProfile };

describe('ui index re-exports', () => {
  it('re-exports every UI component and helper', () => {
    expect(uiIndex.Button).toBe(Button);
    expect(uiIndex.Card).toBe(Card);
    expect(uiIndex.Modal).toBe(Modal);
    expect(uiIndex.Toast).toBe(Toast);
    expect(uiIndex.Toggle).toBe(Toggle);
    expect(uiIndex.ProfileIcon).toBe(ProfileIcon);
    expect(uiIndex.ProfileSelect).toBe(ProfileSelect);
    expect(uiIndex.ColorPicker).toBe(ColorPicker);
    expect(uiIndex.InputWithClear).toBe(InputWithClear);
    expect(uiIndex.SidebarLayout).toBe(SidebarLayout);
    expect(uiIndex.getProfileIconComponent).toBe(getProfileIconComponent);
  });
});

describe('Button', () => {
  it('renders a default button with type="button" and only the base class', () => {
    render(<Button>Save</Button>);
    const btn = screen.getByRole('button', { name: 'Save' });
    expect(btn).toHaveAttribute('type', 'button');
    expect(btn.className).toBe('as-btn');
  });

  it('composes variant, size, iconOnly, block and custom className', () => {
    render(
      <Button variant="primary" size="lg" iconOnly block className="extra">
        Go
      </Button>
    );
    expect(screen.getByRole('button', { name: 'Go' }).className).toBe(
      'as-btn as-btn-primary as-btn-lg as-btn-icon as-btn-block extra'
    );
  });

  it('omits variant/size classes for the defaults', () => {
    render(
      <Button variant="default" size="md" className="x">
        Go
      </Button>
    );
    expect(screen.getByRole('button', { name: 'Go' }).className).toBe('as-btn x');
  });

  it('supports every variant class', () => {
    const variants = ['primary', 'success', 'danger', 'danger-ghost', 'ghost'] as const;
    for (const variant of variants) {
      const { unmount } = render(<Button variant={variant}>v</Button>);
      expect(screen.getByRole('button', { name: 'v' })).toHaveClass(`as-btn-${variant}`);
      unmount();
    }
  });

  it('supports sm size class', () => {
    render(
      <Button size="sm">
        s
      </Button>
    );
    expect(screen.getByRole('button', { name: 's' })).toHaveClass('as-btn-sm');
  });

  it('forwards click handlers and a custom type', () => {
    const onClick = vi.fn();
    render(
      <Button type="submit" onClick={onClick}>
        Send
      </Button>
    );
    const btn = screen.getByRole('button', { name: 'Send' });
    expect(btn).toHaveAttribute('type', 'submit');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders disabled buttons as disabled', () => {
    render(
      <Button disabled>
        Nope
      </Button>
    );
    expect(screen.getByRole('button', { name: 'Nope' })).toBeDisabled();
  });
});

describe('Card', () => {
  it('renders header with title, description and headerRight when provided', () => {
    render(
      <Card title="T" description="D" headerRight={<button>R</button>} className="spaced">
        body
      </Card>
    );
    const section = screen.getByText('body').closest('section');
    expect(section).toHaveClass('as-card', 'spaced');
    expect(screen.getByRole('heading', { name: 'T' })).toBeInTheDocument();
    expect(screen.getByText('D')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'R' })).toBeInTheDocument();
  });

  it('omits the header entirely when title, description and headerRight are absent', () => {
    const { container } = render(<Card>only body</Card>);
    expect(container.querySelector('.as-card-header')).toBeNull();
    expect(container.querySelector('section')?.className).toBe('as-card');
    expect(screen.getByText('only body')).toBeInTheDocument();
  });

  it('renders a header with only a title', () => {
    const { container } = render(<Card title="Solo">b</Card>);
    expect(container.querySelector('.as-card-header')).not.toBeNull();
    expect(container.querySelector('.as-card-description')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Solo' })).toBeInTheDocument();
  });

  it('renders a header with only a description and only headerRight', () => {
    const { container, unmount } = render(
      <Card description="Desc only">
        b
      </Card>
    );
    expect(screen.getByText('Desc only')).toBeInTheDocument();
    expect(container.querySelector('.as-card-title')).toBeNull();
    unmount();

    render(
      <Card headerRight={<span>Right</span>}>
        b
      </Card>
    );
    expect(screen.getByText('Right')).toBeInTheDocument();
    expect(screen.queryByRole('heading')).toBeNull();
  });
});

describe('ColorPicker', () => {
  it('shows the current color on the swatch and opens the popover on click', () => {
    render(<ColorPicker value="#9ce" onChange={vi.fn()} />);
    const trigger = screen.getByRole('button', { name: 'Choose profile color' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('dialog', { name: 'Choose profile color' })).toBeInTheDocument();
  });

  it('falls back to #9ce for an empty value', () => {
    render(<ColorPicker value="" onChange={vi.fn()} />);
    const fill = document.querySelector('.as-color-swatch-fill') as HTMLElement;
    // jsdom normalizes the inline color to rgb().
    expect(fill.style.backgroundColor).toBe('rgb(153, 204, 238)');
    fireEvent.click(screen.getByRole('button', { name: 'Choose profile color' }));
    const native = screen.getByLabelText('Custom color picker') as HTMLInputElement;
    expect(native.value).toBe('#99ccee');
  });

  it('renders the default palette and marks the matching color selected (3-digit hex normalized)', () => {
    render(<ColorPicker value="#aabbcc" onChange={vi.fn()} palette={['#abc', '#47b']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose profile color' }));
    const selectedChip = screen.getByRole('button', { name: 'Color #abc' });
    expect(selectedChip).toHaveClass('is-selected');
    expect(screen.getByRole('button', { name: 'Color #47b' })).not.toHaveClass('is-selected');
    expect(screen.getAllByRole('button', { name: /^Color / })).toHaveLength(2);
  });

  it('selects a preset color, reports it and closes the popover', () => {
    const onChange = vi.fn();
    render(<ColorPicker value="#9ce" onChange={onChange} palette={['#47b']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose profile color' }));
    fireEvent.click(screen.getByRole('button', { name: 'Color #47b' }));
    expect(onChange).toHaveBeenCalledWith('#47b');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('marks the fallback color #0e7490 selected for unparseable values', () => {
    render(<ColorPicker value="not-a-color" onChange={vi.fn()} palette={['#0e7490']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose profile color' }));
    expect(screen.getByRole('button', { name: 'Color #0e7490' })).toHaveClass('is-selected');
  });

  it('updates draft and reports changes from the native color input', () => {
    const onChange = vi.fn();
    render(<ColorPicker value="#9ce" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose profile color' }));
    const native = screen.getByLabelText('Custom color picker') as HTMLInputElement;
    fireEvent.change(native, { target: { value: '#123456' } });
    expect(onChange).toHaveBeenCalledWith('#123456');
    expect(native.value).toBe('#123456');
  });

  it('accepts only well-formed hex values from the text input (trimmed)', () => {
    const onChange = vi.fn();
    render(<ColorPicker value="#9ce" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose profile color' }));
    const text = screen.getByLabelText('Hex color value') as HTMLInputElement;

    fireEvent.change(text, { target: { value: ' #f00 ' } });
    expect(text.value).toBe(' #f00 ');
    expect(onChange).toHaveBeenCalledWith('#f00');

    fireEvent.change(text, { target: { value: 'bad' } });
    expect(text.value).toBe('bad');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('closes on outside mousedown, on Escape, and toggles from the trigger', () => {
    render(<ColorPicker value="#9ce" onChange={vi.fn()} />);
    const trigger = screen.getByRole('button', { name: 'Choose profile color' });

    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(trigger);
    fireEvent.mouseDown(trigger); // inside the picker root: stays open
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(trigger);
    fireEvent.click(trigger);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('syncs the draft when the value prop changes', () => {
    const { rerender } = render(<ColorPicker value="#9ce" onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose profile color' }));
    const native = screen.getByLabelText('Custom color picker') as HTMLInputElement;
    expect(native.value).toBe('#99ccee');

    rerender(<ColorPicker value="#d63" onChange={vi.fn()} />);
    expect(native.value).toBe('#dd6633');
  });

  it('honors a custom ariaLabel', () => {
    render(<ColorPicker value="#9ce" onChange={vi.fn()} ariaLabel="Pick hue" />);
    expect(screen.getByRole('button', { name: 'Pick hue' })).toBeInTheDocument();
  });
});

describe('InputWithClear', () => {
  it('clears a non-empty value and restores the previous one', () => {
    function Wrapper() {
      const [val, setVal] = useState('example.com');
      return <InputWithClear value={val} onChange={setVal} aria-label="Domain" />;
    }
    render(<Wrapper />);
    const input = screen.getByLabelText('Domain') as HTMLInputElement;
    expect(input.value).toBe('example.com');

    fireEvent.click(screen.getByRole('button', { name: 'Clear input' }));
    expect(input.value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'Restore input' }));
    expect(input.value).toBe('example.com');
  });

  it('hides the button when empty with no previous value', () => {
    render(<InputWithClear value="" onChange={vi.fn()} aria-label="Empty" />);
    expect(screen.queryByRole('button', { name: 'Clear input' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Restore input' })).toBeNull();
  });

  it('drops the previous value when new text is typed', () => {
    function Wrapper() {
      const [val, setVal] = useState('old');
      return <InputWithClear value={val} onChange={setVal} aria-label="Field" />;
    }
    render(<Wrapper />);
    const input = screen.getByLabelText('Field') as HTMLInputElement;

    // Clear once so there is a restorable previous value...
    fireEvent.click(screen.getByRole('button', { name: 'Clear input' }));
    expect(screen.getByRole('button', { name: 'Restore input' })).toBeInTheDocument();

    // ...then type: the previous value must be dropped...
    fireEvent.change(input, { target: { value: 'new' } });
    expect(input.value).toBe('new');

    // ...so ending up empty again leaves nothing to restore.
    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');
    expect(screen.queryByRole('button', { name: 'Clear input' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Restore input' })).toBeNull();
  });

  it('keeps the previous value when an empty string is typed', () => {
    function Wrapper() {
      const [val, setVal] = useState('old');
      return <InputWithClear value={val} onChange={setVal} aria-label="Field" />;
    }
    render(<Wrapper />);
    const input = screen.getByLabelText('Field') as HTMLInputElement;

    fireEvent.click(screen.getByRole('button', { name: 'Clear input' }));
    expect(input.value).toBe('');
    expect(screen.getByRole('button', { name: 'Restore input' })).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '' } });
    expect(screen.getByRole('button', { name: 'Restore input' })).toBeInTheDocument();
  });

  it('applies invalid and custom classes', () => {
    render(
      <InputWithClear value="x" onChange={vi.fn()} invalid className="custom" placeholder="ph" />
    );
    const input = screen.getByPlaceholderText('ph');
    expect(input).toHaveClass('as-input', 'is-invalid', 'custom');
  });

  it('does not mark valid inputs as invalid', () => {
    render(<InputWithClear value="x" onChange={vi.fn()} placeholder="ph" />);
    expect(screen.getByPlaceholderText('ph')).not.toHaveClass('is-invalid');
  });
});

describe('Modal', () => {
  it('renders nothing when closed', () => {
    const { container } = render(
      <Modal open={false} onClose={vi.fn()} title="T">
        x
      </Modal>
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows a dialog labeled with the string title and a close button', () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Confirm Action">
        <p>Body text</p>
      </Modal>
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-label', 'Confirm Action');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Body text')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('omits aria-label when the title is not a string', () => {
    render(
      <Modal open onClose={vi.fn()} title={<span>Rich</span>}>
        x
      </Modal>
    );
    expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-label');
  });

  it('applies size classes sm, lg and none for md', () => {
    const { container: smContainer, unmount } = render(
      <Modal open onClose={vi.fn()} title="T" size="sm">
        x
      </Modal>
    );
    expect(smContainer.querySelector('.as-modal')).toHaveClass('as-modal-sm');
    unmount();

    const { container: lgContainer, unmount: unmountLg } = render(
      <Modal open onClose={vi.fn()} title="T" size="lg">
        x
      </Modal>
    );
    expect(lgContainer.querySelector('.as-modal')).toHaveClass('as-modal-lg');
    unmountLg();

    const { container: mdContainer } = render(
      <Modal open onClose={vi.fn()} title="T" size="md">
        x
      </Modal>
    );
    expect(mdContainer.querySelector('.as-modal')?.className).toBe('as-modal');
  });

  it('renders a footer only when provided', () => {
    const { unmount } = render(
      <Modal open onClose={vi.fn()} title="T" footer={<span>Foot</span>}>
        x
      </Modal>
    );
    expect(screen.getByText('Foot')).toBeInTheDocument();
    unmount();

    const { container } = render(
      <Modal open onClose={vi.fn()} title="T">
        x
      </Modal>
    );
    expect(container.querySelector('.as-modal-footer')).toBeNull();
  });

  it('closes on Escape and on backdrop mousedown', () => {
    const onClose = vi.fn();
    const { container } = render(
      <Modal open onClose={onClose} title="T">
        x
      </Modal>
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    const backdrop = container.querySelector('.as-modal-backdrop') as HTMLElement;
    fireEvent.mouseDown(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('does not close when mousedown happens inside the dialog', () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="T">
        <p>inner</p>
      </Modal>
    );
    fireEvent.mouseDown(screen.getByText('inner'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('staticBackdrop removes the close button and ignores Escape and backdrop clicks', () => {
    const onClose = vi.fn();
    const { container } = render(
      <Modal open onClose={onClose} title="T" staticBackdrop>
        x
      </Modal>
    );
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();

    fireEvent.keyDown(window, { key: 'Escape' });
    const backdrop = container.querySelector('.as-modal-backdrop') as HTMLElement;
    fireEvent.mouseDown(backdrop);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('getProfileIconComponent', () => {
  const cases: Array<[OmegaProfile['profileType'] | undefined, string]> = [
    ['DirectProfile', 'lucide-arrow-left-right'],
    ['SystemProfile', 'lucide-power'],
    ['AutoDetectProfile', 'lucide-file-code-2'],
    ['PacProfile', 'lucide-file-code-2'],
    ['FixedProfile', 'lucide-globe'],
    ['VirtualProfile', 'lucide-circle-help'],
    ['SwitchProfile', 'lucide-git-branch'],
    ['RuleListProfile', 'lucide-list-filter'],
    ['AutoProxyRuleListProfile', 'lucide-list-filter'],
    ['SwitchyRuleListProfile', 'lucide-list-filter'],
    [undefined, 'lucide-circle'],
    ['MysteryProfile' as OmegaProfile['profileType'], 'lucide-circle'],
  ];

  it.each(cases)('maps profile type %s to icon %s', (profileType, iconClass) => {
    const Icon = getProfileIconComponent(profileType);
    const { container } = render(<Icon size={15} />);
    expect(container.querySelector('svg')).toHaveClass('lucide', iconClass);
  });
});

describe('ProfileIcon', () => {
  it('renders a circle with no color style when no profile is given', () => {
    const { container } = render(<ProfileIcon />);
    const span = container.querySelector('span.as-profile-icon') as HTMLElement;
    expect(span).toBeInTheDocument();
    expect(span.querySelector('svg')).toHaveClass('lucide-circle');
    expect(span.getAttribute('style')).toBeNull();
    expect(span.className).toBe('as-profile-icon');
  });

  it('uses the profile type icon and resolved color', () => {
    const { container } = render(
      <ProfileIcon profile={workProfile} options={optionsWithWork} />
    );
    const span = container.querySelector('span.as-profile-icon') as HTMLElement;
    expect(span.querySelector('svg')).toHaveClass('lucide-globe');
    expect(span).toHaveStyle({ color: 'rgb(68, 119, 187)' });
  });

  it('lets an explicit color override the profile color', () => {
    const { container } = render(
      <ProfileIcon profile={workProfile} options={optionsWithWork} color="#d63" />
    );
    const span = container.querySelector('span.as-profile-icon') as HTMLElement;
    expect(span).toHaveStyle({ color: 'rgb(221, 102, 51)' });
  });

  it('marks virtual profiles and resolves the target icon and color (own color wins, falls back to target)', () => {
    const virtual: OmegaProfile = {
      name: 'virt',
      profileType: 'VirtualProfile',
      color: '#fa8',
      defaultProfileName: 'work',
    };
    const { container, rerender } = render(
      <ProfileIcon profile={virtual} options={optionsWithWork} />
    );
    const span = container.querySelector('span.as-profile-icon') as HTMLElement;
    expect(span).toHaveClass('is-virtual');
    expect(span.querySelector('svg')).toHaveClass('lucide-globe');
    expect(span).toHaveStyle({ color: 'rgb(255, 170, 136)' });

    const uncoloredVirtual: OmegaProfile = {
      name: 'virt2',
      profileType: 'VirtualProfile',
      defaultProfileName: 'work',
    };
    rerender(<ProfileIcon profile={uncoloredVirtual} options={optionsWithWork} />);
    expect(span).toHaveStyle({ color: 'rgb(68, 119, 187)' });
  });

  it('keeps the virtual icon when no target resolves', () => {
    const virtual: OmegaProfile = {
      name: 'virt',
      profileType: 'VirtualProfile',
      defaultProfileName: 'absent',
    };
    const { container } = render(<ProfileIcon profile={virtual} options={optionsWithWork} />);
    const span = container.querySelector('span.as-profile-icon') as HTMLElement;
    expect(span).toHaveClass('is-virtual');
    expect(span.querySelector('svg')).toHaveClass('lucide-circle-help');
  });

  it('applies size and className without extra spaces', () => {
    const { container } = render(
      <ProfileIcon profile={directProfile} size={20} className="me" />
    );
    const span = container.querySelector('span.as-profile-icon') as HTMLElement;
    expect(span.className).toBe('as-profile-icon me');
    const svg = span.querySelector('svg');
    expect(svg).toHaveAttribute('width', '20');
    expect(svg).toHaveAttribute('height', '20');
  });
});

describe('ProfileSelect', () => {
  const profiles: OmegaProfile[] = [directProfile, workProfile];

  it('shows the selected profile name (dispName falls back to the raw name)', () => {
    render(<ProfileSelect profiles={profiles} value="work" onChange={vi.fn()} />);
    const trigger = screen.getByRole('button', { name: 'work' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('falls back to defaultText, then to the raw value', () => {
    const { unmount } = render(
      <ProfileSelect profiles={profiles} value="ghost" onChange={vi.fn()} defaultText="None" />
    );
    expect(screen.getByRole('button', { name: 'None' })).toBeInTheDocument();
    // With a non-empty value the default option is not marked selected.
    fireEvent.click(screen.getByRole('button', { name: 'None' }));
    const defaultOption = screen.getByRole('option', { name: 'None' });
    expect(defaultOption).toHaveAttribute('aria-selected', 'false');
    expect(defaultOption.querySelector('button')).not.toHaveClass('is-selected');
    unmount();

    render(<ProfileSelect profiles={profiles} value="ghost" onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'ghost' })).toBeInTheDocument();
  });

  it('shows empty trigger text when value and defaultText are nullish (defensive rendering)', () => {
    const { container } = render(
      <ProfileSelect
        profiles={profiles}
        value={undefined as unknown as string}
        onChange={vi.fn()}
      />
    );
    const inline = container.querySelector('.as-profile-inline') as HTMLElement;
    expect(inline.textContent).toBe('');
  });

  it('uses formatName when provided', () => {
    render(
      <ProfileSelect
        profiles={profiles}
        value="work"
        onChange={vi.fn()}
        formatName={(p) => p.name.toUpperCase()}
      />
    );
    expect(screen.getByRole('button', { name: 'WORK' })).toBeInTheDocument();
  });

  it('opens a listbox listing profiles with the selected one marked', () => {
    render(<ProfileSelect profiles={profiles} value="work" onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'work' }));

    const listbox = screen.getByRole('listbox');
    expect(listbox).toBeInTheDocument();
    const workOption = screen.getByRole('option', { name: 'work' });
    expect(workOption).toHaveAttribute('aria-selected', 'true');
    expect(workOption.querySelector('button')).toHaveClass('is-selected');
    expect(workOption.querySelector('svg.lucide-check')).not.toBeNull();
    expect(screen.getByRole('option', { name: 'direct' })).toHaveAttribute(
      'aria-selected',
      'false'
    );
  });

  it('selects a profile option and closes the menu', () => {
    const onChange = vi.fn();
    render(<ProfileSelect profiles={profiles} value="work" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'work' }));
    const directOption = screen.getByRole('option', { name: 'direct' });
    fireEvent.click(directOption.querySelector('button') as HTMLElement);
    expect(onChange).toHaveBeenCalledWith('direct');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('offers the default option and reports an empty selection', () => {
    const onChange = vi.fn();
    render(
      <ProfileSelect
        profiles={profiles}
        value=""
        onChange={onChange}
        defaultText="Use default"
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Use default' }));
    const defaultOption = screen.getByRole('option', { name: 'Use default' });
    expect(defaultOption).toHaveAttribute('aria-selected', 'true');
    expect(defaultOption.querySelector('button')).toHaveClass('is-selected');
    fireEvent.click(defaultOption.querySelector('button') as HTMLElement);
    expect(onChange).toHaveBeenCalledWith('');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('closes on outside mousedown and on Escape', () => {
    render(<ProfileSelect profiles={profiles} value="work" onChange={vi.fn()} />);
    const trigger = screen.getByRole('button', { name: 'work' });

    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('listbox')).toBeNull();

    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('does not open when disabled', () => {
    render(<ProfileSelect profiles={profiles} value="work" onChange={vi.fn()} disabled />);
    const trigger = screen.getByRole('button', { name: 'work' });
    expect(trigger).toBeDisabled();
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('closes again when the trigger is clicked twice', () => {
    render(<ProfileSelect profiles={profiles} value="work" onChange={vi.fn()} />);
    const trigger = screen.getByRole('button', { name: 'work' });
    fireEvent.click(trigger);
    fireEvent.click(trigger);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('applies a custom aria-label to the trigger', () => {
    render(
      <ProfileSelect
        profiles={profiles}
        value="work"
        onChange={vi.fn()}
        ariaLabel="Pick profile"
      />
    );
    expect(screen.getByRole('button', { name: 'Pick profile' })).toBeInTheDocument();
  });
});

describe('SidebarLayout', () => {
  function renderShell(opts?: { footer?: React.ReactNode; navItem?: 'link' | 'button' }) {
    const nav =
      opts?.navItem === 'button' ? (
        <button className="as-nav-item">Nav item</button>
      ) : (
        <a href="#x">Nav link</a>
      );
    return render(
      <SidebarLayout
        brand={<span>Brand</span>}
        nav={nav}
        footer={opts?.footer ?? <span>Shell footer</span>}
      >
        <p>Page content</p>
      </SidebarLayout>
    );
  }

  function sidebarIsOpen(): boolean {
    return !!document.querySelector('.as-sidebar.is-open');
  }

  it('renders brand, navigation and main content', () => {
    renderShell();
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
    expect(screen.getAllByText('Brand')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Nav link' })).toBeInTheDocument();
    expect(screen.getByText('Page content')).toBeInTheDocument();
  });

  it('shows the footer only when provided', () => {
    const { container, unmount } = renderShell();
    expect(container.querySelector('.as-sidebar-footer')).not.toBeNull();
    unmount();

    render(
      <SidebarLayout brand={<span>B</span>} nav={<span>n</span>}>
        <p>c</p>
      </SidebarLayout>
    );
    expect(container.querySelector('.as-sidebar-footer')).toBeNull();
  });

  it('toggles the mobile navigation from the header button', () => {
    renderShell();
    expect(sidebarIsOpen()).toBe(false);

    const openBtn = screen.getByRole('button', { name: 'Open navigation' });
    fireEvent.click(openBtn);
    expect(sidebarIsOpen()).toBe(true);
    expect(document.querySelector('.as-sidebar-backdrop')).toHaveClass('is-open');
    expect(screen.getByRole('button', { name: 'Close navigation' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close navigation' }));
    expect(sidebarIsOpen()).toBe(false);
  });

  it('closes the mobile navigation when the backdrop is clicked', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    expect(sidebarIsOpen()).toBe(true);

    fireEvent.click(document.querySelector('.as-sidebar-backdrop') as HTMLElement);
    expect(sidebarIsOpen()).toBe(false);
  });

  it('closes the mobile navigation when a nav link is clicked', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    fireEvent.click(screen.getByRole('link', { name: 'Nav link' }));
    expect(sidebarIsOpen()).toBe(false);
  });

  it('closes the mobile navigation when a button.as-nav-item is clicked', () => {
    renderShell({ navItem: 'button' });
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    fireEvent.click(screen.getByRole('button', { name: 'Nav item' }));
    expect(sidebarIsOpen()).toBe(false);
  });

  it('keeps the mobile navigation open when clicking other sidebar areas', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    fireEvent.click(document.querySelector('.as-sidebar') as HTMLElement);
    expect(sidebarIsOpen()).toBe(true);
  });
});

describe('Toast', () => {
  // lucide-react 0.511 renders the renamed icon classes.
  const iconByType: Record<string, string> = {
    success: 'lucide-circle-check',
    error: 'lucide-circle-x',
    warning: 'lucide-triangle-alert',
    info: 'lucide-info',
  };

  it('renders nothing when toast is null', () => {
    const { container } = render(<Toast toast={null} onDismiss={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each(['success', 'error', 'warning', 'info'] as const)(
    'renders a %s toast with message, icon and dismiss button',
    (type) => {
      const onDismiss = vi.fn();
      const { container } = render(
        <Toast toast={{ type, message: `msg-${type}` }} onDismiss={onDismiss} />
      );
      const status = screen.getByRole('status');
      expect(status).toHaveAttribute('aria-live', 'polite');
      expect(container.querySelector('.as-toast')).toHaveClass(`as-toast-${type}`);
      expect(screen.getByText(`msg-${type}`)).toBeInTheDocument();
      expect(container.querySelector('svg')).toHaveClass(iconByType[type]);
      fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
      expect(onDismiss).toHaveBeenCalledTimes(1);
    }
  );
});

describe('Toggle', () => {
  it('renders the label and reports the new checked state', () => {
    const onChange = vi.fn();
    render(<Toggle checked={false} onChange={onChange} label="Enable feature" />);
    const checkbox = screen.getByRole('checkbox', { name: 'Enable feature' });
    expect(checkbox).not.toBeChecked();
    fireEvent.click(checkbox);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('reports false when turning a checked toggle off', () => {
    const onChange = vi.fn();
    render(<Toggle checked onChange={onChange} label="On" />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'On' }));
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it('renders the description when provided', () => {
    const { unmount } = render(
      <Toggle checked={false} onChange={vi.fn()} label="L" description="More info" />
    );
    expect(screen.getByText('More info')).toBeInTheDocument();
    unmount();

    render(<Toggle checked={false} onChange={vi.fn()} label="L" />);
    expect(screen.queryByText('More info')).toBeNull();
  });

  it('respects the disabled prop', () => {
    render(<Toggle checked={false} onChange={vi.fn()} label="Locked" disabled />);
    expect(screen.getByRole('checkbox', { name: 'Locked' })).toBeDisabled();
  });

  it('uses a provided id and links the label to it', () => {
    render(<Toggle checked={false} onChange={vi.fn()} label="L" id="custom-toggle" />);
    const checkbox = screen.getByRole('checkbox', { name: 'L' });
    expect(checkbox).toHaveAttribute('id', 'custom-toggle');
    expect(checkbox.closest('label')).toHaveAttribute('for', 'custom-toggle');
  });

  it('generates an id and links the label when none is provided', () => {
    render(<Toggle checked={false} onChange={vi.fn()} label="Auto" />);
    const checkbox = screen.getByRole('checkbox', { name: 'Auto' });
    expect(checkbox.id).toBeTruthy();
    expect(checkbox.closest('label')).toHaveAttribute('for', checkbox.id);
  });
});