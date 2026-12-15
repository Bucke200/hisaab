// Each aggregate list contains { userId, amountPaise } totals.
// Returns one { userId, net } row per member id, in the order given:
// net = paid - owed + sent - received.
export function computeNet(memberIds, paid, owed, sent, received) {
  const nets = new Map(memberIds.map((userId) => [userId, 0]));

  const apply = (rows, sign) => {
    for (const { userId, amountPaise } of rows) {
      nets.set(userId, (nets.get(userId) ?? 0) + sign * amountPaise);
    }
  };

  apply(paid, 1);
  apply(owed, -1);
  apply(sent, 1);
  apply(received, -1);

  return memberIds.map((userId) => ({ userId, net: nets.get(userId) }));
}
