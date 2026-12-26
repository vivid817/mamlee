import type { PlanIngredient } from "../api/types";

/** "600 g" or "2 cup + 100 g"; empty when no recipe gave an amount. */
export const formatAmounts = (i: Pick<PlanIngredient, "amounts">) => i.amounts.join(" + ");

/** Ingredients still to buy. */
export const toBuy = (items: PlanIngredient[]) => items.filter((i) => !i.have);

/** Grocery aisles, ordered the way most supermarkets are laid out: produce and bakery up front, then the center aisles, dairy and frozen near the end. */
export const AISLES = [
  "Produce",
  "Bakery",
  "Meat & Seafood",
  "Dairy & Eggs",
  "Pantry",
  "Spices & Condiments",
  "Frozen",
  "Beverages",
  "Other",
] as const;
export type Aisle = (typeof AISLES)[number];

// Keyword -> aisle, checked as a substring of the lowercased ingredient name.
// A few phrases override the raw ingredient they contain (e.g. "canned tomatoes" is Pantry, not Produce;
// "chili powder" is a spice, not fresh chili), so those overrides are checked first regardless of aisle.
const OVERRIDES: [Aisle, string[]][] = [
  ["Pantry", [
    "canned", "tinned", "tomato paste", "coconut milk", "dried fruit", "dried cranberr", "dried apricot",
    "sun-dried tomato", "sundried tomato", "peanut",
  ]],
  ["Spices & Condiments", [
    "chili powder", "chilli powder", "chili flake", "chilli flake", "pepper flake", "pepper sauce",
    "black pepper", "white pepper", "pepper mix", "pepper spice", "bay leaf", "bay leaves",
    "wine vinegar", "rice vinegar", "cider vinegar", "malt vinegar",
  ]],
  ["Frozen", ["frozen"]],
];

const KEYWORDS: [Aisle, string[]][] = [
  ["Produce", [
    "apple", "pear", "banana", "orange", "lemon", "lime", "grape", "berry", "berries", "strawberry",
    "blueberry", "raspberry", "blackberry", "melon", "watermelon", "peach", "plum", "apricot", "cherry",
    "fig", "date", "pomegranate", "mango", "pineapple", "kiwi", "avocado",
    "onion", "garlic", "shallot", "leek", "scallion", "spring onion", "potato", "carrot", "celery", "cucumber",
    "tomato", "pepper", "chili", "chilli", "lettuce", "spinach", "kale", "cabbage", "broccoli", "salad leaves",
    "cauliflower", "zucchini", "courgette", "eggplant", "aubergine", "mushroom", "beet", "radish",
    "turnip", "squash", "pumpkin", "corn", "pea", "green bean", "asparagus", "artichoke", "fennel", "herb",
    "basil", "parsley", "cilantro", "coriander", "mint", "dill", "chive", "rosemary", "thyme", "sage", "arugula",
    "rocket", "edible flower", "pansy", "viola", "sprout", "ginger root", "fresh ginger",
    "frisee", "frisée", "endive", "chicory", "watercress", "chard", "bok choy", "pak choi", "okra",
    "jalapeno", "jalapeño", "habanero", "serrano", "shiitake", "portobello", "truffle",
  ]],
  ["Bakery", [
    "bread", "baguette", "roll", "bun", "bagel", "tortilla", "pita", "croissant", "brioche", "breadcrumb",
    "puff pastry", "pie crust", "pastry", "naan",
  ]],
  ["Meat & Seafood", [
    "beef", "steak", "veal", "pork", "bacon", "ham", "sausage", "chorizo", "prosciutto", "salami", "pepperoni",
    "chicken", "turkey", "duck", "goose", "lamb", "mutton", "venison", "rabbit",
    "fish", "salmon", "tuna", "cod", "trout", "anchovy", "sardine", "shrimp", "prawn", "crab", "lobster",
    "mussel", "clam", "oyster", "scallop", "squid", "octopus", "seafood", "mince", "ground beef", "ground pork",
  ]],
  ["Dairy & Eggs", [
    "milk", "cream", "buttermilk", "butter", "yogurt", "yoghurt", "cheese", "cheddar", "mozzarella", "parmesan",
    "brie", "camembert", "feta", "ricotta", "mascarpone", "sour cream", "egg", "custard",
  ]],
  ["Frozen", [
    "ice cream", "sorbet", "ice pop",
  ]],
  ["Beverages", [
    "wine", "beer", "cider", "champagne", "prosecco", "spirit", "vodka", "rum", "whiskey", "whisky", "brandy",
    "liqueur", "juice", "soda", "cola", "tonic", "water", "coffee", "tea", "cocoa",
  ]],
  ["Spices & Condiments", [
    "salt", "pepper", "spice", "cumin", "paprika", "cinnamon", "nutmeg", "clove", "cardamom",
    "turmeric", "oregano", "vanilla", "mustard",
    "ketchup", "mayonnaise", "mayo", "soy sauce", "vinegar", "balsamic", "hot sauce", "sriracha", "pesto",
    "relish", "pickle", "sauce", "glaze", "dressing", "marinade", "seasoning",
  ]],
  ["Pantry", [
    "flour", "sugar", "honey", "syrup", "molasses",
    "oil", "rice", "pasta", "noodle", "quinoa", "couscous", "oat",
    "cereal", "lentil", "bean", "chickpea", "nut", "almond", "walnut", "pecan", "cashew", "pistachio", "peanut",
    "raisin", "sultana", "cranberry", "cornstarch", "corn starch", "baking powder", "baking soda",
    "yeast", "stock", "broth", "bouillon", "chocolate",
    "cocoa powder", "gelatin", "gelatine", "breadcrumbs", "suet", "candied peel",
  ]],
];

/** Best-guess grocery aisle for an ingredient, by keyword match on its name. Falls back to "Other". */
export function aisleFor(name: string): Aisle {
  const n = name.toLowerCase();
  for (const [aisle, words] of OVERRIDES) {
    if (words.some((w) => n.includes(w))) return aisle;
  }
  for (const [aisle, words] of KEYWORDS) {
    if (words.some((w) => n.includes(w))) return aisle;
  }
  return "Other";
}

/** Groups ingredients by grocery aisle, in store-walk order. Omits empty aisles. */
export function groupByAisle<T extends { name: string }>(items: T[]): { aisle: Aisle; items: T[] }[] {
  const byAisle = new Map<Aisle, T[]>();
  for (const item of items) {
    const aisle = aisleFor(item.name);
    const list = byAisle.get(aisle);
    if (list) list.push(item);
    else byAisle.set(aisle, [item]);
  }
  return AISLES.filter((a) => byAisle.has(a)).map((aisle) => ({ aisle, items: byAisle.get(aisle)! }));
}

/** Plain text for the share sheet (Notes, Messages, Reminders...), grouped by grocery aisle. */
export function shoppingListText(heading: string, items: PlanIngredient[]): string {
  const groups = groupByAisle(toBuy(items));
  const body = groups.flatMap(({ aisle, items: group }) => [
    `${aisle}:`,
    ...group.map((i) => {
      const a = formatAmounts(i);
      return a ? `• ${i.name}: ${a}` : `• ${i.name}`;
    }),
    "",
  ]);
  if (body.length) body.pop(); // drop the trailing blank line
  return [`Shopping list: ${heading}`, "", ...(body.length ? body : ["Nothing to buy."])].join("\n");
}
