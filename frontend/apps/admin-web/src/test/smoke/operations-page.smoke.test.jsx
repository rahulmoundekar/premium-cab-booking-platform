import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, vi } from 'vitest';

const { apiGetMock, apiWriteMock } = vi.hoisted(() => ({
  apiGetMock: vi.fn(),
  apiWriteMock: vi.fn()
}));

vi.mock('../../api/client', () => ({
  apiGet: apiGetMock,
  apiWrite: apiWriteMock,
  apiErrorMessage: (error) => error?.message || 'Request failed'
}));

import CabOperationsPage from '../../pages/cab/CabOperationsPage';
import { renderWithProviders } from '../utils/renderWithProviders';

const fixture = {
  booking: {
    id: 'd8a00000-0000-0000-0000-000000000001',
    bookingReference: 'SB-2026-0001',
    status: 'PENDING_CONFIRMATION',
    createdAt: '2026-11-30T08:00:00Z',
    quote: {
      rentalHours: null,
      journey: {
        serviceType: 'OUTSTATION',
        originCity: 'PUNE',
        departureAt: '2026-12-05T04:30:00Z',
        distanceMeters: 150000,
        durationSeconds: 10800,
        locations: [
          { formattedAddress: 'Pune, Maharashtra' },
          { formattedAddress: 'Mumbai, Maharashtra' }
        ]
      },
      rateCard: { vehicleCategoryCode: 'PREMIUM_EXECUTIVE_SUV' },
      fare: { currency: 'INR', totalAmount: 4800 }
    }
  },
  allocation: null,
  decisionReason: null
};

describe('Suabhi operations workspace', () => {
  beforeEach(() => {
    apiGetMock.mockReset();
    apiWriteMock.mockReset();
    apiGetMock.mockImplementation((path) => {
      if (path === '/auth/me') {
        return Promise.resolve({
          id: 'a1000000-0000-0000-0000-000000000001',
          email: 'ops@suabhi.local',
          fullName: 'Operations Admin',
          roles: ['ADMIN']
        });
      }
      if (path === '/admin/bookings') return Promise.resolve([fixture]);
      if (path === '/admin/fleet/vehicles') return Promise.resolve([]);
      if (path === '/admin/drivers') return Promise.resolve([]);
      if (path === '/public/fleet/categories') return Promise.resolve([]);
      return Promise.resolve([]);
    });
  });

  it('loads dashboard metrics and recent API-backed bookings', async () => {
    renderWithProviders(<CabOperationsPage dashboard />, { route: '/app/dashboard' });

    expect(await screen.findByText('SB-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('Bookings created today')).toBeInTheDocument();
    expect(screen.getByText('Awaiting confirmation')).toBeInTheDocument();
    expect(screen.getByText('Live API data')).toBeInTheDocument();
  });

  it('opens booking details from the bookings list', async () => {
    renderWithProviders(<CabOperationsPage title="All Bookings" />, { route: '/app/bookings/all' });

    expect(await screen.findByText('SB-2026-0001')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^view$/i }));

    expect(await screen.findAllByText(/Pune, Maharashtra → Mumbai, Maharashtra/)).toHaveLength(2);
    expect(screen.getByRole('heading', { name: /confirm booking/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reject booking/i })).toBeInTheDocument();
  });
});
