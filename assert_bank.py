# -*- coding: utf-8 -*-
"""Publish gate for the MCQ bank.

Two measures of the length tell, both reported:

  strict  — argmax(option length) == the correct index (first max wins, so a tie
            counts only for the option that happens to come first). This is the
            number the reviewer computes; it is sensitive to option order, which is
            now randomised per item.
  tie     — the correct option is among the longest, ties included. The stricter,
            order-independent version.

Reported whole-bank, for items added since the last expansion, and per topic.
The over-ratio measure (correct >= 1.5x the mean of the other three) is unchanged.

Publishing is blocked while strict is above 35% bank-wide or above 45% in any topic.

Usage: python3 assert_bank.py bank.json
"""
import json, re, sys

PLACEHOLDER = re.compile(
    r'^(?:أي قيمة|أي عمق|أي مسافة|بدون|مفيش|لا توجد|صفر|مش مهم|غير معرّف|'
    r'غير فعّال|مستحيل|بيجمّد|مش متأكد|كل ما سبق|لا شيء مما سبق|غير ذلك|'
    r'أي حاجة|كل ما ذكر|مش عارف)\s*$'
)
MAX_BANK = 0.35
MAX_TOPIC = 0.45
MAX_RATIO = 1.5
NEW_FLOOR = {'FIRE': 394, 'HVAC': 281, 'PLUMB': 94}


def is_new(it):
    # IDs now carry the source page (HV-P11-01, FF-I01-04); anything that does not
    # parse as the old numeric form counts as new, which is the safe direction.
    try:
        prefix, num = it['id'].split('-')[0], int(it['id'].split('-')[1])
    except (ValueError, IndexError):
        return True
    return num >= NEW_FLOOR.get(prefix, 10 ** 9)


def strict_hit(it):
    lens = [len(x) for x in it['o']]
    return lens.index(max(lens)) == it['a']


def tie_hit(it):
    lens = [len(x) for x in it['o']]
    return lens[it['a']] == max(lens)


def pct(a, b):
    return (100.0 * a / b) if b else 0.0


def main(path='bank.json'):
    items = json.load(open(path, encoding='utf-8'))['items']
    total = len(items)
    new = [it for it in items if is_new(it)]
    topics = {}
    for it in items:
        topics.setdefault(it['topic'], []).append(it)

    ratio_fail, placeholders = [], []
    for it in items:
        lens = [len(x) for x in it['o']]
        a = it['a']
        others = [lens[k] for k in range(len(lens)) if k != a]
        mean_other = sum(others) / len(others)
        if mean_other and lens[a] >= MAX_RATIO * mean_other:
            ratio_fail.append(it['id'])
        for o in it['o']:
            if PLACEHOLDER.match(o.strip()):
                placeholders.append(it['id'])

    s_bank = sum(1 for it in items if strict_hit(it))
    t_bank = sum(1 for it in items if tie_hit(it))
    s_new = sum(1 for it in new if strict_hit(it))
    t_new = sum(1 for it in new if tie_hit(it))

    print('items %d' % total)
    print('strict  bank %.1f%% (%d/%d)   added today %.1f%% (%d/%d)'
          % (pct(s_bank, total), s_bank, total, pct(s_new, len(new)), s_new, len(new)))
    print('tie     bank %.1f%% (%d/%d)   added today %.1f%% (%d/%d)'
          % (pct(t_bank, total), t_bank, total, pct(t_new, len(new)), t_new, len(new)))
    print('per topic (strict / tie):')
    for t in sorted(topics):
        lst = topics[t]
        print('  %-18s %5.1f%% / %5.1f%%  (%d items)'
              % (t, pct(sum(1 for it in lst if strict_hit(it)), len(lst)),
                 pct(sum(1 for it in lst if tie_hit(it)), len(lst)), len(lst)))
    print('over-ratio (correct >= %.1fx the others) %d' % (MAX_RATIO, len(ratio_fail)))
    print('placeholders %d' % len(placeholders))

    ok = True
    if pct(s_bank, total) > 100 * MAX_BANK:
        print('FAIL: strict bank %.1f%% > %.0f%%' % (pct(s_bank, total), 100 * MAX_BANK))
        ok = False
    for t in sorted(topics):
        lst = topics[t]
        if pct(sum(1 for it in lst if strict_hit(it)), len(lst)) > 100 * MAX_TOPIC:
            print('FAIL: strict topic %s %.1f%% > %.0f%%'
                  % (t, pct(sum(1 for it in lst if strict_hit(it)), len(lst)), 100 * MAX_TOPIC))
            ok = False
    if placeholders:
        print('FAIL: %d placeholder options' % len(placeholders))
        ok = False
    if ok:
        print('PASS')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main(*sys.argv[1:]))
