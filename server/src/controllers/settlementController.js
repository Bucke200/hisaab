import * as settlementService from '../services/settlementService.js';

export async function listSettlements(req, res) {
  const result = await settlementService.listSettlements(
    req.valid.params.groupId,
    req.valid.query,
  );
  res.status(200).json(result);
}

export async function createSettlement(req, res) {
  const settlement = await settlementService.createSettlement(
    req.group,
    req.userId,
    req.valid.body,
  );
  res.status(201).json(settlement);
}

export async function deleteSettlement(req, res) {
  await settlementService.deleteSettlement(
    req.valid.params.settlementId,
    req.userId,
  );
  res.status(204).end();
}
