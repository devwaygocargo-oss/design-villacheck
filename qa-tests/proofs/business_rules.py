"""Check grant ranking, time intervals and monetary rounding over all finite numeric values.
Run with Python and SymPy. No database, network access or application dependency.
"""
from itertools import product
from sympy import And, Not, Or, false, symbols, true
from sympy.logic.inference import satisfiable


def prove(statement, label):
    witness = satisfiable(Not(statement), use_lra_theory=True)
    if witness is not False:
        raise AssertionError((label, witness))


def equal(a, b):
    return And(a <= b, b <= a)


def preferred(a, b):
    active_a, start_a, position_a = a
    active_b, start_b, position_b = b
    if active_a != active_b:
        return true if active_a else false
    return Or(start_a > start_b, And(equal(start_a, start_b), position_a <= position_b))


def prove_grant_order():
    starts = symbols("sa sb sc", real=True)
    positions = symbols("ia ib ic", real=True)
    for flags in product((False, True), repeat=3):
        a, b, c = zip(flags, starts, positions)
        ab, ba, bc, ac = preferred(a, b), preferred(b, a), preferred(b, c), preferred(a, c)
        prove(Or(ab, ba), "total")
        prove(Or(Not(And(ab, bc)), ac), "transitive")
        prove(Or(Not(And(ab, ba)), And(equal(a[1], b[1]), equal(a[2], b[2]))), "equal priority only")
    start, end, now = symbols("start end now", real=True)
    active = And(start < end, Not(now < start), now < end)
    in_window = And(start <= now, now < end)
    prove(And(Or(Not(active), in_window), Or(Not(in_window), active)), "half-open interval")



def prove_rounding():
    # For positive denominator d, integer division leaves an exact remainder 0 <= r < d.
    # In units of 1/d satang, rounding down errs by r and rounding up errs by d-r.
    r, d = symbols("r d", real=True)
    domain = And(d > 0, r >= 0, r < d)
    for mode in ("DOWN", "HALF_UP", "HALF_EVEN"):
        for quotient_is_odd in (False, True):
            at_tie = mode == "HALF_UP" or mode == "HALF_EVEN" and quotient_is_odd
            up = false if mode == "DOWN" else Or(2*r > d, And(equal(2*r, d), at_tie))
            if mode == "DOWN":
                bound = And(Not(up), r >= 0, r < d)
            else:
                bound = And(Or(Not(up), 2*(d-r) <= d), Or(up, 2*r <= d))
            prove(Or(Not(domain), bound), mode + " rounding error")
    net, vat, total = symbols("net vat total", integer=True)
    prove(equal((total-vat)+vat, total), "inclusive conservation")
    prove(equal((net+vat)-net, vat), "exclusive conservation")


if __name__ == "__main__":
    prove_grant_order()
    prove_rounding()
    print("33 symbolic obligations hold for the grant, interval and rounding models.")
