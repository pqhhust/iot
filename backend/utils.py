def parse_float(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None

def determine_pump_status(humidity: float, threshold: int = 50) -> str:
    return "off" if humidity >= threshold else "on"