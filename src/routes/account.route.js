const express = require('express');
const { getAccountBalance } = require('../services/account.service');

const router = express.Router();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

router.get('/:id/balance', async (req, res) => {
  if (!UUID.test(req.params.id)) {
    return res.status(400).json({ error: 'BAD_ID', message: 'Account id must be a UUID' });
  }
  try {
    res.json(await getAccountBalance(req.params.id));
  } catch (err) {
    if (err.code === 'ACCOUNT_NOT_FOUND') {
      return res.status(404).json({ error: err.code, message: err.message });
    }
    console.error(err);
    res.status(500).json({ error: 'INTERNAL', message: 'Something went wrong' });
  }
});

module.exports = router;