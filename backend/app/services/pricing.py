from decimal import ROUND_HALF_UP, Decimal


def calculate_price_paise(weight_kg: Decimal) -> int:
    """Calculate Rs 50 + Rs 30/kg in paise without using floating-point money."""
    weight = Decimal(weight_kg)
    if weight <= 0 or weight > 50:
        raise ValueError("Weight must be greater than 0 kg and at most 50 kg.")
    price_paise = Decimal(5000) + Decimal(3000) * weight
    return int(price_paise.quantize(Decimal(1), rounding=ROUND_HALF_UP))
