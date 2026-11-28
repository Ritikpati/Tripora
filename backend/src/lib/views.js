'use strict';

function ratingOf(p) {
  const c = p.RatingCount || 0;
  return c ? Math.round((p.RatingSum / c) * 10) / 10 : 0;
}

function packageView(p) {
  return {
    PackageID: p.PackageID,
    Name: p.Name,
    Destination: p.Destination,
    Description: p.Description,
    Images: p.Images || [],
    Price: p.Price,
    Duration: p.Duration,
    AvailableSeats: p.AvailableSeats,
    Inclusions: p.Inclusions || [],
    Exclusions: p.Exclusions || [],
    Itinerary: p.Itinerary || [],
    Hotel: p.Hotel || '',
    Transport: p.Transport || '',
    Rating: ratingOf(p),
    ReviewCount: p.RatingCount || 0,
    Status: p.Status,
    CreatedAt: p.CreatedAt,
  };
}

const BOOKING_STATUSES = ['Pending Payment', 'Confirmed', 'Cancelled', 'Refund Processing', 'Refunded'];
const PAYMENT_STATUSES = ['INITIATED', 'SUCCESS', 'FAILED'];
const REFUND_STATUSES = ['Pending', 'Approved', 'Rejected'];
const PAYMENT_METHODS = ['UPI', 'QR Code', 'Debit Card', 'Credit Card', 'Net Banking'];

module.exports = { packageView, ratingOf, BOOKING_STATUSES, PAYMENT_STATUSES, REFUND_STATUSES, PAYMENT_METHODS };
