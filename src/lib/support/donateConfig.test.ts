import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DONATE_INFO,
  DONATE_TIERS,
  MAX_DONATE_VND,
  MAX_VIETQR_MEMO_LEN,
  buildVietQrUrl,
  findDonateTier,
  formatFullTransferSummary,
  isSupportSnoozed,
  sanitizeAmountVnd,
  sanitizeTransferMemo,
  stripVietnameseDiacritics,
} from './donateConfig';

test('stripVietnameseDiacritics and sanitizeTransferMemo produce Napas-safe uppercase ASCII', () => {
  assert.equal(stripVietnameseDiacritics('Đặng Thị Thảo'), 'Dang Thi Thao');
  const memo = sanitizeTransferMemo('UNG HO KINH DICH AI', 'Chúc dự án phát triển - Đ.T.T!');
  assert.ok(/^[A-Z0-9 ]+$/.test(memo));
  assert.ok(memo.length <= MAX_VIETQR_MEMO_LEN);
  assert.ok(memo.startsWith('UNG HO KINH DICH AI'));

  const longMemo = sanitizeTransferMemo('UNG HO THIEN MENH AI', 'A'.repeat(90));
  assert.equal(longMemo.length, MAX_VIETQR_MEMO_LEN);
});

test('sanitizeAmountVnd clamps negatives, non-numbers, and excessive values safely', () => {
  assert.equal(sanitizeAmountVnd(-50000), 0);
  assert.equal(sanitizeAmountVnd('abc'), 0);
  assert.equal(sanitizeAmountVnd('50.000₫'), 50000);
  assert.equal(sanitizeAmountVnd(Number.NaN), 0);
  assert.equal(sanitizeAmountVnd(999_999_999_999), MAX_DONATE_VND);
});

test('buildVietQrUrl embeds real official VCB account, memo, and optional amount', () => {
  const urlWithAmount = buildVietQrUrl({
    amount: 100000,
    memo: 'UNG HO THIEN MENH AI',
    optionalNote: 'Minh Đức',
  });
  assert.ok(urlWithAmount.startsWith(`https://img.vietqr.io/image/${DONATE_INFO.bankShort}-${DONATE_INFO.accountNumber}-compact2.png?`));
  assert.ok(urlWithAmount.includes('amount=100000'));
  assert.ok(urlWithAmount.includes('accountName=HA+VAN+TOAN'));
  assert.ok(urlWithAmount.includes('addInfo=UNG+HO+THIEN+MENH+AI+MINH+DUC'));

  const urlNoAmount = buildVietQrUrl({ amount: 0 });
  assert.ok(!urlNoAmount.includes('amount='));
});

test('formatFullTransferSummary returns complete details for both VCB and ZaloPay', () => {
  const vcb = formatFullTransferSummary({
    channel: 'vcb',
    amount: 50000,
    memo: 'UNG HO THIEN MENH AI',
    lang: 'vi',
  });
  assert.ok(vcb.includes(DONATE_INFO.accountNumber));
  assert.ok(vcb.includes('HA VAN TOAN'));
  assert.ok(vcb.includes('50.000₫'));

  const zlp = formatFullTransferSummary({
    channel: 'zalopay',
    amount: 0,
    memo: 'UNG HO CONG HUONG AI',
    lang: 'en',
  });
  assert.ok(zlp.includes(DONATE_INFO.zalopayPhone));
  assert.ok(zlp.includes('UNG HO CONG HUONG AI'));
  assert.ok(!zlp.includes('Amount:'));
});

test('findDonateTier and isSupportSnoozed handle boundary conditions cleanly', () => {
  assert.equal(findDonateTier(50000).value, 50000);
  assert.equal(findDonateTier(75000).value, 0);
  assert.ok(DONATE_TIERS.every((t) => !/gieo duyên|tùy tâm|cúng dường|giải hạn/i.test(`${t.labelVi} ${t.impactVi}`)));

  const now = 1_700_000_000_000;
  assert.equal(isSupportSnoozed(null, now), false);
  assert.equal(isSupportSnoozed(now + 1000, now), true);
  assert.equal(isSupportSnoozed(now - 1, now), false);
});
