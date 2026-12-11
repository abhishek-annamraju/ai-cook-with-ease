# Labels of the ingredient icon sheets, row by row (as printed). "type:" starts a row and sets its default type;
# "Label=type" overrides one cell. Types: grain dal veg fruit herb whole masala nut dairy meat oil sauce sweet liquid other.
# "Label!" marks a category fallback icon (used when nothing matches by name).
S = {
43: """
grain: Couscous; Polenta; Arborio Rice (Risotto Rice); Sushi Rice; Wild Rice; Buckwheat (Groats); Chia Seeds=nut; Hemp Seeds=nut; Flax Seeds=nut; Psyllium Husk (Isabgol)=other
other: Nutritional Yeast; Gelatin; Agar Agar (Seaweed Gel); Pectin; Xanthan Gum; Baking Yeast (Fresh); Sourdough Starter; Malt Extract=sweet; Coconut Flour=grain; Almond Flour=grain
grain: Cashew Flour; Tapioca Flour; Potato Starch; Arrowroot Flour; Quinoa Flour; Chickpea Flour (Besan - Fine); Coconut Sugar=sweet; Date Sugar=sweet; Erythritol=sweet; Monk Fruit Sweetener=sweet
sauce: Marinara Sauce; Pizza Sauce; Alfredo Sauce; Bechamel Sauce; Teriyaki Sauce; Ponzu; Yuzu Juice=liquid; Worcestershire Sauce; HP Sauce (Brown Sauce); Barbecue Sauce
sauce: Hot Sauce; Enchilada Sauce; Salsa; Guacamole; Hummus; Tzatziki; Labneh=dairy; Muhammara; Baba Ganoush; Tahini Sauce
sauce: Harissa Paste; Pesto Rosso (Red Pesto); Chimichurri; Sambal Oelek; Gochugaru (Korean Chilli Flakes)=masala; Miso Powder=other; Dashi Granules (Fish Stock)=other; Vegetable Stock (Cube)=other; Chicken Stock (Cube)=other; Beef Stock (Cube)=other
whole: Bay Leaves; Sage Leaves=herb; Marjoram=herb; Tarragon=herb; Chervil=herb; Coriander Seeds; Cumin Seeds; Caraway Seeds; Mustard Seeds (Yellow); Celery Seeds
sauce: Capers; Cornichons (Mini Pickles); Sauerkraut; Pickled Onions; Kimchi Radish (Kkakdugi); Pickled Jalapenos; Giardiniera (Pickled Veg); Relish; Mango Chutney; Cranberry Sauce
sauce: Coconut Aminos; Liquid Smoke=liquid; Marmite (Yeast Spread); Vegemite (Yeast Spread); Haricot Beans (Navy Beans)=dal; Cannellini Beans=dal; Black-Eyed Peas=dal; Split Peas (Green)=dal; Farro=grain; Spelt=grain
other: Spice Jar!; Powder!=masala; Seeds!=whole; Lentils!=dal; Grain!=grain; Leafy Herb!=herb; Vegetable!=veg; Fruit!=fruit; Dairy!=dairy; Meat/Fish!=meat; Oil!=oil; Liquid!=liquid
""",
44: """
oil: Olive Oil; Extra Virgin Olive Oil; Balsamic Vinegar=sauce; Red Wine Vinegar=sauce; Apple Cider Vinegar=sauce; White Wine Vinegar=sauce; Sherry Vinegar=sauce; Truffle Oil; Sesame Oil (Toasted); Chilli Oil=sauce
dairy: Butter (Unsalted); Salted Butter; Margarine; Ricotta; Mascarpone; Cottage Cheese; Greek Yogurt; Buttermilk; Creme Fraiche; Gorgonzola
dairy: Brie; Camembert; Blue Cheese; Halloumi; Goat Cheese; Emmental; Gruyere; Provolone; Pecorino; Ricotta Salata
meat: Bacon; Ham; Salami; Pepperoni; Prosciutto; Chorizo; Sausage; Lamb; Turkey; Duck
meat: Salmon; Tuna; Cod; Tilapia; Anchovies; Sardines; Mussels; Clams; Octopus; Lobster
veg: Artichoke Hearts; Beetroot; Fennel Bulb; Celery Root (Celeriac); Endive; Radicchio; Watercress; Frisee; Belgian Endive; Okra
veg: Arugula (Rocket); Kale; Swiss Chard; Collard Greens; Turnip Greens; Mustard Greens; Dandelion Greens; Romaine Lettuce; Butter Lettuce; Microgreens
fruit: Blueberries; Raspberries; Blackberries; Strawberries; Cranberries; Cherries; Apples; Pears; Fig; Pomegranate
nut: Pumpkin Seeds (Pepitas); Sunflower Seeds; Walnuts; Pecans; Hazelnuts; Macadamia Nuts; Pine Nuts; Brazil Nuts; Hemp Seeds; Poppy Seeds=whole
masala: Tahini (Sesame Paste)=sauce; Harissa=sauce; Za'atar; Sumac; Ras el Hanout; Baharat; Dukkah; Aleppo Pepper; Pesto=sauce; Tapenade (Olive Paste)=sauce
""",
45: """
other: Nori (Seaweed Sheets); Dried Wakame (Seaweed); Kombu (Kelp); Bonito Flakes (Katsuobushi); Miso Paste=sauce; Tofu=dairy; Tempeh; Natto (Fermented Soybeans); Gochujang (Korean Chilli Paste)=sauce; Doenjang (Korean Soybean Paste)=sauce
veg: Kimchi=sauce; Korean Radish (Mu); Mung Bean Sprouts; Soybean Sprouts; Bamboo Shoots; Water Chestnuts; Lotus Root; Chinese Cabbage (Napa); Bok Choy; Choy Sum
veg: Shiitake Mushroom; Enoki Mushroom; Oyster Mushroom; Shimeji Mushroom; Wood Ear Mushroom; King Oyster Mushroom; Daikon (White Radish); Turnip (Asian); Bean Sprout (Mung); Chinese Leek (Garlic Chives)
veg: Edamame (in Pod); Baby Corn; Snow Peas; Sugar Snap Peas; Lotus Seeds (Fresh)=nut; Gingko Nuts=nut; Taro Root; Konjac (Shirataki)=other; Mochi Rice (Glutinous Rice)=grain; Mirin (Sweet Rice Wine)=liquid
sauce: Sake (Rice Wine)=liquid; Rice Wine Vinegar; Black Vinegar (Chinkiang); Sesame Paste (Tahini); Peanut Butter; Tahini (Sesame Paste); Coconut Milk=liquid; Coconut Cream=liquid; Fish Sauce; Oyster Sauce
sauce: Thai Red Curry Paste; Thai Green Curry Paste; Thai Yellow Curry Paste; Tom Yum Paste; Tom Kha Paste; Shrimp Paste (Belacan); Tamarind Paste (Thai); Kaffir Lime Leaves=herb; Lemongrass=herb; Galangal=veg
herb: Thai Basil (Holy Basil); Vietnamese Coriander; Perilla Leaves (Shiso); Shallots=veg; Green Onions (Scallions)=veg; Garlic Chives; Pickled Ginger (Gari)=sauce; Wasabi (Horseradish Paste)=sauce; Sriracha=sauce; Chilli Garlic Sauce=sauce
sauce: Black Bean Sauce (Chinese); Miso Seaweed Paste; Toban Djan (Chilli Bean Paste); Doubanjiang (Spicy Bean Paste); XO Sauce; Five-Spice Powder=masala; Sichuan Peppercorns=whole; Dried Anchovies (Ikan Bilis)=meat; Dried Shrimp=meat; Katsuobushi Powder=other
whole: Sesame Seeds (White); Sesame Seeds (Black); Roasted Sesame (Ori Goma); Perilla Seeds; Pine Nuts=nut; Macadamia Nuts=nut; Hazelnuts=nut; Pecans=nut; Cashew Nuts (Roasted)=nut; Chia Seeds=nut
whole: Matcha (Green Tea Powder)=other; Hojicha (Roasted Tea)=other; Genmaicha (Rice Tea)=other; Vanilla Bean; Cardamom Pods (Green); Saffron (Kesar); Cinnamon Sticks (Whole); Anise Seeds; Fennel Seeds; Caraway Seeds
""",
46: """
grain: All-Purpose Flour; Bread Flour; Cake Flour; Semolina (Durum); Cornstarch; Baking Powder=other; Baking Soda=other; Yeast (Active Dry)=other; Cocoa Powder=other; Dark Chocolate=sweet
dairy: Milk Powder; Condensed Milk; Evaporated Milk; Whipping Cream; Sour Cream; Cream Cheese; Mozzarella; Cheddar; Parmesan; Feta
grain: Oats; Rolled Oats; Steel-Cut Oats; Couscous; Bulgur; Farro; Pasta; Noodles (Egg); Rice Noodles; Soba Noodles
grain: Udon Noodles; Ramen Noodles; Vermicelli (Rice); Glass Noodles (Bean); Lasagna Sheets; Tortilla; Baguette; Bread (Sliced); Pita Bread; Wraps (Flatbread)
dal: Quinoa=grain; Chickpeas (Garbanzo); Lentils (Brown); Lentils (Green); Lentils (Red); Cannellini Beans (White Beans); Black Beans; Pinto Beans; Kidney Beans; Edamame (Soybeans)
veg: Broccoli; Zucchini (Courgette); Bell Pepper; Asparagus; Artichoke; Leek; Kale; Arugula (Rocket); Iceberg Lettuce; Mixed Greens
veg: Cherry Tomato; Avocado; Mushroom (Button); Portobello Mushroom; Olives; Capers=sauce; Sun-Dried Tomatoes; Pickles (Gherkins)=sauce; Jalapeno; Roasted Red Peppers
herb: Basil; Parsley; Thyme; Rosemary; Oregano; Sage; Chives; Dill; Cilantro (Coriander); Mint
masala: Cumin Powder; Paprika; Italian Seasoning; Herbes de Provence; Cajun Spice; Chilli Flakes; Onion Powder; Garlic Powder; Smoked Paprika; Mixed Peppercorns=whole
sauce: Soy Sauce; Oyster Sauce; Hoisin Sauce; Sriracha; Chilli Oil; Rice Vinegar; Balsamic Vinegar; Worcestershire Sauce; Mayonnaise; Mustard (Dijon)
""",
47: """
dal: Yellow Moong Dal; Green Moong Dal (Split); Urad Dal (Split); Chana Dal (Split); Masoor Dal (Split); Horse Gram (Kulthi); Field Beans (Avarekalu); Hyacinth Beans (Anapakaya); Whole Chana (Black); Green Gram (Sprouted)
grain: Wheat Berries; Broken Wheat (Dalia); Barley; Quinoa; Foxtail Millet (Korra); Little Millet (Sama); Kodo Millet (Varagu); Barnyard Millet (Udalu); Proso Millet (Variga); Amaranth (Rajgira)
grain: Sago (Large); Vermicelli (Semiya); Rice Flakes (Thin Poha); Rice Flakes (Thick Poha); Flattened Rice (Aval); Puffed Rice (Murmura); Roasted Gram (Pottukadalai)=dal; Roasted Peanuts=nut; Fried Gram (Dalia)=dal; Sattu
masala: Idli Rava=grain; Dosa Rice=grain; Puliyogare Mix; Vangi Bath Mix; Bisibelebath Mix; Kootu Powder; Paruppu Podi; Ellu Podi (Sesame Powder); Podi (Chutney Powder); Molaga Podi (Chilli Podi)
other: Kala Namak (Black Salt)=sweet; Hing Water (Asafoetida Liquid)=liquid; Pickle Masala=masala; Vadagam; Vathal (Sundried Vegetables); Appalam (Papad); Vadam (Rice Fryums); Sundakkai Vathal (Turkey Berry); Manathakkai Vathal (Black Nightshade); Fenugreek Powder=masala
masala: Curry Masala; Biryani Masala; Meat Masala; Chicken Masala; Fish Masala; Tandoori Masala; Kitchen King Masala; Pav Bhaji Masala; Chole Masala; Rajma Masala
herb: Kasuri Methi (Dried Fenugreek); Dried Mint; Dried Curry Leaves; Dried Coriander Leaves; Dried Rose Petals=other; Saffron (Kesar)=whole; Pandan Leaf (Screwpine); Cinnamon Powder=masala; Cardamom Powder=masala; Clove Powder=masala
whole: Black Cardamom; Long Pepper (Pippali); Green Peppercorns; White Peppercorns; Dried Ginger (Sunth); Dry Turmeric (Kasturi Manjal); Nutmeg Powder=masala; Mace Powder=masala; Star Anise Powder=masala; Fenugreek Powder (Methi Podi)=masala
sweet: Jaggery Powder; Palm Jaggery (Karupatti); Cane Sugar (Desi); Rock Sugar (Kalkandu); Honey; Date Syrup; Nolen Gur (Date Palm Jaggery); Molasses (Black Treacle); Stevia Leaves; Palm Sugar (Panai Vellam)
herb: Ajwain Leaves (Oma Valli); Betel Leaves (Vetrilai); Neem Leaves; Tulsi Seeds (Sabja)=whole; Poppy Seed Powder (Khus Khus)=masala; Coconut Sugar=sweet; Desiccated Coconut=nut; Coconut Paste=sauce; Tamarind Paste=sauce; Tomato Puree=sauce
""",
48: """
veg: Pumpkin; Ash Gourd; Snake Gourd; Pointed Gourd; Ivy Gourd; Ash Plant; Broad Beans; Field Beans; Yardlong Beans; Whole Ivy Beans
veg: Banana Flower; Drumstick Leaves; Agathi Leaves; Thotakura; Gongura; Sorrel Leaves; Palak Leaves; Kothimeera=herb; Pudina=herb; Curry Leaf Stalk=herb
veg: Spring Onion; Leek; Celery; Cucumber; Snake Beans; Water Spinach; Lotus Stem; Lotus Seeds=nut; Tapioca; Sweet Potato
fruit: Raw Mango; Ripe Mango; Tamarind; Jaggery=sweet; Sugar=sweet; Rock Salt=sweet; Salt=sweet; Lemon; Lime; Amla
fruit: Pomegranate; Guava; Papaya; Jackfruit; Custard Apple; Sapota; Fig; Dates=nut; Raisins=nut; Cashew=nut
nut: Almond; Pistachio; Walnut; Peanut; Lotus Seeds (Makhana); Chia Seeds; Flax Seeds; Sunflower Seeds; Pumpkin Seeds; Melon Seeds
dairy: Ghee=oil; Butter; Paneer; Curd; Milk; Buttermilk; Cream; Malai; Cheese; Khoa
meat: Chicken; Mutton; Beef; Fish; Prawns; Egg; Egg White; Egg Yolk; Crab; Squid
oil: Coconut Oil; Sesame Oil; Groundnut Oil; Sunflower Oil; Mustard Oil; Olive Oil; Gingelly Oil; Rice Bran Oil; Canola Oil; Vegetable Oil
liquid: Water; Coconut Milk; Coconut Water; Lemon Juice; Tamarind Water; Buttermilk Water; Rose Water; Kewra Water; Vinegar=sauce; Soy Sauce=sauce
""",
49: """
dal: Toor Dal; Chana Dal; Moong Dal; Masoor Dal; Urad Dal; Moth Dal; Kulthi Dal; Rajma; Lobia; Kabuli Chana
grain: Whole Moong=dal; Whole Urad=dal; Whole Masoor=dal; Green Peas=veg; Basmati Rice; Sona Masoori Rice; Brown Rice; Poha; Sabudana; Ragi
grain: Jowar; Bajra; Ragi Flour; Besan; Rice Flour; Maida; Atta; Sooji; Corn Flour; Arrowroot
masala: Turmeric; Red Chilli Powder; Coriander Powder; Cumin Powder; Garam Masala; Sambar Powder; Rasam Powder; Chaat Masala; Amchur Powder; Asafoetida
whole: Mustard Seeds; Cumin Seeds; Coriander Seeds; Fenugreek Seeds; Fennel Seeds; Nigella Seeds; Carom Seeds; Sesame Seeds; Poppy Seeds; Ajwain
whole: Cardamom; Cloves; Cinnamon; Bay Leaf; Black Pepper; Star Anise; Nutmeg; Mace; Javitri; Stone Flower
herb: Dried Red Chilli=whole; Green Chilli=veg; Kashmiri Chilli=whole; Curry Leaves; Coriander Leaves; Mint Leaves; Holy Basil; Dill Leaves; Fenugreek Leaves; Spinach=veg
veg: Onion; Tomato; Potato; Brinjal; Ladyfinger; Bottle Gourd; Ridge Gourd; Bitter Gourd; Drumstick; Plantain
veg: Carrot; Beetroot; Radish; Turnip; Cauliflower; Cabbage; Broccoli; Capsicum; Green Beans; Cluster Beans
veg: Peas Pods; Mushroom; Sweet Corn; Raw Banana; Yam; Colocasia; Arbi; Ginger; Garlic; Coconut=fruit
""",
}
