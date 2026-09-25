// backend/src/modules/delivery/deliveryController.js
import {
  updatePartnerProfile,
  getPartnerProfile,
  getAvailableOffers,
  acceptDeliveryOffer,
  updateDeliveryProgress,
  getActiveDriverDelivery
} from './deliveryService.js';

const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const updateProfileHandler = asyncHandler(async (req, res) => {
  const partner = await updatePartnerProfile(req.user.id, req.body);
  res.json({ success: true, data: partner });
});

export const getProfileHandler = asyncHandler(async (req, res) => {
  const partner = await getPartnerProfile(req.user.id);
  res.json({ success: true, data: partner });
});

export const getAvailableOffersHandler = asyncHandler(async (req, res) => {
  const offers = await getAvailableOffers(req.user.id);
  res.json({ success: true, data: offers });
});

export const acceptOfferHandler = asyncHandler(async (req, res) => {
  const delivery = await acceptDeliveryOffer(req.user.id, req.params.deliveryId);
  res.json({ success: true, data: delivery });
});

export const updateProgressHandler = asyncHandler(async (req, res) => {
  const { deliveryId } = req.params;
  const { status } = req.body;
  const updated = await updateDeliveryProgress(req.user.id, deliveryId, status);
  res.json({ success: true, data: updated });
});

export const getActiveDeliveryHandler = asyncHandler(async (req, res) => {
  const delivery = await getActiveDriverDelivery(req.user.id);
  res.json({ success: true, data: delivery });
});
