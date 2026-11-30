import { act, screen } from '@testing-library/react';
import { vi } from 'vitest';

vi.mock('../../api/client', () => ({
  apiGet: vi.fn().mockResolvedValue(null),
  apiWrite: vi.fn(),
  apiErrorMessage: vi.fn(() => 'Request failed')
}));

import Login from '../../pages/login/Login';
import { renderWithProviders } from '../utils/renderWithProviders';

describe('Login Smoke', () => {
  it('renders the secure operations login form', async () => {
    renderWithProviders(<Login />, { route: '/login' });

    // Flush UserProvider's initial /auth/me mock response before assertions.
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in securely/i })).toBeInTheDocument();
    expect(screen.getByText(/authorized suabhi operations account/i)).toBeInTheDocument();
  });
});
