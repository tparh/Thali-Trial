// backend/src/modules/payments/paymentController.js
import { initializePayment, getPaymentById, processWebhook } from './paymentService.js';

const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const initializePaymentHandler = asyncHandler(async (req, res) => {
  const result = await initializePayment(req.user, req.body);
  const statusCode = result.isDuplicateRequest ? 200 : 201;
  res.status(statusCode).json({ success: true, data: result });
});

export const getPaymentDetailsHandler = asyncHandler(async (req, res) => {
  const payment = await getPaymentById(req.user, req.params.paymentId);
  res.json({ success: true, data: payment });
});

export const handleWebhookHandler = asyncHandler(async (req, res) => {
  const signature = req.headers['x-webhook-signature'];
  const result = await processWebhook(req.body, signature);
  res.status(200).json({ success: true, data: result });
});
