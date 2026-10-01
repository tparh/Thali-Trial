const BASE_URL = 'http://localhost:5000';

export const getAuthToken = () => localStorage.getItem('foodengine_token');
export const setAuthToken = (token) => localStorage.setItem('foodengine_token', token);
export const removeAuthToken = () => localStorage.removeItem('foodengine_token');

/**
 * Standardized HTTP API Client using native fetch
 */
export const apiClient = async (endpoint, options = {}) => {
  const { method = 'GET', body, headers = {}, timeoutMs = 8000 } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const defaultHeaders = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    ...headers
  };

  const token = getAuthToken();
  if (token) {
    defaultHeaders['Authorization'] = `Bearer ${token}`;
  }

  const config = {
    method,
    headers: defaultHeaders,
    signal: controller.signal
  };

  if (body) {
    config.body = JSON.stringify(body);
  }

  try {
    const response = await fetch(`${BASE_URL}${endpoint}`, config);
    clearTimeout(timeoutId);

    let data = null;
    if (response.status !== 204) {
      const text = await response.text();
      if (text) {
        try {
          data = JSON.parse(text);
        } catch (e) {
          throw new Error('Failed to parse JSON response');
        }
      }
    }

    if (!response.ok) {
      const error = new Error(data?.error?.message || 'API request failed');
      error.status = response.status;
      error.code = data?.error?.code || 'UNKNOWN_ERROR';
      error.details = data?.error?.details || null;
      error.requestId = data?.meta?.requestId || null;
      throw error;
    }

    return data;
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      const timeoutErr = new Error(`Request timed out after ${timeoutMs}ms`);
      timeoutErr.code = 'REQUEST_TIMEOUT';
      throw timeoutErr;
    }
    throw err;
  }
};
