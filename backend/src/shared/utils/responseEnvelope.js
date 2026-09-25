/**
 * Standardized Success Response Envelope
 */
export const successResponse = ({ data = null, message = null, meta = {}, pagination = null }) => {
  const response = {
    success: true,
    data
  };

  if (message) {
    response.message = message;
  }

  response.meta = {
    timestamp: new Date().toISOString(),
    ...meta
  };

  if (pagination) {
    response.meta.pagination = pagination;
  }

  return response;
};

/**
 * Standardized Error Response Envelope
 */
export const errorResponse = ({ code = 'INTERNAL_SERVER_ERROR', message = 'An unexpected error occurred.', details = null, requestId = null }) => {
  return {
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {})
    },
    meta: {
      timestamp: new Date().toISOString(),
      ...(requestId ? { requestId } : {})
    }
  };
};
