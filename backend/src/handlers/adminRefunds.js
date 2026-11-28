'use strict';
const { wrap, ok, parseBody, pathParam, queryParam, HttpError } = require('../lib/http');
const { T, get, queryAll, transact, buildUpdate, isTxnCancelled } = require('../lib/db');
const { requireAdmin } = require('../lib/auth');
const v = require('../lib/validate');
const { nowIso } = require('../lib/time');
const { REFUND_STATUSES } = require('../lib/views');
const { notifyUser } = require('../lib/notify');

// GET /admin/refunds  ?status=Pending|Approved|Rejected
exports.listRefunds = wrap('adminListRefunds', async (event) => {
  await requireAdmin(event);
  const status = queryParam(event, 'status');
  const statuses = status ? [v.oneOf(status, 'status', REFUND_STATUSES)] : REFUND_STATUSES;
  const lists = await Promise.all(statuses.map((s) => queryAll({
    TableName: T.refunds,
    IndexName: 'RefundStatus-RequestedAt-index',
    KeyConditionExpression: 'RefundStatus = :s',
    ExpressionAttributeValues: { ':s': s },
    ScanIndexForward: false,
  }, 500)));
  const refunds = lists.flat().sort((a, b) => b.RequestedAt.localeCompare(a.RequestedAt)).slice(0, 500);
  return ok({ refunds });
});

async function loadPendingRefund(event) {
  const refundId = pathParam(event, 'refundId');
  const refund = await get(T.refunds, { RefundID: refundId });
  if (!refund) throw new HttpError(404, 'Refund request not found');
  if (refund.RefundStatus !== 'Pending') throw new HttpError(409, `This refund is already ${refund.RefundStatus}`);
  return refund;
}

// POST /admin/refunds/{refundId}/approve   body: { note? }
// Approving means the administrator confirms the refund has been paid out to the customer.
// Refunds are never marked complete automatically.
exports.approveRefund = wrap('adminApproveRefund', async (event) => {
  const admin = await requireAdmin(event);
  const refund = await loadPendingRefund(event);
  const body = parseBody(event);
  const note = v.str(body.note === undefined ? '' : body.note, 'Note', { min: 0, max: 500 });
  const now = nowIso();

  const items = [
    {
      Update: {
        TableName: T.refunds,
        Key: { RefundID: refund.RefundID },
        ConditionExpression: 'RefundStatus = :p',
        ...buildUpdate({ RefundStatus: 'Approved', ApprovedAt: now, ApprovedBy: admin.email, AdminNote: note }, { values: { ':p': 'Pending' } }),
      },
    },
    {
      Update: {
        TableName: T.bookings,
        Key: { BookingID: refund.BookingID },
        ConditionExpression: '#bs = :rp',
        ...buildUpdate({ BookingStatus: 'Refunded', RefundedAt: now, UpdatedAt: now }, { names: { '#bs': 'BookingStatus' }, values: { ':rp': 'Refund Processing' } }),
      },
    },
  ];
  if (refund.PaymentID) {
    items.push({
      Update: {
        TableName: T.payments,
        Key: { PaymentID: refund.PaymentID },
        ConditionExpression: 'attribute_exists(PaymentID)',
        ...buildUpdate({ RefundedAmount: refund.RefundAmount, RefundedAt: now }),
      },
    });
  }
  try {
    await transact(items);
  } catch (e) {
    if (isTxnCancelled(e)) throw new HttpError(409, 'This refund or booking was just updated. Please refresh.');
    throw e;
  }
  await notifyUser(refund.UserID, `Tripora: refund approved for ${refund.BookingID}`, `Your refund of Rs. ${refund.RefundAmount} for booking ${refund.BookingID} has been approved and processed.${note ? `\nNote: ${note}` : ''}`);
  return ok({ refund: { ...refund, RefundStatus: 'Approved', ApprovedAt: now, ApprovedBy: admin.email, AdminNote: note } });
});

// POST /admin/refunds/{refundId}/reject   body: { note }  (a reason is required)
exports.rejectRefund = wrap('adminRejectRefund', async (event) => {
  const admin = await requireAdmin(event);
  const refund = await loadPendingRefund(event);
  const body = parseBody(event);
  const note = v.str(body.note, 'Reason for rejection', { min: 3, max: 500 });
  const now = nowIso();
  try {
    await transact([
      {
        Update: {
          TableName: T.refunds,
          Key: { RefundID: refund.RefundID },
          ConditionExpression: 'RefundStatus = :p',
          ...buildUpdate({ RefundStatus: 'Rejected', RejectedAt: now, RejectedBy: admin.email, AdminNote: note }, { values: { ':p': 'Pending' } }),
        },
      },
      {
        Update: {
          TableName: T.bookings,
          Key: { BookingID: refund.BookingID },
          ConditionExpression: '#bs = :rp',
          ...buildUpdate({ BookingStatus: 'Cancelled', RefundAmount: 0, RefundRejected: true, UpdatedAt: now }, { names: { '#bs': 'BookingStatus' }, values: { ':rp': 'Refund Processing' } }),
        },
      },
    ]);
  } catch (e) {
    if (isTxnCancelled(e)) throw new HttpError(409, 'This refund or booking was just updated. Please refresh.');
    throw e;
  }
  await notifyUser(refund.UserID, `Tripora: refund update for ${refund.BookingID}`, `Your refund request for booking ${refund.BookingID} was not approved.\nReason: ${note}`);
  return ok({ refund: { ...refund, RefundStatus: 'Rejected', RejectedAt: now, RejectedBy: admin.email, AdminNote: note } });
});
