import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';

// These legacy CRUD smoke tests exercise the template's local mock repository.
// The production admin app uses the authenticated operations APIs instead.
vi.mock('../../config', () => ({
  default: {
    isBackend: false
  }
}));

// Keep UserProvider isolated from the backend while testing the legacy screens.
vi.mock('../../api/client', () => ({
  apiGet: vi.fn().mockResolvedValue(null),
  apiWrite: vi.fn(),
  apiErrorMessage: (error) => error?.message || 'Request failed'
}));

import UsersTable from '../../pages/CRUD/Users/table/UsersTable.js';
import UsersFormPage from '../../pages/CRUD/Users/form/UsersFormPage.js';
import { renderWithProviders } from '../utils/renderWithProviders';

describe('Legacy users template smoke tests', () => {
  it('renders the users table with local mock data', async () => {
    renderWithProviders(<UsersTable />, { route: '/app/users' });

    expect(screen.getByRole('button', { name: /^new$/i })).toBeInTheDocument();
    expect(await screen.findByText('Admin')).toBeInTheDocument();
  });

  it('renders the edit form with a locally mocked user', async () => {
    const editRoute = (
      <Routes>
        <Route path="/app/users/:id/edit" element={<UsersFormPage />} />
      </Routes>
    );

    renderWithProviders(editRoute, { route: '/app/users/1/edit' });

    expect(await screen.findByText(/edit users/i)).toBeInTheDocument();
    expect(await screen.findByDisplayValue('Admin')).toBeInTheDocument();
  });
});
