import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { Modal, ModalHeader, ModalBody } from './Modal';

describe('Modal', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.style.overflow = '';
    document.body.style.position = '';
  });

  it('plays closing animation before unmounting and dismisses on Escape', () => {
    vi.useFakeTimers();
    const onClose = vi.fn();

    const { rerender } = render(
      <Modal isOpen={true} onClose={onClose}>
        <ModalHeader title="Test Popup" onClose={onClose} />
        <ModalBody>Nội dung popup</ModalBody>
      </Modal>
    );

    const dialog = screen.getByRole('dialog');
    expect(screen.getByText('Test Popup')).toBeInTheDocument();
    expect(screen.getByRole('document')).toHaveClass('animate-modal-in');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Transition to closed -> stays mounted with exit animation briefly
    rerender(
      <Modal isOpen={false} onClose={onClose}>
        <ModalHeader title="Test Popup" onClose={onClose} />
        <ModalBody>Nội dung popup</ModalBody>
      </Modal>
    );
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole('document')).toHaveClass('animate-modal-out');

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
