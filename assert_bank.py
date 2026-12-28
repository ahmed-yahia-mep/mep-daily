# -*- coding: utf-8 -*-
"""Publish gate for the MCQ bank.

Fails (exit 1) when the bank is guessable:
  * always-pick-the-longest scores above 35%
  * any correct option is >= 1.5x the mean distractor length
  * any option is a throwaway placeholder

Usage: python3 assert_bank.py [mcq.json]
"""
import json, re, sys

PLACEHOLDER = re.compile(
    r'^(?:أي قيمة|أي عمق|أي مسافة|بدون|مفيش|لا توجد|صفر|مش مهم|غير معرّف|'
    r'غير فعّال|مستحيل|بيجمّد|مش متأكد|كل ما سبق|لا شيء مما سبق|غير ذلك|'
    r'أي حاجة|كل ما ذكر|مش عارف)\s*$'
)
MAX_PICK_LONGEST = 0.35
MAX_RATIO = 1.5


def main(path='mcq.json'):
    items = json.load(open(path, encoding='utf-8'))['items']
    total = len(items)
    longest = 0
    ratio_fail = []
    placeholders = []
    for it in items:
        opts, a = it['o'], it['a']
        lens = [len(x) for x in opts]
        others = [lens[k] for k in range(len(opts)) if k != a]
        mean_other = sum(others) / len(others)
        if lens[a] == max(lens) and lens.count(max(lens)) == 1:
            longest += 1
        if mean_other and lens[a] >= MAX_RATIO * mean_other:
            ratio_fail.append(it['id'])
        for o in opts:
            if PLACEHOLDER.match(o.strip()):
                placeholders.append(it['id'])
    score = longest / total if total else 0
    print('items %d  pick-longest %.1f%%  over-ratio %d  placeholders %d'
          % (total, 100 * score, len(ratio_fail), len(placeholders)))
    ok = True
    if score > MAX_PICK_LONGEST:
        print('FAIL: pick-longest %.1f%% > %.0f%%' % (100 * score, 100 * MAX_PICK_LONGEST))
        ok = False
    if ratio_fail:
        print('FAIL: %d items with the correct option >= %.1fx the mean distractor'
              % (len(ratio_fail), MAX_RATIO))
        ok = False
    if placeholders:
        print('FAIL: %d placeholder options' % len(placeholders))
        ok = False
    if ok:
        print('PASS')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main(*sys.argv[1:]))
