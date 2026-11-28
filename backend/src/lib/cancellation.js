'use strict';
// Shared cancellation logic used by the user endpoint and the admin endpoint.
const { HttpError } = require('./http');
const { T, get, queryAll, transact, buildUpdate, isTxnCancelled } = require('./db');
const { calculateRefund } = require('./policy');
const { todayIST, daysBetween, nowIso } = require('./time');
const ids = require('./ids');
const { notifyUser, notifyAdmin } = require('./notify');

async function findSuccessfulPayment(bookingId) {
  const payments = await queryAll({
    TableName: T.payments,
    IndexName: 'BookingID-CreatedAt-index',
    KeyConditionExpression: 'BookingID = :b',
    ExpressionAttributeValues: { ':b': bookingId },
  });
  return payments.find((p) => p.PaymentStatus === 'SUCCESS') || null;
}

// Computes what a cancellation would cost today, without changing anything.
function previewCancellation(booking) {
  const today = todayIST();
  const days = daysBetween(today, booking.TravelDate);
  if (booking.BookingStatus === 'Pending Payment') {
    return { bookingAmount: booking.TotalAmount, cancellationDate: today, daysBeforeTravel: days, refundPercentage: 0, refundAmount: 0, cancellationFee: 0, noPaymentMade: true };
  }
  if (booking.BookingStatus !== 'Confirmed') return null;
  if (days < 0) return null;
  return { ...calculateRefund(booking.TotalAmount, days), cancellationDate: today, noPaymentMade: false };
}

async function cancelBookingCore(booking, { by, reason }) {
  const status = booking.BookingStatus;
  if (!['Pending Payment', 'Confirmed'].includes(status)) {
    throw new HttpError(409, `This booking is already ${status}`);
  }
  const today = todayIST();
  const now = nowIso();
  const days = daysBetween(today, booking.TravelDate);
  const pkg = await get(T.packages, { PackageID: booking.PackageID });

  const guard = { names: { '#bs': 'BookingStatus' }, values: { ':expected': status } };
  const common = { CancelledAt: now, CancelledBy: by, CancellationReason: reason || '', UpdatedAt: now };
  const items = [];
  let cancellation;
  let refund = null;
  let newStatus;

  if (status === 'Pending Payment') {
    newStatus = 'Cancelled';
    cancellation = { bookingAmount: booking.TotalAmount, cancellationDate: today, daysBeforeTravel: days, refundPercentage: 0, refundAmount: 0, cancellationFee: 0 };
    items.push({
      Update: {
        TableName: T.bookings,
        Key: { BookingID: booking.BookingID },
        ConditionExpression: '#bs = :expected',
        ...buildUpdate({
          ...common, BookingStatus: newStatus, PaymentStatus: 'Not Paid',
          RefundPercentage: 0, RefundAmount: 0, CancellationFee: 0,
        }, guard),
      },
    });
  } else {
    if (days < 0) throw new HttpError(409, 'This trip has already started and can no longer be cancelled online');
    const calc = calculateRefund(booking.TotalAmount, days);
    const payment = await findSuccessfulPayment(booking.BookingID);
    if (!payment) throw new HttpError(409, 'No successful payment was found for this booking. Please contact support.');
    cancellation = { ...calc, cancellationDate: today };
    newStatus = calc.refundAmount > 0 ? 'Refund Processing' : 'Cancelled';
    items.push({
      Update: {
        TableName: T.bookings,
        Key: { BookingID: booking.BookingID },
        ConditionExpression: '#bs = :expected',
        ...buildUpdate({
          ...common, BookingStatus: newStatus,
          RefundPercentage: calc.refundPercentage, RefundAmount: calc.refundAmount, CancellationFee: calc.cancellationFee,
        }, guard),
      },
    });
    if (calc.refundAmount > 0) {
      refund = {
        RefundID: ids.refundId(),
        BookingID: booking.BookingID,
        PaymentID: payment.PaymentID,
        UserID: booking.UserID,
        RefundAmount: calc.refundAmount,
        RefundPercentage: calc.refundPercentage,
        CancellationFee: calc.cancellationFee,
        BookingAmount: calc.bookingAmount,
        RefundStatus: 'Pending',
        RequestedAt: now,
        RequestedBy: by,
        Reason: reason || '',
        PackageName: booking.PackageName,
        CustomerName: booking.CustomerName,
        TravelDate: booking.TravelDate,
        ApprovedAt: null,
      };
      items.push({ Put: { TableName: T.refunds, Item: refund, ConditionExpression: 'attribute_not_exists(RefundID)' } });
    }
  }

  if (pkg) {
    items.push({
      Update: {
        TableName: T.packages,
        Key: { PackageID: booking.PackageID },
        UpdateExpression: 'ADD AvailableSeats :n',
        ConditionExpression: 'attribute_exists(PackageID)',
        ExpressionAttributeValues: { ':n': booking.Travellers },
      },
    });
  }

  try {
    await transact(items);
  } catch (e) {
    if (isTxnCancelled(e)) throw new HttpError(409, 'The booking was changed by someone else. Please refresh and try again.');
    throw e;
  }

  const updated = { ...booking, ...common, BookingStatus: newStatus, RefundPercentage: cancellation.refundPercentage, RefundAmount: cancellation.refundAmount, CancellationFee: cancellation.cancellationFee };
  if (status === 'Pending Payment') updated.PaymentStatus = 'Not Paid';

  const refundLine = refund
    ? `A refund of Rs. ${cancellation.refundAmount} (${cancellation.refundPercentage}%) is awaiting administrator approval.`
    : 'No refund is applicable.';
  await notifyUser(
    booking.UserID,
    `Tripora: Booking ${booking.BookingID} cancelled`,
    `Your booking ${booking.BookingID} for ${booking.PackageName} has been cancelled.\n${refundLine}`,
  );
  if (refund) {
    await notifyAdmin(
      `Tripora: refund request ${refund.RefundID}`,
      `Booking ${booking.BookingID} was cancelled (${by}). Refund Rs. ${refund.RefundAmount} (${refund.RefundPercentage}%) needs review.`,
    );
  }
  return { booking: updated, cancellation, refund };
}

module.exports = { cancelBookingCore, previewCancellation, findSuccessfulPayment };
