// O'yin iqtisodi — barcha pul hisob-kitoblari faqat serverda (qoidalar: rules.js).
import { randomInt } from 'node:crypto';
import User from '../models/User.js';

export { START_BALANCE, HOLD_MINUTES, buildCost, citySalePrice } from './rules.js';

/** Hisobdan pul yechish (atomar: balans yetmasa — yechilmaydi). true/false */
export async function charge(userId, amount) {
  const res = await User.updateOne({ _id: userId, balance: { $gte: amount } }, { $inc: { balance: -amount } });
  return res.modifiedCount === 1;
}

export async function credit(userId, amount, earned = false) {
  await User.updateOne({ _id: userId }, { $inc: { balance: amount, ...(earned ? { earned: amount } : {}) } });
}

/** Sotuvdan tushgan pulni egalariga ulushiga qarab taqsimlash */
export async function payHolders(holders, amount) {
  for (const h of holders || []) {
    if (h.user) await credit(h.user, Math.round(amount * (h.share ?? 1)));
  }
}

/** Xona a'zolari hissasiga qarab ulushlar */
export function sharesFromRoom(room) {
  const total = room.members.reduce((s, m) => s + (m.contributed || 0), 0);
  const n = room.members.length || 1;
  return room.members.map((m) => ({ user: m.user, name: m.name, share: total > 0 ? (m.contributed || 0) / total : 1 / n }));
}

export function isHolder(p, userId) {
  return (p.holders || []).some((h) => h.user && h.user.equals(userId));
}

export function makeCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += abc[randomInt(abc.length)];
  return s;
}
