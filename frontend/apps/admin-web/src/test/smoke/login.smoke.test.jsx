import { screen } from '@testing-library/react';
import { vi } from 'vitest';

vi.mock('../../api/client', () => ({
  apiGet: vi.fn().mockResolvedValue(null),
  apiWrite: vi.fn(),
  apiErrorMessage: vi.fn(() => 'Request failed')
}));

import Login from '../../pages/login/Login';
import { renderWithProviders } from '../utils/renderWithProviders';

describe('Login Smoke', () => {
  it('renders the secure operations login form', () => {
    renderWithProviders(<Login />, { route: '/login' });

    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in securely/i })).toBeInTheDocument();
    expect(screen.getByText(/authorized suabhi operations account/i)).toBeInTheDocument();
  });
});
