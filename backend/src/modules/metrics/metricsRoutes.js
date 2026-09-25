import { Router } from 'express';
import { getMetrics } from '../../shared/utils/metrics.js';
import { successResponse } from '../../shared/utils/responseEnvelope.js';

const router = Router();

// Expose metrics for observability (e.g., Prometheus scraping)
router.get('/', (req, res) => {
  const data = getMetrics();
  res.status(200).json(
    successResponse({
      data,
      meta: { requestId: req.id }
    })
  );
});

export default router;
