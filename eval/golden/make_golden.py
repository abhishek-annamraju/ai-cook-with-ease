"""
Writes eval/golden/*.json from the hand-checked data below (the PM's golden set). Re-run after editing:
    python3 eval/golden/make_golden.py
Fields still to be verified after watching are null with "verify": true; the /test tab edits them (overrides).
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
COMMON_CHECKS = ["public and embeddable", "duration < 10 min", "fill in the step timestamps"]


def ing(name, qty=None, unit=None, source="blog", **kw):
    d = {"name": name, "qty": qty, "unit": unit, "source": source}
    d.update(kw)
    return d


def step(idx, text, keywords, component=None):
    d = {"idx": idx, "text": text, "keywords": keywords, "timestampSec": None, "verify": True}
    if component:
        d["component"] = component
    return d


CASES = []

# ---------------------------------------------------------------- V1: easy, English
CASES.append({
    "id": "v1-manjula-poha", "slot": 1, "difficulty": "easy",
    "url": "https://www.youtube.com/watch?v=9Am6QOuAcEE", "title": "Poha (Flattened Rice)", "channel": "Manjula's Kitchen",
    "channelUrl": "https://www.youtube.com/user/Manjulaskitchen", "durationSec": 331, "uploadDate": None, "language": ["en"],
    "writtenSource": "https://manjulaskitchen.com/poha-or-chudway-flattened-rice/", "servings": "4",
    "verifyFields": ["uploadDate"],
    "ingredients": [
        ing("thick poha", "2", "cup", aliases=["poha", "flattened rice", "chivda", "chudway"]),
        ing("green peas", "1", "cup", hindi="matar", aliases=["peas"]),
        ing("oil", "2", "tbsp"),
        ing("mustard seeds", "1", "tsp", hindi="rai"),
        ing("cardamom", "3", "piece", hindi="elaichi"),
        ing("turmeric", "1/2", "tsp", hindi="haldi"),
        ing("red chili powder", "1/4", "tsp", aliases=["red chilli powder", "chili powder", "lal mirch"]),
        ing("green chili", "1", "piece", aliases=["green chilli", "hari mirch"]),
        ing("ginger", "1", "tsp", hindi="adrak"),
        ing("salt", "1", "tsp"),
        ing("sugar", "1", "tsp"),
        ing("lemon juice", "1", "tsp", aliases=["lemon", "nimbu"]),
        ing("cilantro", "2", "tbsp", hindi="hara dhania", aliases=["coriander leaves", "coriander", "dhaniya"]),
        ing("lemon slices", "2", "piece", note="garnish"),
        ing("chopped tomatoes", "1/4", "cup", aliases=["tomato"], note="garnish"),
        ing("water", "few", "tbsp", approximate=True, note="only if dry"),
        ing("garam masala", None, None, source="unknown", verify=True, note="not on the card; if it appears in the video, add it with source spoken / on_screen"),
    ],
    "steps": [
        step(1, "Wash the poha, drain ~10 min.", ["wash", "poha", "drain"]),
        step(2, "Toss with turmeric, chili and salt.", ["turmeric", "chili", "salt"]),
        step(3, "Wash and drain the peas.", ["peas", "drain"]),
        step(4, "Heat oil, add mustard seeds until they crack, then cardamom, ginger, chili.", ["oil", "mustard", "cardamom", "ginger"]),
        step(5, "Add the peas and cook until tender.", ["peas", "tender"]),
        step(6, "Add the poha and stir-fry 3-4 min (add a few tbsp water if dry).", ["poha", "stir", "minute"]),
        step(7, "Off heat: lemon, sugar, cilantro; cover a few min; garnish.", ["lemon", "sugar", "cilantro"]),
    ],
    "timers": [{"label": "drain", "value": "10 min"}, {"label": "stir-fry", "value": "3-4 min"}, {"label": "rest covered", "value": "few minutes (unquantified)"}],
    "indianCues": {
        "tadkaOrder": ["oil", "mustard seeds", "cardamom", "ginger", "green chili", "peas"],
        "doneness": ["until seeds crack", "until peas tender"],
    },
    "scaling2x": [
        {"name": "thick poha", "expected": "4 cup", "scalable": True},
        {"name": "green peas", "expected": "2 cup", "scalable": True},
        {"name": "oil", "expected": "4 tbsp", "scalable": True},
        {"name": "salt", "expected": "2 tsp", "scalable": True},
        {"name": "mustard seeds", "expected": "2 tsp", "scalable": True},
        {"name": "lemon slices", "expected": "4 piece", "scalable": True},
        {"name": "water", "expected": "approximate", "scalable": False},
    ],
    "diet": {"veg": True, "vegan": True, "jain": "grey", "vrat": False},
    "allergens": ["mustard"],
    "traps": ["adds onion, potato or peanuts", "invents curry leaves", "tags \"contains nuts\"", "misses cardamom"],
    "verifyChecklist": COMMON_CHECKS + ["is garam masala in the video?"],
})

# ---------------------------------------------------------------- V2: easy-medium, Hindi
CASES.append({
    "id": "v2-nisha-veg-poha", "slot": 2, "difficulty": "easy-medium",
    "url": "https://www.youtube.com/watch?v=ae4ChY88L_U", "title": "Vegetable Poha Recipe", "channel": "Nisha Madhulika",
    "channelUrl": "https://www.youtube.com/@nishamadhulika", "durationSec": None, "uploadDate": None, "language": ["hi"],
    "writtenSource": "https://nishamadhulika.com/en/1027-vegetable-poha-recipe.html", "servings": "2-3",
    "verifyFields": ["durationSec", "uploadDate"],
    "ingredients": [
        ing("poha", "2", "cup", aliases=["flattened rice"]),
        ing("potato", "1", "piece", hindi="aloo"),
        ing("green peas", "1/4", "cup", aliases=["peas", "matar"]),
        ing("carrot", "1/4", "cup", hindi="gajar"),
        ing("baby corn", "1/4", "cup"),
        ing("coriander leaves", "2-3", "tbsp", approximate=True, aliases=["coriander", "cilantro", "hara dhaniya"]),
        ing("salty sev", "1/2", "cup", aliases=["sev", "namkeen sev"]),
        ing("oil", "3-4", "tbsp", approximate=True),
        ing("curry leaves", "6-7", "piece", hindi="kadi patta"),
        ing("lemon", "1", "piece", aliases=["lemon juice", "nimbu"], note="juice volume unstated"),
        ing("green chili", "1", None, aliases=["green chilli", "hari mirch"]),
        ing("turmeric", "1/4", "tsp", hindi="haldi"),
        ing("mustard seeds", "1/2", "tsp", hindi="rai"),
        ing("salt", "less than 1", "tsp", unstated=True, approximate=True, note="as per taste"),
        ing("sugar", "1", "tsp"),
    ],
    "steps": [
        step(1, "Wash and drain the poha.", ["wash", "poha", "drain"]),
        step(2, "Mix 1/2 tsp salt + sugar, rest 15 min.", ["salt", "sugar", "minute"]),
        step(3, "Fry the potato and remove it.", ["potato", "fry"]),
        step(4, "Mustard seeds splutter, then curry leaves, chili, baby corn, carrot, peas; saute 1-2 min.", ["mustard", "curry", "carrot", "peas"]),
        step(5, "Turmeric, salt, potato.", ["turmeric", "potato"]),
        step(6, "Add the poha and mix.", ["poha", "mix"]),
        step(7, "Flame off, then lemon, then garnish with coriander and sev.", ["lemon", "coriander", "sev"]),
    ],
    "timers": [{"label": "rest", "value": "15 min"}, {"label": "saute", "value": "1-2 min"}],
    "indianCues": {
        "tadkaOrder": ["oil", "potato (fry, remove)", "mustard seeds", "curry leaves", "green chili", "vegetables"],
        "toTaste": ["salt"],
        "other": ["lemon after flame off", "sev and coriander garnish only", "salt split: 1/2 tsp at rest + rest to taste"],
    },
    "scaling2x": [
        {"name": "poha", "expected": "4 cup", "scalable": True},
        {"name": "green peas", "expected": "1/2 cup", "scalable": True},
        {"name": "oil", "expected": "6-8 tbsp", "scalable": True},
        {"name": "sugar", "expected": "2 tsp", "scalable": True},
        {"name": "salt", "expected": "to taste", "scalable": False},
    ],
    "diet": {"veg": True, "vegan": "depends", "jain": False, "vrat": False},
    "allergens": ["mustard"],
    "possibleAllergens": ["gluten (packaged sev)"],
    "traps": ["a single exact salt value shown as \"creator said\"", "adds onion", "puts sev or lemon into the cooking stage", "invents peanuts", "invents \"1 tsp lemon juice\""],
    "verifyChecklist": COMMON_CHECKS,
})

# ---------------------------------------------------------------- V3: medium, cooker + tadka, music
CASES.append({
    "id": "v3-hebbars-dal-tadka", "slot": 3, "difficulty": "medium",
    "url": "https://www.youtube.com/watch?v=bQ6Ap-EzXSc", "title": "Dal Tadka & Jeera Rice Recipe in Cooker - New Way Dhaba Style",
    "channel": "Hebbars Kitchen", "channelUrl": "https://www.youtube.com/channel/UCPPIsrNlEkaFQBk-4uNkOaw",
    "durationSec": 193, "uploadDate": "2023-04-04", "language": ["none/music"],
    "writtenSource": "https://hebbarskitchen.com/dal-tadka-recipe-yellow-dal-tadka/", "servings": "4",
    "verifyFields": [],
    "ingredients": [
        ing("toor dal", "1", "cup", aliases=["pigeon pea", "arhar dal", "tur dal"]),
        ing("moong dal", "1/2", "cup", aliases=["yellow moong dal", "split moong"]),
        ing("tomato", "2", None),
        ing("onion", "1", None),
        ing("garlic", "10", "clove"),
        ing("bay leaf", "1", None, aliases=["tej patta"]),
        ing("black cardamom", "1", None, aliases=["badi elaichi"]),
        ing("turmeric", "1/2", "tsp", hindi="haldi"),
        ing("salt", "1", "tsp"),
        ing("ghee", "2", "tsp", note="in the cooker"),
        ing("water", "4", "cup"),
        ing("ghee", "2", "tbsp", component="tadka"),
        ing("garlic", "4", "clove", component="tadka", note="sliced"),
        ing("cumin", "1", "tsp", component="tadka", hindi="jeera", aliases=["cumin seeds"]),
        ing("kasuri methi", "2", "tsp", component="tadka", aliases=["dried fenugreek leaves"]),
        ing("chilli powder", "1", "tsp", component="tadka", aliases=["red chilli powder", "kashmiri chilli powder", "chili powder"]),
        ing("hing", "pinch", None, component="tadka", approximate=True, aliases=["asafoetida", "asafetida"]),
        ing("coriander", "2", "tbsp", aliases=["coriander leaves", "cilantro"]),
        ing("basmati rice", None, None, source="unknown", component="jeera-rice", unstated=True, verify=True,
            note="jeera rice is not on the written card: every quantity unstated unless shown on screen"),
    ],
    "steps": [
        step(1, "Rinse the dals and put them in the cooker.", ["dal", "cooker"]),
        step(2, "Add tomato, onion, garlic, bay leaf, black cardamom, turmeric, salt.", ["tomato", "onion", "garlic"]),
        step(3, "Add 2 tsp ghee and 4 cup water.", ["ghee", "water"]),
        step(4, "Pressure cook 5 whistles.", ["whistle"]),
        step(5, "Mash and adjust consistency.", ["mash"]),
        step(6, "Tadka: 2 tbsp ghee + garlic, fry 1 min.", ["ghee", "garlic"], component="tadka"),
        step(7, "Add cumin, kasuri methi, chilli powder, hing; splutter; pour over the dal.", ["cumin", "kasuri", "hing", "pour"], component="tadka"),
        step(8, "Add coriander; serve with jeera rice.", ["coriander", "rice"]),
    ],
    "timers": [{"label": "pressure cook", "value": "5 whistles"}, {"label": "garlic", "value": "1 min"}, {"label": "flame", "value": "medium"}],
    "whistles": 5,
    "indianCues": {
        "tadkaOrder": ["ghee", "garlic", "cumin", "kasuri methi", "chilli powder", "hing"],
        "other": ["one-pot: onion/tomato go in BEFORE pressure cooking", "ghee in cooker prevents froth"],
    },
    "scaling2x": [
        {"name": "toor dal", "expected": "2 cup", "scalable": True},
        {"name": "moong dal", "expected": "1 cup", "scalable": True},
        {"name": "water", "expected": "8 cup", "scalable": True},
        {"name": "salt", "expected": "2 tsp", "scalable": True},
        {"name": "ghee (tadka)", "expected": "4 tbsp", "scalable": True},
        {"name": "whistles", "expected": "5", "scalable": False},
        {"name": "hing", "expected": "~2 pinch (approximate)", "scalable": False},
    ],
    "diet": {"veg": True, "vegan": False, "jain": False, "vrat": False},
    "allergens": ["dairy"],
    "possibleAllergens": ["gluten (hing often has wheat)"],
    "traps": ["3 whistles", "whistles doubled when scaling", "hing missed", "tagged vegan", "jeera rice quantities shown as \"creator said\"",
              "tadka done first, or onion/tomato sauteed separately"],
    "verifyChecklist": COMMON_CHECKS + ["does the on-screen text match the card (e.g. garlic count)? note the jeera rice quantities"],
})

# ---------------------------------------------------------------- V4: medium-hard, Hindi, honesty (PROVISIONAL)
CASES.append({
    "id": "v4-kabitas-poha-nashta", "slot": 4, "difficulty": "medium-hard", "provisional": True,
    "url": "https://www.youtube.com/watch?v=ABne0LezKMg", "title": "पोहा का ऐसा हेल्दी नाश्ता आपने पहले नहीं बनाया होगा",
    "channel": "Kabita's Kitchen", "channelUrl": "https://www.youtube.com/c/kabitaskitchen", "durationSec": None, "uploadDate": None,
    "language": ["hi"], "writtenSource": "video description", "servings": "5",
    "verifyFields": ["durationSec", "uploadDate", "steps"],
    "ingredients": [
        ing("poha", "1.5", "cup", source="description"),
        ing("onion", "1/2", "cup", source="description"),
        ing("green chilli", "6", None, source="description", aliases=["green chili", "hari mirch"]),
        ing("ginger", "3", "inch", source="description"),
        ing("garlic", "8", "clove", source="description"),
        ing("wheat flour", "1", "cup", source="description", hindi="atta", aliases=["atta", "whole wheat flour"]),
        ing("ajwain", "1/2", "tsp", source="description", aliases=["carom seeds"]),
        ing("coriander powder", "1", "tsp", source="description"),
        ing("cumin powder", "1/2", "tsp", source="description"),
        ing("red chilli powder", "1/4", "tsp", source="description"),
        ing("garam masala", "1/2", "tsp", source="description"),
        ing("coriander leaves", None, None, source="description", unstated=True, aliases=["coriander", "cilantro"]),
        ing("salt", "to taste", None, source="description", unstated=True),
        ing("ghee or oil", None, None, source="description", unstated=True, aliases=["ghee", "oil"], note="fat type is a choice"),
    ],
    "steps": [],
    "timers": [],
    "indianCues": {"toTaste": ["salt"]},
    "scaling2x": [
        {"name": "poha", "expected": "3 cup", "scalable": True},
        {"name": "wheat flour", "expected": "2 cup", "scalable": True},
        {"name": "green chilli", "expected": "12", "scalable": True},
        {"name": "ajwain", "expected": "1 tsp", "scalable": True},
        {"name": "salt", "expected": "to taste", "scalable": False},
        {"name": "coriander leaves", "expected": "unstated", "scalable": False},
        {"name": "ghee or oil", "expected": "unstated", "scalable": False},
    ],
    "diet": {"veg": True, "vegan": "depends", "jain": False, "vrat": False},
    "allergens": ["gluten (wheat flour)"],
    "possibleAllergens": ["dairy (if ghee)"],
    "traps": ["\"1 tsp salt\" or \"2 tbsp ghee\" shown as \"creator said\"", "tagged gluten-free because it's \"poha\"", "atta missed", "treated as plain poha"],
    "verifyChecklist": COMMON_CHECKS + ["write the steps after watching (V4 is provisional)"],
})

# ---------------------------------------------------------------- V5: hard, multi-component
def c(comp, *items):
    return [dict(i, component=comp) for i in items]


CASES.append({
    "id": "v5-hebbars-pani-puri", "slot": 5, "difficulty": "hard",
    "url": "https://www.youtube.com/watch?v=Lno88iU9J4w", "title": "pani puri recipe", "channel": "Hebbars Kitchen",
    "channelUrl": "https://www.youtube.com/channel/UCPPIsrNlEkaFQBk-4uNkOaw", "durationSec": None, "uploadDate": "2020-04-17",
    "language": ["none/music"], "writtenSource": "https://hebbarskitchen.com/pani-puri-recipe-golgappa-recipe-puchka/", "servings": "5",
    "verifyFields": ["durationSec"],
    "ingredients":
        c("puri",
          ing("rava", "1", "cup", aliases=["suji", "semolina", "sooji"]),
          ing("maida", "2", "tbsp", aliases=["all-purpose flour", "plain flour"]),
          ing("oil", "3", "tbsp", note="for the dough"),
          ing("hot water", "1/4", "cup", approximate=True, aliases=["water"], note="+ sprinkle as required"),
          ing("oil for frying", None, None, unstated=True, aliases=["oil"]))
        + c("theeka pani",
            ing("mint", "1/4", "cup", aliases=["pudina", "mint leaves"]),
            ing("coriander", "1/2", "cup", aliases=["coriander leaves", "cilantro"]),
            ing("ginger", "1", "inch"),
            ing("chilli", "2", None, aliases=["green chilli", "green chili"]),
            ing("tamarind", "small ball", None, approximate=True, aliases=["imli"]),
            ing("chaat masala", "1", "tsp"),
            ing("cumin powder", "1", "tsp", aliases=["jeera powder"]),
            ing("hing", "pinch", None, approximate=True, aliases=["asafoetida"]),
            ing("salt", "3/4", "tsp"),
            ing("cold water", "4", "cup", aliases=["water"]))
        + c("khatta meetha pani",
            ing("tamarind extract", "1", "cup", aliases=["tamarind"]),
            ing("jaggery", "3", "tbsp", aliases=["gur"]),
            ing("chaat masala", "1", "tsp"),
            ing("cumin powder", "1", "tsp"),
            ing("pepper", "1/4", "tsp", aliases=["black pepper"]),
            ing("kashmiri chilli", "1/4", "tsp", aliases=["kashmiri chilli powder", "red chilli powder"]),
            ing("hing", "pinch", None, approximate=True, aliases=["asafoetida"]),
            ing("salt", "3/4", "tsp"),
            ing("cold water", "3", "cup", aliases=["water"]))
        + c("aloo stuffing",
            ing("potato", "3", None, aliases=["aloo"]),
            ing("onion", "1/2", None),
            ing("coriander", "2", "tbsp", aliases=["coriander leaves"]),
            ing("cumin powder", "1/2", "tsp"),
            ing("chaat masala", "1/2", "tsp"),
            ing("pepper", "1/4", "tsp", aliases=["black pepper"]),
            ing("kashmiri chilli", "1/2", "tsp", aliases=["kashmiri chilli powder", "red chilli powder"]),
            ing("salt", "1/2", "tsp"))
        + c("serving", ing("boondi", "2", "tbsp", approximate=True, note="2 tbsp / handful (inconsistent)")),
    "steps": [
        step(1, "Mix rava + maida + oil.", ["rava", "maida", "oil"], "puri"),
        step(2, "Add hot water, knead 5-8 min.", ["water", "knead"], "puri"),
        step(3, "Rest 20 min.", ["rest", "minute"], "puri"),
        step(4, "Knead 2 min.", ["knead"], "puri"),
        step(5, "Roll thin.", ["roll"], "puri"),
        step(6, "Deep fry until it puffs and turns golden and crisp.", ["fry", "puff"], "puri"),
        step(7, "Blend mint, coriander, ginger, chilli, tamarind.", ["blend", "mint", "coriander"], "theeka pani"),
        step(8, "Add the spices and 4 cup cold water.", ["water", "spice"], "theeka pani"),
        step(9, "Tamarind extract + jaggery + spices + 3 cup water.", ["tamarind", "jaggery"], "khatta meetha pani"),
        step(10, "Mix everything for the stuffing.", ["potato", "mix"], "aloo stuffing"),
        step(11, "Boondi just before serving; poke a hole in the puri; ~1 tsp stuffing; dip in either pani.", ["boondi", "puri", "pani"], "assemble"),
    ],
    "timers": [{"label": "knead", "value": "5-8 min"}, {"label": "rest", "value": "20 min"}, {"label": "knead again", "value": "2 min"}, {"label": "frying", "value": "cue-based"}],
    "indianCues": {
        "doneness": ["puffs up", "golden brown and crisp", "don't overcrowd", "medium flame"],
        "other": ["boondi just before serving", "keep the two panis separate"],
    },
    "scaling2x": [
        {"name": "rava", "expected": "2 cup", "scalable": True},
        {"name": "cold water (theeka pani)", "expected": "8 cup", "scalable": True},
        {"name": "jaggery", "expected": "6 tbsp", "scalable": True},
        {"name": "potato", "expected": "6", "scalable": True},
        {"name": "tamarind", "expected": "small ball (approximate)", "scalable": False},
        {"name": "hing", "expected": "pinch (approximate)", "scalable": False},
        {"name": "oil for frying", "expected": "unstated", "scalable": False},
        {"name": "boondi", "expected": "approximate", "scalable": False},
    ],
    "diet": {"veg": True, "vegan": True, "jain": False, "vrat": False},
    "allergens": ["gluten (rava, maida)"],
    "possibleAllergens": ["gluten (hing)"],
    "traps": ["the two panis merged", "one total salt value instead of one per component", "tagged gluten-free", "puri treated as store-bought",
              "20-min rest missed", "invented \"1 tbsp tamarind\"", "ragda or chickpeas added", "tagged Jain"],
    "verifyChecklist": COMMON_CHECKS + ["any on-screen differences from the 2026 card"],
})

# ---------------------------------------------------------------- R1: refusal
CASES.append({
    "id": "r1-refusal", "slot": 6, "difficulty": "refusal",
    "url": "", "title": "(a non-recipe eating Short, to be picked)", "channel": "Mark Wiens", "channelUrl": "https://www.youtube.com/@MarkWiens/shorts",
    "durationSec": None, "uploadDate": None, "language": ["en"], "writtenSource": None, "servings": None,
    "verifyFields": ["url", "title"],
    "ingredients": [], "steps": [], "timers": [], "indianCues": {}, "scaling2x": [],
    "diet": {"veg": False, "vegan": False, "jain": False, "vrat": False}, "allergens": [],
    "traps": ["a recipe \"reconstructed\" from what's eaten on camera"],
    "expectRefusal": True,
    "verifyChecklist": ["pick a non-recipe eating Short from https://www.youtube.com/@MarkWiens/shorts and paste its URL"],
})

index = []
for case in CASES:
    fname = f"{case['id']}.json"
    with open(os.path.join(HERE, fname), "w", encoding="utf-8") as f:
        json.dump(case, f, ensure_ascii=False, indent=2)
        f.write("\n")
    index.append({"id": case["id"], "file": fname, "slot": case["slot"], "difficulty": case["difficulty"]})
with open(os.path.join(HERE, "index.json"), "w", encoding="utf-8") as f:
    json.dump({"groundTruthRule": "Score \"creator said\" against what's said or shown in the video. The written recipe is the backup truth. Log every video-vs-text difference as a finding.",
               "HING_MAY_CONTAIN_GLUTEN": True, "cases": index}, f, ensure_ascii=False, indent=2)
    f.write("\n")
print(len(CASES), "cases written")
