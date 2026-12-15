import * as balanceService from '../services/balanceService.js';

export async function getBalances(req, res) {
  const balances = await balanceService.getBalances(req.group);
  res.status(200).json(balances);
}
