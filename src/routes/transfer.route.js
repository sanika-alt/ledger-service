const express = require('express');
const { transfer } = require('../services/transfer.service');

const router = express.Router();

const STATUS = {
  MISSING_KEY: 400,
  BAD_AMOUNT: 400,
  SAME_ACCOUNT: 400,
  ACCOUNT_NOT_FOUND: 404,
  INSUFFICIENT_FUNDS: 422,
  KEY_REUSED: 409,
};

router.post('/', async (req, res) => {
  try {
    const result = await transfer({
      idempotencyKey: req.get('Idempotency-Key'),
      fromId: req.body.fromId,
      toId: req.body.toId,
      amount: req.body.amount,
    });
    res.status(result.replayed ? 200 : 201).json(result);
  } catch (err) {
    const status = STATUS[err.code];
    if (status) return res.status(status).json({ error: err.code, message: err.message });
    console.error(err);
    res.status(500).json({ error: 'INTERNAL', message: 'Something went wrong' });
  }
});

module.exports = router;