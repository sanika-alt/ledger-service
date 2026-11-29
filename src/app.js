const express = require('express');
const transfersRoutes = require('./routes/transfer.route');
const accountRoutes = require('./routes/account.route');

const app = express();
app.use(express.json());
app.use('/transfers', transfersRoutes);
app.use('/accounts', accountRoutes);

const PORT = 3000;
app.listen(PORT, () => console.log(`Ledger API running on port ${PORT}`));