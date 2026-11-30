import axios from 'axios';
import config from '../config';

export const apiClient = axios.create({
  baseURL: config.baseURLApi,
  withCredentials: true,
  headers: { Accept: 'application/json' },
});

export async function apiGet(path) {
  const response = await apiClient.get(path);
  return response.data;
}

export async function apiWrite(path, method, payload) {
  const csrfResponse = await apiClient.get('/auth/csrf');
  const response = await apiClient.request({
    url: path,
    method,
    data: payload,
    withCredentials: true,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-XSRF-TOKEN': csrfResponse.data.token,
    },
  });
  return response.data;
}

export function apiErrorMessage(error) {
  const status = error?.response?.status;
  if (status === 401) {
    return 'Invalid email or password, or this account is not active.';
  }
  if (status === 403) {
    return 'This account does not have permission to access the operations console.';
  }
  if (!error?.response && error?.message && error.message !== 'Network Error') {
    return error.message;
  }
  if (!error?.response) {
    return 'Unable to connect to the Suabhi API. Check that the API is running and the configured URL is correct.';
  }
  const message = error.response.data?.message || error.response.data?.detail;
  return typeof message === 'string' && message.trim()
    ? message
    : 'The request could not be completed. Please try again.';
}


/**
 * Returns field-level validation messages from the backend ApiError contract.
 * The API serializes these under the "validationErrors" property.
 */
export function apiValidationErrors(error) {
  const validationErrors = error?.response?.data?.validationErrors;
  if (!validationErrors || typeof validationErrors !== 'object' || Array.isArray(validationErrors)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(validationErrors).filter(([, message]) =>
      typeof message === 'string' && message.trim()
    )
  );
}
