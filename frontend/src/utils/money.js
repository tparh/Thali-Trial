export const formatRupees = (paise) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2
  }).format((paise || 0) / 100);

export const rupeesToPaise = (rupees) => {
  const value = Number.parseFloat(rupees);
  if (Number.isNaN(value) || value < 0) return 0;
  return Math.round(value * 100);
};

export const formatRating = (rating) => {
  const value = Number(rating);
  return Number.isNaN(value) ? '4.5' : value.toFixed(1);
};
