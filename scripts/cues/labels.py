# "Label | note" per tile, 8 rows x 8 per sheet. "-" = skip (garbled label or duplicate of another sheet).
S = {}
S[23] = """Sauce – very thin|runny, pours easily;Sauce – thin|pouring, light;Sauce – medium|light coating;Sauce – thick|coats the spoon;Reduction glaze|thick, glossy;Glaze on food|shiny and even;Pan sauce|deglazed and glossy;Sauce broken|separated, oily
Drizzling|thin lines;Swirling|sauce swirl;Dollop|soft mound;Piping|controlled shape;Spreading|even layer;Brushing|even coat;Tossing|coat evenly;Folding|gentle mix
Resting meat|5–15 minutes;Sliced after resting|juicy and even;Rested chicken|juicy, not dry;Rested fish|flaky and moist;Rare|about 50°C;Medium-rare|about 57°C;Medium|about 63°C;Well-done|about 71°C
Crisp|crunchy, golden;Crisp edges|soft inside;Caramelised|golden, sweet;Charred|smoky, darkened;Tender-crisp|cooked, still firm;Wilted|soft and reduced;Creamy mash|smooth and rich;Al dente|firm bite
Soggy|soft, oil-soaked;Chewy|elastic, springy;Tender|falls apart easily;Juicy|moist, succulent;Dry|tough, little moisture;Fluffy rice|light and separate;Sticky rice|clumps together;Creamy|flowing and rich
Fresh herbs|chopped;Herb leaves|whole;Microgreens|delicate garnish;Edible flowers|for plating;Toasted nuts|for crunch;Seeds|for texture;Crispy onions|for topping;Scallions|fresh finish
Clean plate|negative space;Centre plating|focus on the main;Stacking|height and layers;Composed plating|several elements;Sauce smear|;Sauce dots|artistic base;Ring mould|clean shape;Finishing oil|casual drizzle
-;-;-;-;-;-;Seasoning|flaky salt, spice;Final plating|restaurant style"""
S[24] = """Wok heating|smoking hot;Aromatics in wok|fragrant;Stir-frying|high heat, quick;Wok toss|even cooking;Wok hei|smoky, charred edges;Stir-fry finished|glossy and coated;Chinese dry fry|golden and crisp;Chinese dumplings|steamed and tender
Sushi rice|seasoned and glossy;Sushi roll – rice spread|even layer;Sushi roll|ready to slice;Sushi cut|neat and firm;Tempura batter|light and cold;Tempura frying|bubbling, crisping;Tempura done|;Ramen|ready to serve
Kimchi prep|salted cabbage;Kimchi paste|spicy and red;Kimchi fermenting|;Kimchi|ready, tangy;Bulgogi marinade|;Bulgogi|cooked, caramelised;Gochujang sauce|;Bibimbap|
Thai curry paste|pounded, aromatic;Curry paste sautéing|oil separates;Coconut milk|;Thai curry simmering|;Thai curry|ready, fragrant;Pad Thai|tossed, coated;Fish sauce|;Thai garnish|lime, herbs, chilli
Tortilla dough|fresh and even;Tortilla cooking|on a hot griddle;Tortilla done|soft and speckled;Salsa fresca|chopped and fresh;Salsa verde|roasted and blended;Guacamole|creamy and chunky;Refried beans|mashed and thick;Taco|assembled
Pasta dough|smooth and elastic;Pasta sheet|thin and even;Fresh pasta|cut, floured;Pasta cooking|rolling boil;Pasta al dente|firm bite;Risotto|adding stock;Risotto ready|creamy and flowing;Pesto Genovese|fresh and vibrant
-;-;-;Falafel done|crisp outside, soft inside;Flatbread dough|rested;Pita bread|ready;-;-
-;-;Gyoza pan-frying|golden base;Rice paper roll|assembled;Miso soup|ready to serve;Laksa|coconut curry;Shawarma|roasting;Tabbouleh|ready to serve"""
S[25] = """Dough just mixed|shaggy, rough;Kneading – early|sticky, uneven;Kneading – developing|smoother, less sticky;Kneaded dough|smooth and elastic;Windowpane test|thin and translucent;Underdeveloped gluten|tears easily;Well-developed gluten|stretches without tearing;Overworked dough|tight, less airy
Before proofing|compact;Early proof|half risen;Properly proofed|doubled;Proof test – good|dent stays;Underproofed bread|dense, small bubbles;Overproofed dough|collapsed;Enriched dough|with butter and egg;High-hydration dough|sticky and airy
Shaped loaf|ready to bake;Bread baked|golden, crusty;Open crumb|airy, large holes;Even crumb|soft, uniform;Dense crumb|underproofed;Collapsed crumb|overproofed;Crisp crust|thin, crackly;Thick crust|chewy, rustic
Laminated dough|butter layers;After the first fold|layers forming;After many folds|many layers;Croissant shaped|ready to proof;Croissant proofed|puffy, jiggly;Croissant baked|flaky, golden;Laminated layers|flaky and airy;Blind baking|with weights
Blind-baked shell|ready to fill;Cake batter|ready to bake;Cake baking|risen and set;Cake baked|golden and springy;Toothpick test|comes out clean;Underbaked cake|wet batter on the stick;Overbaked cake|dry, cracked;Cake crumb|soft and tender
Sponge cake|airy and light;Pound cake|dense and rich;Moist cake|tender;Dry cake|crumbly;Meringue – soft peaks|tips droop;Meringue – stiff peaks|holds its shape;Crème brûlée|before the torch;Crème brûlée|caramelised top
-;-;-;-;-;-;Crisp texture|crunchy, dry;Soggy texture|soft, limp
-;Piping cream|controlled and neat;Garnishing|fresh herbs;-;Plating|arranged and balanced;Portioning|with sides;-;Finished dessert|ready to serve"""
S[26] = """Heating water|early bubbles;Gentle simmer|occasional bubbles;Simmer|steady, small bubbles;Rolling boil|rapid, large bubbles;Blanching|brief boil;Ice bath|stops the cooking;Steaming|with steam;Poaching|gentle, no boil
Searing to braise|brown the meat;Aromatics added|softened;Deglazing|lift the browned bits;Braising|simmering in liquid;Braised|tender, falls apart;Slow cooking|start;Slow cooking|after hours;Slow-cooked|fork-tender
Pressure cooker loaded|;Pressure cooker sealed|;Pressure building|steam, first whistle;Pressure cooking|steady pressure;Releasing pressure|steam venting;After pressure cooking|soft and cooked;Multi-cooker|pressure mode;Pressure-cooked|tender and creamy
Sous vide|sealed in a bag;Sous vide|in the water bath;Sous vide cooked|pink and even inside;Sous vide finished|seared for crust;Baking|in the oven;Baked|golden and set;Broiling|high, direct heat;Broiled|browned and bubbly
Roux – start|melt the butter;Roux – white|pale;Roux – blond|light golden;Roux – brown|richer, nutty;Making béchamel|add milk gradually;Béchamel thickening|;Béchamel ready|coats the spoon;Béchamel|smooth, lump-free
Velouté|light, smooth;Espagnole|rich, brown;Tomato sauce|smooth and reduced;Hollandaise|emulsified, glossy;Alfredo sauce|creamy and smooth;Pesto|coarse and glossy;Gravy|thick and glossy;Pan sauce|deglazed, reduced
Reduction – start|watery;Reduction|simmering;Reduction ready|thick and glossy;Mayonnaise|thick, stable emulsion;Emulsion broken|separated, oily;Vinaigrette|mixed, slightly thick;Cream sauce simmering|;Cream sauce|reduced, coats the spoon
Sugar syrup|one-string stage;Sugar syrup|soft-ball stage;Sugar syrup|hard-ball stage;Caramel|amber, rich;Clarified butter|ghee, clear and golden;Curdling|milk splitting;Gelatin dissolved|clear;Gelatin set|firm and jiggly"""
S[27] = """Onion sliced|halves and slices;Onion diced|medium;Onion minced|fine;Garlic chopped|coarse;Garlic minced|fine;Garlic crushed|paste;Ginger julienne|matchsticks;Ginger grated|fine
Carrot sliced|rounds;Carrot julienne|thin sticks;Carrot diced|cubes;Carrot brunoise|very fine cubes;Bell pepper sliced|strips;Bell pepper diced|cubes;Zucchini sliced|rounds;Zucchini diced|cubes
Potato chunks|large;Potato diced|medium;Potato julienne|for fries;Potato grated|shredded;Cabbage shredded|fine;Cabbage chopped|medium;Red cabbage sliced|ribbons;Cauliflower florets|bite-size
Coriander leaves|picked;Coriander chopped|fine;Mint leaves|whole;Mint chopped|fine;Basil leaves|whole;Basil chiffonade|thin ribbons;Lemon zest|finely grated;Lemon juice|seeds removed
Whole spices|for tempering;Spices dry-roasted|fragrant;Ground spices|fine powder;Spice paste|ready;Tomato chopped|chunky;Tomato purée|smooth;Tomato paste|;Sun-dried tomatoes|chopped
Paneer cubed|equal pieces;Tofu cubed|firm;Cheese grated|for melting;Cheese sliced|for layering;Cream measured|ready to use;Milk measured|ready to use;Butter cubed|cold;Butter softened|spreadable
Nuts chopped|rough;Nuts slivered|thin;Nuts crushed|coarse;Nuts ground|powder;Coconut grated|fresh;Coconut milk|thick, first press;Coconut cream|richer, thicker;Sesame toasted|golden, nutty
Breadcrumbs|ready;Panko crumbs|for extra crisp;Cornflour slurry|mixed, lump-free;Egg wash|beaten egg;Buttermilk marinade|ready;Fish cleaned|ready to cook;Prawns cleaned|deveined;Chicken trimmed|cut to size"""
S[28] = """Pan preheated|hot, shimmering;Pan at medium heat|steady, no smoke;Pan too hot|smoking;Grill preheated|;Meat on the grill|early sear;Meat grilled|with char marks;Meat rested|juices redistributed;Meat sliced|medium-rare
Chicken raw|seasoned;Chicken searing|golden crust;Chicken cooked|juicy, 74°C;Pork cooked|pink and juicy;Lamb seared|browned;Lamb cooked|medium;Duck breast seared|crisp skin;Duck cooked|medium
Fish raw|fresh, firm;Fish searing|golden crust;Fish cooked|flakes easily;Prawns raw|translucent;Prawns cooking|turning pink;Prawns cooked|opaque and curled;Scallops raw|dry surface;Scallops seared|golden crust
Mussels raw|closed shells;Mussels cooked|shells opened;Clams cooked|opened;Lobster cooked|bright red;Crab cooked|bright orange;Octopus cooked|tender, firm;Calamari raw|white rings;Calamari cooked|tender, lightly golden
Cheese shredded|ready to melt;Cheese melting|soft and gooey;Cheese browned|bubbling;Cheese gratin|golden top;Blue cheese|crumbly;Brie baked|soft and gooey;Parmesan grated|fine;Cheese crisp|lacy and golden
Yeast activated|foamy, bubbly;Sourdough starter|active, bubbly;Fermented dough|airy, with bubbles;Yogurt set|curd, set and thick;Pickles|fermented, ready;-;Sauerkraut|fermented cabbage;Kombucha|fermented, fizzy
Caramelising sugar|light amber;Caramel|deep amber;Toffee|ready, thick;Chocolate tempering|shiny, smooth;Chocolate set|;Jam cooking|rolling boil;Jam ready|setting stage;Fruit compote|soft and glossy
Oil for deep frying|170–180°C, gentle bubbles;Frying|early stage, bubbling;Frying|golden, ready to drain;-;Breaded item frying|crisping;Roasting vegetables|caramelised;Smoking|visible smoke;Flambé|flame burning off"""
S[29] = """Flour sifted|;Crumb texture|for pie or tart;-;Dough proofed|doubled in size;Proofed dough|finger leaves a dent;Bread dough scored|;-;Bread inside|soft and airy
-;-;Brownie batter|thick and glossy;Brownies baked|fudgy;Cookie dough|on the tray;Cookies baked|golden edges;Tart crust|ready to bake;Tart crust baked|crisp and golden
Puff pastry|folded layers;Puff pastry baked|flaky and puffed;Choux piped|for cream puffs;Choux baked|hollow and crisp;Pie|ready to bake;Pie baked|golden and set;Custard cooking|thickening;Custard ready|coats the spoon
Ganache|smooth and shiny;Whipped cream|soft peaks;Whipped cream|stiff peaks;Cream cheese frosting|spreadable;Glaze|pouring consistency;Icing|thick and spreadable;Doughnuts frying|;Doughnuts|glazed
Stir-fry vegetables|raw, cut;Vegetables stir-fried|crisp-tender;Noodles boiling|separating;Noodles cooked|al dente;Dumplings|raw, sealed;Dumplings steamed|soft and glossy;Dumplings pan-fried|golden base;Spring rolls fried|crispy
Soup simmering|gentle bubbles;Stock|clear, ready;Red wine reduction|thick and glossy;Deglazing the pan|lifting the browned bits;-;-;-;Hummus|smooth and creamy
-;-;-;-;Roasted vegetables|caramelised;Fries frying|bubbling;Fries cooked|golden and crisp;Roasted potatoes|crispy edges
-;-;Tabbouleh salad|tossed and fluffy;-;Paella|rice cooked, set;-;Tacos|assembled;Pizza|cheese melted, crisp"""
S[30] = """Butter melting|;Butter foaming|ready;Garlic sautéed|fragrant;Garlic golden|don't let it burn;Onion translucent|;Onion browned|caramelised;Mushrooms raw|;Mushrooms browned|
Bell peppers raw|crisp;Peppers sautéed|tender;-;Zucchini seared|golden;Broccoli raw|fresh, firm;Broccoli blanched|bright green;Broccoli roasted|crispy edges;Asparagus cooked|tender-crisp
Cherry tomatoes|;Tomatoes blistered|roasted;Cream warmed|;Cream simmering|gentle bubbles;Sauce thickened|coats the spoon;Sauce reduced|richer;-;Cheese sauce|smooth
Pasta boiling|rolling boil;-;Pasta overcooked|soft;Risotto soupy|early stage;Risotto creamy|ready;Couscous fluffed|;Quinoa cooked|fluffy;Barley cooked|chewy
Eggs raw|;Eggs whisked|uniform;Eggs scrambled|soft and creamy;Fried egg|sunny side up;Over-easy egg|runny yolk;Hard-boiled egg|cut;Poached egg|runny yolk;Omelette|fluffy
Steak raw|;Steak seared|;Steak medium-rare|;Chicken breast raw|;Chicken sliced|juicy;Salmon raw|;Salmon seared|;Salmon cooked|
Shrimp raw|;Shrimp cooked|;Tofu raw|;Tofu golden|pan-seared;-;-;-;-
Chocolate melted|;Chocolate ready|smooth;Caramel|light amber;-;-;-;-;-"""
S[31] = """Oil hot|shimmering;Oil smoking|too hot;Ghee melted|;Ghee is hot|bubbling;Mustard seeds crackle|;Cumin sizzles|jeera splutters;Hing foams|;Curry leaves splutter|
Onions raw|opaque;Onions soft|translucent;Onions golden|;Onions caramelised|deep brown;Ginger-garlic raw|pasty;Ginger-garlic cooked|no raw smell;Tomatoes raw|chunky;Tomatoes cooked|soft and mushy
Spices added|dry, fragrant;Spices roasted|release aroma;Oil separates|masala ready, shines at the edges;Water added|to make gravy;Gravy simmering|gentle bubbles;Gravy thickened|;Gravy too thin|runny;Gravy too thick|needs water
Milk just heated|steaming;Milk boiled|rising;Milk reduced|thicker;Jaggery dissolved|clear;Sugar syrup|one-string;Sugar syrup|two-string;Batter thick|;Batter pouring|
Dough crumbly|needs water;Dough soft|smooth;Dough rested|softer;Rice just washed|cloudy water;Rice clean|clear water;Rice soaked|swollen;Rice cooking|bubbling;Rice done|fluffy
Dal raw|dry;Dal pressure-cooked|soft;Dal boiled|ready to mash;Dal tempered|with tadka;Vegetables raw|fresh;Vegetables half-cooked|;Vegetables tender|cooked;Vegetables overcooked|mushy
Paneer added|soft pieces;Paneer cooked|absorbed the flavour;Coconut fresh|grated;Coconut roasted|light golden;Coconut roasted|golden brown;Rava roasted|aromatic;Flour roasted|light golden;Flour roasted|deep golden
Tadka ready|fragrant;Batter fermented|bubbly;Idli batter|right consistency;Idlis cooked|fluffy, spongy;Dosa ready|golden, crisp edges;Vada fried|golden brown;Appam ready|lacy edges;Poha ready|fluffy, separate"""
