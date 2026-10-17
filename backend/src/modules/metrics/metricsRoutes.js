import { Router } from 'express';
import promClient from 'prom-client';
import { getMetrics, getPrometheusMetrics } from '../../shared/utils/metrics.js';
import { successResponse } from '../../shared/utils/responseEnvelope.js';

const router = Router();

// Expose metrics for observability (e.g., Prometheus scraping)
// Supports both JSON (API consumers) and Prometheus text format (monitoring tools)
router.get('/', (req, res) => {
  const accept = req.get('Accept') || '';
  const data = getMetrics();

  if (accept.includes('text/plain') || accept.includes('application/vnd.thalitrail+prometheus')) {
    res.set('Content-Type', promClient.register.contentType);
    res.status(200).send(getPrometheusMetrics());
  } else {
    res.status(200).json(
      successResponse({
        data,
        meta: { requestId: req.id }
      })
    );
  }
});

export default router;
