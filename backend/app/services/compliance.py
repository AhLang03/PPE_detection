# backend/app/services/compliance.py

from typing import List, Set

# Hardcoded station rules (code -> requirements + special case)
STATION_RULES = {
    "ENT": {
        # normal workers:  must have all three
        "normal": {"safety_helmet", "good_strap", "safety_boots"},
        # special case: motorcycle riders only need helmet + boots
        "special": {
            "trigger_item": "motorcycle_helmets",
            "required": {"motorcycle_helmets", "safety_boots"}
        }
    },
    "CLN": {
        "normal": {"safety_helmet", "good_strap", "safety_boots", "face_mask"},
    },
    "CUT": {
        "normal": {"denim_jacket", "safety_helmet", "good_strap",
                   "safety_boots", "safety_gloves", "weld_helmet"},
    },
    "HGT": {
        "normal": {"safety_helmet", "good_strap", "safety_boots", "safety_belt"},
    },
}

def get_missing_ppe(station_code: str, detected_items: List[str]) -> List[str]:
    """
    Return list of missing PPE class names.
    Returns empty list if 'person' not detected or station unknown.
    """
    if "person" not in detected_items:
        return []

    detected_set = set(detected_items)
    rules = STATION_RULES.get(station_code)
    if not rules:
        return []

    required = rules["normal"]

    special = rules.get("special")
    if special and special["trigger_item"] in detected_set:
        required = special["required"]

    missing = []
    for item in required:
        if item == "good_strap":
            # ✅ Condition 3 — good_strap is satisfied if detected
            # in ANY accumulated frame, handled by track['ppe_items']
            # so only mark missing if truly never seen
            if item not in detected_set:
                missing.append(item)
        else:
            if item not in detected_set:
                missing.append(item)

    return missing